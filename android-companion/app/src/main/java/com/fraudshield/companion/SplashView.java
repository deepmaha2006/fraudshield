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

/** The first screen while the site loads: blueprint grid, radar sweep, and the shield draws itself. */
final class SplashView extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path shield = new Path(), tick = new Path(), part = new Path();
    private final boolean still = !ValueAnimator.areAnimatorsEnabled(); // "Remove animations" in the phone's settings
    private final long start = SystemClock.uptimeMillis();

    SplashView(Context c) {
        super(c);
        setContentDescription("FraudShield is opening");
        shield.moveTo(16, 2); shield.lineTo(28, 7); shield.lineTo(28, 16); shield.cubicTo(28, 24, 22, 28, 16, 30);
        shield.cubicTo(10, 28, 4, 24, 4, 16); shield.lineTo(4, 7); shield.close();
        tick.moveTo(10.5f, 16); tick.lineTo(14.5f, 20); tick.lineTo(21.5f, 12);
    }

    private void line(Canvas c, Path path, float k) {
        PathMeasure m = new PathMeasure(path, false);
        part.reset();
        m.getSegment(0, m.getLength() * Math.max(0, Math.min(1, k)), part, true);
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
        float s = r * 1.05f / 32;
        c.scale(s, s);
        c.translate(-16, -16);
        p.setStyle(Paint.Style.FILL); p.setColor(0xFF1A1AE6); c.drawPath(shield, p);
        p.setStyle(Paint.Style.STROKE); p.setStrokeJoin(Paint.Join.ROUND);
        p.setColor(0xFFFFFFFF); p.setStrokeWidth(2); line(c, shield, t / .8f);
        p.setColor(0xFFFF4B14); p.setStrokeWidth(2.6f); line(c, tick, (t - .7f) / .4f);
        c.restore();
        if (!still) postInvalidateOnAnimation();
    }
}
