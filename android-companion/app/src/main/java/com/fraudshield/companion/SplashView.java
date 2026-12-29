package com.fraudshield.companion;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.RectF;
import android.graphics.SweepGradient;
import android.os.SystemClock;
import android.view.View;

/** The first screen while the site loads: blueprint grid, radar sweep, and the S comes together from a mail and a message. */
final class SplashView extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path flap = new Path(), part = new Path(), tail = new Path();
    private final PathMeasure mail, message;
    private final RectF tile = new RectF(13, 17, 95, 99);
    private final boolean still = !ValueAnimator.areAnimatorsEnabled(); // "Remove animations" in the phone's settings
    private final long start = SystemClock.uptimeMillis();

    SplashView(Context c) {
        super(c);
        setContentDescription("Smailert is opening");
        Path up = new Path(), down = new Path(); // the S, upper and lower half, as pen strokes
        up.moveTo(78, 30); up.lineTo(37, 30); up.arcTo(new RectF(30, 30, 44, 44), 270, -90);
        up.lineTo(30, 47); up.arcTo(new RectF(30, 40, 44, 54), 180, -90); up.lineTo(54, 54);
        down.moveTo(54, 54); down.lineTo(71, 54); down.arcTo(new RectF(64, 54, 78, 68), 270, 90);
        down.lineTo(78, 70); down.arcTo(new RectF(64, 63, 78, 77), 0, 90); down.lineTo(42, 77);
        mail = new PathMeasure(up, false); message = new PathMeasure(down, false);
        flap.moveTo(34, 32); flap.lineTo(54, 45); flap.lineTo(74, 32);
        tail.moveTo(43, 72.25f); tail.lineTo(30, 72.25f); tail.quadTo(25.25f, 72.25f, 25.25f, 77);
        tail.lineTo(25.25f, 92.5f); tail.lineTo(42, 81.75f); tail.lineTo(43, 81.75f); tail.close();
    }

    /** 0 before the part starts, 1 when it is in place. */
    private static float step(float t, float from) {
        float k = Math.max(0, Math.min(1, (t - from) / .35f));
        return 1 - (1 - k) * (1 - k);
    }

    /** The first k of the line, as if a pen were drawing it. */
    private void draw(Canvas c, PathMeasure line, float k, int color, Paint.Cap cap) {
        part.rewind();
        line.getSegment(0, line.getLength() * k, part, true);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(9.5f); p.setStrokeCap(cap); p.setColor(color);
        c.drawPath(part, p);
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
        c.translate(-54, -58);
        p.setStyle(Paint.Style.FILL); p.setColor(0xFF17181C); c.drawRoundRect(tile, 19, 19, p);
        p.setStrokeJoin(Paint.Join.ROUND);
        if (a > 0) draw(c, mail, a, 0xFFFFFFFF, Paint.Cap.ROUND);
        if (b > 0) {
            c.save(); c.scale(1, b, 54, 30);
            p.setStrokeWidth(6); c.drawPath(flap, p);
            c.restore();
        }
        if (e > 0) {
            draw(c, message, e, 0xFFF5B544, Paint.Cap.BUTT);
            p.setStyle(Paint.Style.FILL);
            c.save(); c.scale(e, e, 43, 77); c.drawPath(tail, p); c.restore();
        }
        c.restore();
        if (!still) postInvalidateOnAnimation();
    }
}
