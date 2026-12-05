package com.superlooi.nsh;

import android.app.Activity;
import android.app.Fragment;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.FrameLayout;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/** Executa o modelo da prévia offline em um processo local. */
public final class NixNora extends View {
    private static final String ENGINE = "libnix_completion.so";
    private static final String WEIGHTS = "Qwen3-0.6B-Q8_0.gguf";
    private static final long WEIGHTS_BYTES = 639446688L;
    private static final String WEIGHTS_SHA256 = "9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031";
    private final Activity activity;
    private final Object bridge;
    private final Method emit;
    private final File engine;
    private final File model;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Request active;
    private boolean closed;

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
                        NixNora nora = new NixNora(activity, args[0]);
                        return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (c, m, a) -> {
                            switch (m.getName()) {
                                case "view": return nora;
                                case "setProp":
                                    if ("request".equals(a[0]) && a[1] instanceof String) nora.request((String)a[1]);
                                    return null;
                                case "destroy": nora.close(); return null;
                                case "hashCode": return System.identityHashCode(c);
                                case "equals": return c == a[0];
                                default: return "NixNora";
                            }
                        });
                    case "hashCode": return System.identityHashCode(p);
                    case "equals": return p == args[0];
                    default: return "NixNoraFactory";
                }
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.Nora", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_nora_register", error);
        }
    }

    private NixNora(Activity activity, Object bridge) throws NoSuchMethodException {
        super(activity);
        this.activity = activity;
        this.bridge = bridge;
        emit = bridge.getClass().getMethod("emit", String.class, Object.class);
        engine = new File(activity.getApplicationInfo().nativeLibraryDir, ENGINE);
        model = new File(activity.getFilesDir(), WEIGHTS);
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        post(() -> {
            if (!closed && isAttachedToWindow()) send("available", Collections.singletonMap("enabled", engine.canExecute()));
        });
    }

    private void send(String event, Object value) {
        try {
            emit.invoke(bridge, event, value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_nora_" + event, error);
        }
    }

    private void request(String data) {
        if (closed || data.isEmpty()) return;
        try {
            JSONObject packet = new JSONObject(data);
            if (active != null) {
                if (packet.optLong("cancel") == active.id && !(active.selectingModel && packet.optBoolean("background"))) {
                    Request request = active;
                    request.cancel();
                    finish(request, null, "Resposta da Nora cancelada.");
                }
                return;
            }
            long id = packet.optLong("id");
            if (id <= 0 || !engine.canExecute()) return;
            Request request = new Request(id, chatPrompt(packet));
            active = request;
            if (model.length() == WEIGHTS_BYTES) {
                run(request, null);
                return;
            }
            request.selectingModel = true;
            ModelPicker picker = new ModelPicker();
            picker.onPick = uri -> {
                if (active != request) return;
                request.selectingModel = false;
                if (uri == null) finish(request, null, "Selecione " + WEIGHTS + " para usar a Nora.");
                else run(request, uri);
            };
            try {
                activity.getFragmentManager().beginTransaction().add(picker, "nix-nora-model").commitNow();
                picker.open();
            } catch (RuntimeException failure) {
                picker.dismiss();
                finish(request, null, "Não foi possível abrir o seletor do modelo da Nora.");
            }
        } catch (org.json.JSONException ignored) { }
    }

    private void run(Request request, Uri source) {
        worker.execute(() -> {
            String stage = source == null ? "inferência" : "importação";
            try {
                if (source != null) installModel(request, source);
                stage = "inferência";
                String answer = infer(request);
                activity.runOnUiThread(() -> finish(request, answer, null));
            } catch (Exception failure) {
                String message = "Nora · " + stage + " · " + (failure instanceof IOException
                    ? failure.getMessage() : "Não foi possível concluir a operação local.");
                activity.runOnUiThread(() -> finish(request, null, message));
            }
        });
    }

    private void installModel(Request request, Uri source) throws Exception {
        File pending = File.createTempFile("nora-model-", ".part", activity.getFilesDir());
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream input = activity.getContentResolver().openInputStream(source);
             FileOutputStream output = new FileOutputStream(pending)) {
            if (input == null) throw new IOException("Não consegui abrir o arquivo selecionado.");
            byte[] buffer = new byte[256 * 1024];
            long length = 0;
            for (int count; (count = input.read(buffer)) != -1;) {
                if (request.cancelled) throw new InterruptedException();
                length += count;
                if (length > WEIGHTS_BYTES) throw new IOException("Selecione " + WEIGHTS + ".");
                output.write(buffer, 0, count);
                digest.update(buffer, 0, count);
            }
            StringBuilder sha = new StringBuilder(64);
            for (byte part : digest.digest()) sha.append(String.format(Locale.ROOT, "%02x", part & 255));
            if (length != WEIGHTS_BYTES || !WEIGHTS_SHA256.equals(sha.toString())) {
                throw new IOException("O arquivo não corresponde a " + WEIGHTS + ".");
            }
            if (request.cancelled) throw new InterruptedException();
            Files.move(pending.toPath(), model.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } finally {
            pending.delete();
        }
    }

    private String infer(Request request) throws Exception {
        if (request.cancelled) throw new InterruptedException();
        File output = File.createTempFile("nora-reply-", ".txt", activity.getCacheDir());
        try {
            ProcessBuilder call = new ProcessBuilder(engine.getPath(), "-m", model.getPath(),
                "--offline", "-ngl", "0", "-t", "4", "-c", "1024", "-n", "48", "--no-display-prompt",
                "--no-warmup", "--no-conversation", "--temp", "0", "-p", request.prompt);
            call.environment().put("LD_LIBRARY_PATH", engine.getParent());
            call.environment().put("GGML_BACKEND_PATH", engine.getParent());
            call.redirectOutput(output);
            call.redirectError(new File("/dev/null"));
            Process process = call.start();
            request.process = process;
            if (request.cancelled) throw new InterruptedException();
            if (!process.waitFor(90, TimeUnit.SECONDS)) throw new IOException("O modelo levou mais de 90 segundos para responder.");
            if (process.exitValue() != 0) throw new IOException("O motor terminou com código " + process.exitValue() + ".");
            String answer = new String(Files.readAllBytes(output.toPath()), StandardCharsets.UTF_8)
                .replaceFirst("\\s*\\[end of text\\]\\s*$", "").trim();
            if (answer.isEmpty()) throw new IOException("O motor não retornou texto.");
            return answer;
        } finally {
            Process process = request.process;
            if (process != null && process.isAlive()) process.destroyForcibly();
            output.delete();
        }
    }

    private static String chatPrompt(JSONObject packet) {
        StringBuilder prompt = new StringBuilder("<|im_start|>system\nVocê é Nora, a IA local do NIX. Responda em português do Brasil, em até duas frases curtas.\n<|im_end|>\n");
        JSONArray history = packet.optJSONArray("history");
        if (history != null) {
            for (int i = Math.max(0, history.length() - 2); i < history.length(); i++) {
                JSONObject turn = history.optJSONObject(i);
                if (turn == null) continue;
                prompt.append("<|im_start|>user\n").append(safe(turn.optString("user"), 160))
                    .append("<|im_end|>\n<|im_start|>assistant\n").append(safe(turn.optString("assistant"), 160))
                    .append("<|im_end|>\n");
            }
        }
        return prompt.append("<|im_start|>user\n").append(safe(packet.optString("text"), 800))
            .append("<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n").toString();
    }

    private static String safe(String text, int max) {
        return text.substring(0, Math.min(text.length(), max)).replace("<|", "").replace("\0", "");
    }

    private void finish(Request request, String answer, String error) {
        if (closed || active != request) return;
        active = null;
        Map<String,Object> result = new HashMap<>();
        result.put("id", request.id);
        if (answer != null) result.put("answer", answer);
        if (error != null) result.put("error", error);
        send("result", result);
    }

    private void close() {
        closed = true;
        if (active != null) active.cancel();
        worker.shutdownNow();
    }

    private static final class Request {
        final long id;
        final String prompt;
        boolean selectingModel;
        volatile boolean cancelled;
        volatile Process process;

        Request(long id, String prompt) {
            this.id = id;
            this.prompt = prompt;
        }

        void cancel() {
            cancelled = true;
            Process current = process;
            if (current != null) current.destroyForcibly();
        }
    }

    public static final class ModelPicker extends Fragment {
        private java.util.function.Consumer<Uri> onPick;

        void open() {
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                .addCategory(Intent.CATEGORY_OPENABLE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), 1);
        }

        void dismiss() {
            if (isAdded()) getFragmentManager().beginTransaction().remove(this).commitAllowingStateLoss();
        }

        @Override public void onActivityResult(int request, int result, Intent data) {
            super.onActivityResult(request, result, data);
            if (request != 1) return;
            if (onPick != null) onPick.accept(result == Activity.RESULT_OK && data != null ? data.getData() : null);
            dismiss();
        }
    }
}
