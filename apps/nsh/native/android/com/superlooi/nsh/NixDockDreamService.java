package com.superlooi.nsh;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.os.Handler;
import android.os.Looper;
import android.service.dreams.DreamService;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Módulo 3 — DreamService nativo do Android (Protetor de Tela ao Carregar / AmberDex).
 *
 * - Ativado automaticamente pelo Android quando o aparelho está no carregador/dock.
 * - Mantém a escuta espontânea ("Oi Amber" / "Ei NIX") ativa via `NixWakeWordService`.
 * - Exibe o rostinho OLED suave da Amber (padrão no AmberDex) ou do NIX com brilho reduzido
 *   e pixel-shift periódico anti-burn-in.
 * - Toque único abre o aplicativo direto no AmberDex completo.
 * Licença: GNU GPL-3.0-only.
 */
public final class NixDockDreamService extends DreamService {
    private static final String TAG = "NixWakeWord";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView clockView;
    private TextView dateView;
    private TextView hintView;
    private OledDreamFaceView faceView;
    private LinearLayout container;
    private int shiftStep;

    private final Runnable clockTicker = new Runnable() {
        @Override public void run() {
            updateClockAndShift();
            handler.postDelayed(this, 15_000L);
        }
    };

    private boolean isNixCharacter() {
        SharedPreferences sp = getSharedPreferences(NixWakeWordService.PREFS, MODE_PRIVATE);
        return "nix".equals(sp.getString(NixWakeWordService.KEY_ACTIVE_CHARACTER, "amber"));
    }

    @Override public void onAttachedToWindow() {
        super.onAttachedToWindow();
        setInteractive(true);
        setFullscreen(true);
        setScreenBright(false);

        if (getWindow() != null) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.screenBrightness = 0.14f;
            getWindow().setAttributes(lp);
        }

        boolean nix = isNixCharacter();
        float density = getResources().getDisplayMetrics().density;

        container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setGravity(Gravity.CENTER);
        container.setBackgroundColor(Color.BLACK);

        faceView = new OledDreamFaceView(this, nix);
        LinearLayout.LayoutParams faceLp = new LinearLayout.LayoutParams(
            Math.round(168 * density),
            Math.round(92 * density)
        );
        faceLp.bottomMargin = Math.round(14 * density);
        faceView.setLayoutParams(faceLp);

        clockView = new TextView(this);
        clockView.setTextColor(Color.parseColor(nix ? "#E8E0FF" : "#FFE7F1"));
        clockView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 68f);
        clockView.setGravity(Gravity.CENTER);

        dateView = new TextView(this);
        dateView.setTextColor(Color.parseColor(nix ? "#ABA0C8" : "#C4A3B4"));
        dateView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f);
        dateView.setGravity(Gravity.CENTER);

        hintView = new TextView(this);
        hintView.setText("AmberDex · Diga \"Oi Amber\" ou \"Ei NIX\"");
        hintView.setTextColor(Color.parseColor("#786D88"));
        hintView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        hintView.setGravity(Gravity.CENTER);
        hintView.setPadding(0, Math.round(22 * density), 0, 0);

        container.addView(faceView);
        container.addView(clockView);
        container.addView(dateView);
        container.addView(hintView);
        container.setOnClickListener(v -> launchFullDockMode());
        setContentView(container);
    }

    @Override public void onDreamingStarted() {
        super.onDreamingStarted();
        Log.i(TAG, "DreamService AmberDex iniciado — garantindo serviço de Wake Word ativo");
        NixWakeWordService.startIfEnabled(this);
        if (faceView != null) faceView.setNix(isNixCharacter());
        updateClockAndShift();
        handler.postDelayed(clockTicker, 15_000L);
    }

    @Override public void onDreamingStopped() {
        handler.removeCallbacks(clockTicker);
        super.onDreamingStopped();
    }

    private void updateClockAndShift() {
        Date now = new Date();
        Locale ptBr = Locale.forLanguageTag("pt-BR");
        if (clockView != null) {
            clockView.setText(new SimpleDateFormat("HH:mm", ptBr).format(now));
        }
        if (dateView != null) {
            dateView.setText(new SimpleDateFormat("EEEE, d 'de' MMMM", ptBr).format(now));
        }
        if (hintView != null) {
            hintView.setText(
                NixWakeWordService.isWakeListeningNow()
                    ? "AmberDex · Ouvindo \"Oi Amber\" ou \"Ei NIX\""
                    : "AmberDex · Toque para abrir"
            );
        }
        if (container != null) {
            shiftStep++;
            float dx = (float) Math.sin(shiftStep * 0.7) * 14f;
            float dy = (float) Math.cos(shiftStep * 0.5) * 10f;
            container.setTranslationX(dx);
            container.setTranslationY(dy);
        }
    }

    private void launchFullDockMode() {
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (launch != null) {
            launch.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
                    | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
            );
            launch.putExtra(NixWakeWordService.EXTRA_DOCK_MODE, true);
            startActivity(launch);
        }
        finish();
    }

    /** Rostinho minimalista OLED de baixíssimo brilho para tela de descanso AmberDex. */
    private static final class OledDreamFaceView extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF rect = new RectF();
        private final Path wing = new Path();
        private boolean nix;

        OledDreamFaceView(Context ctx, boolean nix) {
            super(ctx);
            this.nix = nix;
        }

        void setNix(boolean value) {
            if (this.nix != value) {
                this.nix = value;
                invalidate();
            }
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float w = getWidth();
            float h = getHeight();
            if (w < 20 || h < 20) return;

            int topColor = Color.parseColor(nix ? "#B59EFF" : "#F7BBD4");
            int botColor = Color.parseColor(nix ? "#7F64E6" : "#DC7DA4");
            paint.setShader(new LinearGradient(0, 0, 0, h, topColor, botColor, Shader.TileMode.CLAMP));
            paint.setAlpha(185);

            float eyeW = w * 0.24f;
            float eyeH = h * 0.52f;
            float eyeY = h * 0.14f;
            float gap = w * 0.14f;
            float leftX = w * 0.5f - gap * 0.5f - eyeW;
            float rightX = w * 0.5f + gap * 0.5f;
            float r = eyeW * 0.34f;

            if (nix) {
                rect.set(leftX, eyeY, leftX + eyeW, eyeY + eyeH);
                canvas.drawRoundRect(rect, r, r, paint);
                rect.set(rightX, eyeY, rightX + eyeW, eyeY + eyeH);
                canvas.drawRoundRect(rect, r, r, paint);
            } else {
                // Olhos característicos da Amber com pontas externas suaves
                drawAmberEye(canvas, leftX, eyeY, eyeW, eyeH, r, -1f);
                drawAmberEye(canvas, rightX, eyeY, eyeW, eyeH, r, 1f);
            }

            // Boca pequena e luminosa em repouso
            float mouthW = w * 0.12f;
            float mouthH = Math.max(4f, h * 0.055f);
            float mouthY = eyeY + eyeH + h * 0.13f;
            rect.set(w * 0.5f - mouthW * 0.5f, mouthY, w * 0.5f + mouthW * 0.5f, mouthY + mouthH);
            canvas.drawRoundRect(rect, mouthH * 0.5f, mouthH * 0.5f, paint);
        }

        private void drawAmberEye(Canvas canvas, float x, float y, float w, float h, float r, float wingDir) {
            rect.set(x, y, x + w, y + h);
            canvas.drawRoundRect(rect, r, r, paint);
            wing.reset();
            if (wingDir < 0f) {
                wing.moveTo(x - w * 0.22f, y + h * 0.03f);
                wing.lineTo(x + w * 0.28f, y);
                wing.lineTo(x + w * 0.08f, y + h * 0.30f);
            } else {
                wing.moveTo(x + w + w * 0.22f, y + h * 0.03f);
                wing.lineTo(x + w * 0.72f, y);
                wing.lineTo(x + w * 0.92f, y + h * 0.30f);
            }
            wing.close();
            canvas.drawPath(wing, paint);
        }
    }
}
