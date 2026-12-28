package com.fraudshield.companion;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.SweepGradient;
import android.os.SystemClock;
import android.view.View;

/** The first screen while the site loads: blueprint grid, radar sweep, and the F comes together from a mail and a message. */
final class SplashView extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path flap = new Path(), bubble = new Path();
    private final RectF tile = new RectF(16, 14, 97, 95), mail = new RectF(46, 27, 84, 51);
    private final boolean still = !ValueAnimator.areAnimatorsEnabled(); // "Remove animations" in the phone's settings
    private final long start = SystemClock.uptimeMillis();

    SplashView(Context c) {
        super(c);
        setContentDescription("FraudShield is opening");
        flap.moveTo(51, 33); flap.lineTo(65, 43); flap.lineTo(79, 33);
        bubble.addRoundRect(new RectF(46, 56, 75.5f, 74), 5.5f, 5.5f, Path.Direction.CW);
        bubble.moveTo(50.3f, 70); bubble.lineTo(50.3f, 81); bubble.lineTo(60, 73); bubble.close();
    }

    /** 0 before the part starts, 1 when it is in place. */
    private static float step(float t, float from) {
        float k = Math.max(0, Math.min(1, (t - from) / .35f));
        return 1 - (1 - k) * (1 - k);
    }

    @Override
    protected void onDraw(Canvas c) {
        float t = still ? 9 : (SystemClock.uptimeMillis() - start) / 1000f, d = getResources().getDisplayMetrics().density;
        int w = getWidth(), h = getHeight();
        c.drawColor(0xFF1A1AE6);
        p.setShader(null); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(d); p.setColor(0x18FFFFFF);
        for (float x = w / 2f % (48 * d); x < w; x += 48 * d) c.drawLine(x, 0, x, h, p);
        for (float y = h / 2f % (48 * d); y < h; y += 48 * d) c.drawLine(0, y, w, y, p);
        c.save();
        c.translate(w / 2f, h / 2f);
        float r = Math.min(w, h) * .36f;
        p.setColor(0x55FFFFFF);
        for (int i = 1; i <= 3; i++) c.drawCircle(0, 0, r * i / 3, p);
        if (!still) {
            c.save();
            c.rotate(t * 110 % 360);
            p.setStyle(Paint.Style.FILL);
            p.setShader(new SweepGradient(0, 0, new int[] {0x00FFFFFF, 0x00FFFFFF, 0x77FFFFFF}, new float[] {0, .72f, 1}));
            c.drawOval(new RectF(-r, -r, r, r), p);
            p.setShader(null);
            c.restore();
        }
        float s = r * 1.05f / 81, a = step(t, .1f), b = step(t, .4f), e = step(t, .7f);
        c.scale(s, s);
        c.translate(-56.5f, -54.5f);
        p.setStyle(Paint.Style.FILL); p.setColor(0xFF17181C); c.drawRoundRect(tile, 19, 19, p);
        p.setColor(0xFFFFFFFF);
        if (a > 0) c.drawRoundRect(29, 82 - 55 * a, 41, 82, 6, 6, p);
        if (b > 0) {
            c.save(); c.scale(b, 1, 46, 39);
            c.drawRoundRect(mail, 5, 5, p);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(4.2f); p.setStrokeJoin(Paint.Join.ROUND); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(0xFF17181C);
            c.drawPath(flap, p);
            c.restore();
        }
        p.setStyle(Paint.Style.FILL); p.setColor(0xFFF5B544);
        if (e > 0) { c.save(); c.scale(e, e, 50, 81); c.drawPath(bubble, p); c.restore(); }
        c.restore();
        if (!still) postInvalidateOnAnimation();
    }
}
