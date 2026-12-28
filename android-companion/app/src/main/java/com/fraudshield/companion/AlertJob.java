package com.fraudshield.companion;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.PersistableBundle;
import java.net.SocketTimeoutException;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Background work. The system starts it when there is internet:
 *  - every 15 minutes (the shortest time Android allows): look for SMS that were not announced, and ask the server for new warnings
 *  - once for each new SMS: send it and show the answer
 */
public class AlertJob extends JobService {
    private static final int EVERY = 1, NOW = 2, SMS = 1000;
    private static final long DAY = 24L * 60 * 60 * 1000;

    private static JobScheduler jobs(Context c) { return (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); }
    private static JobInfo.Builder job(Context c, int id) {
        return new JobInfo.Builder(id, new ComponentName(c, AlertJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
    }

    /** Safe to call often: an existing timer is left alone, so that it is not pushed back each time. */
    static void start(Context c) {
        if (!Store.paired(c)) return;
        boolean running = false;
        for (JobInfo j : jobs(c).getAllPendingJobs()) running |= j.getId() == EVERY;
        if (!running) jobs(c).schedule(job(c, EVERY).setPeriodic(15 * 60 * 1000).setPersisted(true).build());
        jobs(c).schedule(job(c, NOW).setOverrideDeadline(60000).build());
    }

    static void stop(Context c) { jobs(c).cancelAll(); }

    static void sendSms(Context c, String sender, String body, long time) {
        PersistableBundle x = new PersistableBundle();
        x.putString("sender", sender);
        x.putString("body", body);
        x.putLong("time", time);
        int id;
        synchronized (AlertJob.class) {
            id = Store.prefs(c).getInt("job", 0);
            Store.prefs(c).edit().putInt("job", (id + 1) % 50).apply(); // at most 50 can wait
        }
        JobInfo.Builder b = job(c, SMS + id).setExtras(x).setBackoffCriteria(30000, JobInfo.BACKOFF_POLICY_EXPONENTIAL);
        if (Build.VERSION.SDK_INT >= 31) b.setExpedited(true);
        if (jobs(c).schedule(b.build()) == JobScheduler.RESULT_FAILURE && Build.VERSION.SDK_INT >= 31) jobs(c).schedule(b.setExpedited(false).build());
    }

    private volatile boolean stopped;

    @Override
    public boolean onStartJob(final JobParameters p) {
        new Thread("fraudshield-job") {
            @Override public void run() {
                boolean again = false;
                try {
                    if (Store.paired(AlertJob.this)) {
                        if (p.getJobId() >= SMS) sms(p.getExtras());
                        else {
                            boolean more = inbox();
                            check();
                            if (more && !stopped) jobs(AlertJob.this).schedule(job(AlertJob.this, NOW + 1).setMinimumLatency(5000).build());
                        }
                    }
                } catch (Api.ApiException e) {
                    if (e.code == 401) { Store.unpair(AlertJob.this); AlertJob.stop(AlertJob.this); } // removed in the console
                    again = !e.permanent();
                } catch (SocketTimeoutException e) {
                    again = false; // the server has the SMS; the next regular check brings its answer
                } catch (Exception e) {
                    again = true; // no connection
                }
                long time = p.getExtras().getLong("time", 0);
                if (p.getJobId() < SMS || System.currentTimeMillis() - time > DAY) again = false;
                jobFinished(p, again);
            }
        }.start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters p) { stopped = true; return p.getJobId() >= SMS; }

    private void sms(PersistableBundle x) throws Exception {
        String sender = x.getString("sender");
        JSONObject r = Api.sendSms(Store.server(this), Store.token(this), sender, x.getString("body"), x.getLong("time"), false);
        Alerts.show(this, r.optLong("id"), "sms", sender, r);
    }

    /**
     * Reads the inbox from the last known time on: older messages if the user asked for them, and new ones
     * that never reached SmsReceiver (some phones hold them back or stop the app). True if there is more to do.
     */
    private boolean inbox() throws Exception {
        if (!Store.wantsSms(this) || !Store.smsAllowed(this)) return false;
        SharedPreferences prefs = Store.prefs(this);
        long since = prefs.getLong("smsSince", 0), end = System.currentTimeMillis() + 5 * 60 * 1000;
        int sent = 0;
        Cursor c = getContentResolver().query(Uri.parse("content://sms/inbox"), new String[] {"address", "body", "date"},
            "date > ?", new String[] {String.valueOf(prefs.getLong("smsCursor", System.currentTimeMillis()))}, "date ASC");
        if (c == null) return false;
        try {
            while (c.moveToNext()) {
                if (stopped || sent >= 200 || System.currentTimeMillis() > end || !Store.wantsSms(this)) return true;
                String from = c.isNull(0) ? "unknown" : c.getString(0), body = c.isNull(1) ? "" : c.getString(1).trim();
                long time = c.getLong(2);
                boolean older = time < since;
                String key = Site.key(from, body);
                if (!body.isEmpty() && !Site.isCodeOnly(body) && Store.claim(this, key)) {
                    try {
                        JSONObject r = Api.sendSms(Store.server(this), Store.token(this), from, cut(Site.hideCodes(body)), time, older);
                        if (older) prefs.edit().putInt("oldDone", prefs.getInt("oldDone", 0) + 1).putInt("oldBad", prefs.getInt("oldBad", 0) + (r.optString("verdict").equals("malicious") ? 1 : 0)).apply();
                        else Alerts.show(this, r.optLong("id"), "sms", from, r);
                    } catch (Exception e) {
                        // Not delivered: next time again. A refused message (4xx) or a lost answer is not repeated.
                        boolean over = e instanceof SocketTimeoutException || (e instanceof Api.ApiException && ((Api.ApiException) e).permanent());
                        if (!over || (e instanceof Api.ApiException && ((Api.ApiException) e).code == 401)) { Store.release(this, key); throw e; }
                    }
                    sent++;
                    Thread.sleep(1200); // the server takes 60 messages a minute from one phone
                }
                prefs.edit().putLong("smsCursor", time).apply();
            }
        } finally {
            c.close();
        }
        if (prefs.getInt("oldDone", 0) > 0) {
            Alerts.olderDone(this, prefs.getInt("oldDone", 0), prefs.getInt("oldBad", 0));
            prefs.edit().putInt("oldDone", 0).putInt("oldBad", 0).apply();
        }
        return false;
    }

    static String cut(String s) { return s.substring(0, Math.min(s.length(), 5000)); }

    private void check() throws Exception {
        long after = Store.prefs(this).getLong("cursor", -1);
        JSONObject r = Api.alerts(Store.server(this), Store.token(this), after);
        JSONArray items = r.getJSONArray("items");
        for (int i = 0; i < items.length(); i++) {
            JSONObject d = items.getJSONObject(i);
            boolean mail = d.optString("source").equals("gmail");
            if (mail ? Store.wantsMail(this) : Store.wantsSms(this)) Alerts.show(this, d.getLong("id"), d.optString("source"), d.isNull("sender") ? "" : d.optString("sender"), d);
        }
        Store.prefs(this).edit().putLong("cursor", r.getLong("cursor")).putLong("lastCheck", System.currentTimeMillis()).apply();
    }
}
