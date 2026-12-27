package com.superlooi.nsh;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import java.lang.reflect.Proxy;

/**
 * NIX True Fullscreen — Edge-to-Edge oficial e modo imersivo configurável via APIs nativas do Android.
 *
 * - Estende o fundo até as extremidades da janela (edge-to-edge) respeitando recortes físicos (DisplayCutout).
 * - Força fundo escuro consistente (#07050A) na Window, DecorView e container raiz para eliminar flash branco.
 * - Quando `immersive = true`, oculta as barras do sistema permitindo recuperação normal por gestos
 *   (`BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`) sem bloquear navegação nem teclado virtual.
 * - Quando `immersive = false`, exibe normalmente as barras do sistema mantendo o fundo edge-to-edge.
 */
public final class NixDisplayMode extends View {
    static final int DARK_SURFACE_COLOR = 0xFF07050A;
    static final int PURE_BLACK_COLOR = 0xFF000000;
    private static volatile boolean lastPureBlack = false;
    private final Activity activity;
    private boolean immersive = true;
    private boolean pureBlack = false;
    private float brightness = -1.0f; // -1 = sistema; 0.05..1.0 = modo noturno OLED

    static void applyDarkWindowBackground(Activity activity) {
        applyDarkWindowBackground(activity, lastPureBlack);
    }

    static void applyDarkWindowBackground(Activity activity, boolean pureBlack) {
        if (activity == null) return;
        Window window = activity.getWindow();
        if (window == null) return;
        lastPureBlack = pureBlack;
        int color = pureBlack ? PURE_BLACK_COLOR : DARK_SURFACE_COLOR;
        try {
            window.setBackgroundDrawable(new ColorDrawable(color));
            View decor = window.getDecorView();
            if (decor != null) decor.setBackgroundColor(color);
            FrameLayout content = activity.findViewById(android.R.id.content);
            if (content != null) {
                content.setBackgroundColor(color);
                if (content.getChildCount() > 0) {
                    content.getChildAt(0).setBackgroundColor(color);
                }
            }
        } catch (RuntimeException ignored) { }
    }

    static void applyEdgeToEdge(Activity activity, boolean immersive) {
        applyEdgeToEdge(activity, immersive, -1.0f, lastPureBlack);
    }

    static void applyEdgeToEdge(Activity activity, boolean immersive, float brightness) {
        applyEdgeToEdge(activity, immersive, brightness, lastPureBlack);
    }

    static void applyEdgeToEdge(Activity activity, boolean immersive, float brightness, boolean pureBlack) {
        if (activity == null) return;
        Window window = activity.getWindow();
        if (window == null) return;
        try {
            applyDarkWindowBackground(activity, pureBlack);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
            if (Build.VERSION.SDK_INT >= 29) {
                window.setNavigationBarContrastEnforced(false);
                window.setStatusBarContrastEnforced(false);
            }
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams();
            lp.copyFrom(window.getAttributes());
            boolean attrsChanged = false;
            float targetBrightness = brightness > 0f
                ? Math.max(0.05f, Math.min(1.0f, brightness))
                : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
            if (Math.abs(lp.screenBrightness - targetBrightness) > 0.005f) {
                lp.screenBrightness = targetBrightness;
                attrsChanged = true;
            }
            if (Build.VERSION.SDK_INT >= 28) {
                int cutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                if (lp.layoutInDisplayCutoutMode != cutoutMode) {
                    lp.layoutInDisplayCutoutMode = cutoutMode;
                    attrsChanged = true;
                }
            }
            if (attrsChanged) window.setAttributes(lp);
            if (Build.VERSION.SDK_INT >= 30) {
                window.setDecorFitsSystemWindows(false);
                WindowInsetsController controller = window.getInsetsController();
                if (controller != null) {
                    controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    );
                    if (immersive) {
                        controller.hide(WindowInsets.Type.systemBars());
                    } else {
                        controller.show(WindowInsets.Type.systemBars());
                    }
                }
            } else {
                View decor = window.getDecorView();
                int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
                if (immersive) {
                    flags |= View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
                }
                decor.setSystemUiVisibility(flags);
            }
        } catch (RuntimeException ignored) {
            // Protege contra variações de OEM sem derrubar a Activity.
        }
    }

    static void registerComponent(Activity activity) {
        FrameLayout root = activity.findViewById(android.R.id.content);
        if (root == null || root.getChildCount() == 0) return;
        View host = root.getChildAt(0);
        if (!"com.longbridge.nsh.NshView".equals(host.getClass().getName())) return;
        try {
            ClassLoader loader = host.getClass().getClassLoader();
            Class<?> factory = Class.forName("com.longbridge.nsh.NshComponent$Factory", true, loader);
            Class<?> component = Class.forName("com.longbridge.nsh.NshComponent", true, loader);
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (p, method, args) -> {
                switch (method.getName()) {
                    case "create":
                        NixDisplayMode view = new NixDisplayMode(activity);
                        return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (c, m, a) -> {
                            switch (m.getName()) {
                                case "view": return view;
                                case "setProp":
                                    if ("immersive".equals(a[0]) && a[1] instanceof Boolean) {
                                        view.setImmersive((Boolean) a[1]);
                                    } else if ("brightness".equals(a[0]) && a[1] instanceof Number) {
                                        view.setBrightness(((Number) a[1]).floatValue());
                                    } else if ("pureBlack".equals(a[0]) && a[1] instanceof Boolean) {
                                        view.setPureBlack((Boolean) a[1]);
                                    }
                                    return null;
                                case "destroy": return null;
                                case "hashCode": return System.identityHashCode(c);
                                case "equals": return c == a[0];
                                default: return "NixDisplayMode";
                            }
                        });
                    case "hashCode": return System.identityHashCode(p);
                    case "equals": return p == args[0];
                    default: return "NixDisplayModeFactory";
                }
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.DisplayMode", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_display_mode_register", error);
        }
    }

    private NixDisplayMode(Activity activity) {
        super(activity);
        this.activity = activity;
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    // O seletor de arquivos, o login e o teclado podem restaurar as barras.
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && immersive) post(() -> {
            if (isAttachedToWindow() && hasWindowFocus()) applyEdgeToEdge(activity, immersive, brightness, pureBlack);
        });
    }

    private void setImmersive(boolean enabled) {
        this.immersive = enabled;
        post(() -> applyEdgeToEdge(activity, immersive, brightness, pureBlack));
    }

    private void setBrightness(float value) {
        this.brightness = value;
        post(() -> applyEdgeToEdge(activity, immersive, brightness, pureBlack));
    }

    private void setPureBlack(boolean enabled) {
        this.pureBlack = enabled;
        post(() -> applyEdgeToEdge(activity, immersive, brightness, pureBlack));
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        applyEdgeToEdge(activity, immersive, brightness, pureBlack);
    }
}
