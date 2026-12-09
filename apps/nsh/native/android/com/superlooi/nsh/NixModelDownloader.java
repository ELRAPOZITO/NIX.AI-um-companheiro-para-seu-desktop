package com.superlooi.nsh;

import android.app.Activity;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.StatFs;
import android.view.View;
import android.widget.FrameLayout;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.apache.commons.compress.archivers.tar.TarArchiveEntry;
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream;
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream;

/**
 * Native Android HTTPS streaming downloader & installer for official NIX.AI GGUF LLMs,
 * vision mmproj, and offline hearing/voice packs (Whisper INT8, Silero VAD v5, Sherpa KWS,
 * Piper Faber/Cadu, Kokoro INT8).
 *
 * Security & Reliability:
 * - Only downloads from hardcoded allowlisted official HuggingFace/GitHub URLs mapped by itemId.
 * - Checks free storage before starting (StatFs).
 * - Writes to atomic `.part` files with HTTP Range resume support and clean deletion on cancel/error.
 * - Verifies GGUF magic header ("GGUF") and computes SHA-256 (with strict check for pinned packs).
 * - Protects `.tar.bz2` extraction against path traversal (Zip-Slip).
 */
final class NixModelDownloader {
    private static final String KWS_KEYWORDS_PT_BR =
        "N IY1 K S :1.5 #0.25 @NIX\n" +
        "N IH1 K S :1.5 #0.25 @NIX\n" +
        "N IY1 K IH0 S :1.5 #0.28 @NIX\n" +
        "N IH1 K IH0 S :1.5 #0.28 @NIX\n" +
        "N IY1 K SH :1.5 #0.30 @NIX\n" +
        "OY1 N IY1 K S :1.2 #0.25 @OI_NIX\n";

    private static final class ItemSpec {
        final String id;
        final String url;
        final String kind; // "gguf" | "onnx_file" | "tar_bz2_whisper" | "tar_bz2_kws" | "tar_bz2_voice"
        final String relativeTarget;
        final long minFreeBytes;
        final String expectedSha256; // optional for single-file pinned verification

        ItemSpec(String id, String url, String kind, String relativeTarget, long minFreeBytes, String expectedSha256) {
            this.id = id;
            this.url = url;
            this.kind = kind;
            this.relativeTarget = relativeTarget;
            this.minFreeBytes = minFreeBytes;
            this.expectedSha256 = expectedSha256;
        }
    }

    private static final Map<String, ItemSpec> CATALOG = buildCatalog();

    private static Map<String, ItemSpec> buildCatalog() {
        Map<String, ItemSpec> m = new HashMap<>();
        // 4 Official GGUF LLMs
        m.put("qwen3-0.6b-q8_0", new ItemSpec(
            "qwen3-0.6b-q8_0",
            "https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q8_0.gguf",
            "gguf", "Qwen3-0.6B-Q8_0.gguf", 900L * 1024 * 1024, null));
        m.put("qwen3-4b-q4_0", new ItemSpec(
            "qwen3-4b-q4_0",
            "https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_0.gguf",
            "gguf", "Qwen3-4B-Instruct-2507-Q4_0.gguf", 2800L * 1024 * 1024, null));
        m.put("gemma-4-e4b-q4_0", new ItemSpec(
            "gemma-4-e4b-q4_0",
            "https://huggingface.co/ggml-org/gemma-4-E4B-it-GGUF/resolve/main/gemma-4-E4B-it-Q4_0.gguf",
            "gguf", "gemma-4-E4B-it-Q4_0.gguf", 5200L * 1024 * 1024, null));
        m.put("qwen3-8b-q4_0", new ItemSpec(
            "qwen3-8b-q4_0",
            "https://huggingface.co/bartowski/Qwen_Qwen3-8B-GGUF/resolve/main/Qwen_Qwen3-8B-Q4_0.gguf",
            "gguf", "Qwen3-8B-Q4_0.gguf", 5400L * 1024 * 1024, null));

        // Vision projector mmproj for Gemma 4 E4B
        m.put("mmproj-gemma-4-e4b", new ItemSpec(
            "mmproj-gemma-4-e4b",
            "https://huggingface.co/ggml-org/gemma-4-E4B-it-GGUF/resolve/main/mmproj-gemma-4-E4B-it-Q8_0.gguf",
            "gguf", "mmproj-gemma-4-E4B-it-Q8_0.gguf", 750L * 1024 * 1024, null));

        // Offline Hearing & Voice Packs (Apache-2.0 / MIT)
        m.put("silero-vad-v5", new ItemSpec(
            "silero-vad-v5",
            "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad_v5.onnx",
            "onnx_file", "hearing/silero_vad.onnx", 10L * 1024 * 1024,
            "6b99cbfd39246b6706f98ec13c7c50c6b299181f2474fa05cbc8046acc274396"));
        m.put("whisper-base-int8", new ItemSpec(
            "whisper-base-int8",
            "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-base.tar.bz2",
            "tar_bz2_whisper", "hearing/whisper-int8", 650L * 1024 * 1024, null));
        m.put("sherpa-kws-nix", new ItemSpec(
            "sherpa-kws-nix",
            "https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20.tar.bz2",
            "tar_bz2_kws", "hearing/kws", 30L * 1024 * 1024, null));
        m.put("piper-faber-ptbr", new ItemSpec(
            "piper-faber-ptbr",
            "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-pt_BR-faber-medium.tar.bz2",
            "tar_bz2_voice", "voice/vits-piper-pt_BR-faber-medium", 160L * 1024 * 1024, null));
        m.put("piper-cadu-ptbr", new ItemSpec(
            "piper-cadu-ptbr",
            "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-pt_BR-cadu-medium.tar.bz2",
            "tar_bz2_voice", "voice/vits-piper-pt_BR-cadu-medium", 160L * 1024 * 1024, null));
        m.put("kokoro-int8-multilang", new ItemSpec(
            "kokoro-int8-multilang",
            "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-multi-lang-v1_0.tar.bz2",
            "tar_bz2_voice", "voice/kokoro-int8-multi-lang-v1_0", 350L * 1024 * 1024, null));
        return m;
    }

    static void registerComponent(Activity owner) {
        FrameLayout root = owner.findViewById(android.R.id.content);
        if (root == null || root.getChildCount() == 0) return;
        View host = root.getChildAt(0);
        if (!host.getClass().getName().equals("com.longbridge.nsh.NshView")) return;
        try {
            ClassLoader loader = host.getClass().getClassLoader();
            Class<?> factory = Class.forName("com.longbridge.nsh.NshComponent$Factory", true, loader);
            Class<?> component = Class.forName("com.longbridge.nsh.NshComponent", true, loader);
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (proxy, method, args) -> {
                if ("create".equals(method.getName())) {
                    Bridge bridge = new Bridge(owner, args[0]);
                    return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                        switch (m.getName()) {
                            case "view": return bridge;
                            case "setProp":
                                if ("command".equals(a[0]) && a[1] instanceof String) {
                                    bridge.handleCommand((String) a[1]);
                                }
                                return null;
                            case "destroy": bridge.dispose(); return null;
                            case "hashCode": return System.identityHashCode(p);
                            case "equals": return p == a[0];
                            case "toString": return "NixModelDownloader";
                            default: return null;
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixModelDownloaderFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.ModelDownloader", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_model_downloader_register", error);
        }
    }

    private static final class Bridge extends View {
        private final Context appContext;
        private final Object context;
        private final Method emit;
        private final Handler main = new Handler(Looper.getMainLooper());
        private final ExecutorService executor = Executors.newSingleThreadExecutor();
        private final AtomicBoolean cancelled = new AtomicBoolean(false);
        private volatile boolean active;
        private volatile String activeId = "";
        private String lastCommand = "";

        Bridge(Activity owner, Object context) throws NoSuchMethodException {
            super(owner);
            this.appContext = owner.getApplicationContext();
            this.context = context;
            this.emit = context.getClass().getMethod("emit", String.class, Object.class);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        void handleCommand(String raw) {
            if (raw == null || raw.isEmpty() || raw.equals(lastCommand)) return;
            lastCommand = raw;
            // Format: "<seq>:<action>:<itemId>" e.g. "1:download:qwen3-0.6b-q8_0" or "2:cancel:" or "3:delete:qwen3-0.6b-q8_0"
            String[] parts = raw.split(":", 3);
            if (parts.length < 2) return;
            String action = parts[1];
            String itemId = parts.length >= 3 ? parts[2] : "";

            if ("cancel".equals(action)) {
                cancelled.set(true);
                emitStatus(activeId.isEmpty() ? itemId : activeId, "cancelled", 0, 0, "Download cancelado.", null);
                return;
            }
            if ("delete".equals(action)) {
                final String targetId = itemId;
                executor.submit(() -> deleteItem(targetId));
                return;
            }
            if ("download".equals(action)) {
                final ItemSpec spec = CATALOG.get(itemId);
                if (spec == null) {
                    emitStatus(itemId, "error", 0, 0, "Item desconhecido no catálogo oficial.", null);
                    return;
                }
                if (active) {
                    emitStatus(itemId, "error", 0, 0, "Já existe um download em andamento (" + activeId + ").", null);
                    return;
                }
                cancelled.set(false);
                active = true;
                activeId = spec.id;
                executor.submit(() -> runDownload(spec));
            }
        }

        private File modelsRoot() {
            File ext = appContext.getExternalFilesDir("models");
            if (ext != null) {
                ext.mkdirs();
                return ext;
            }
            File internal = new File(appContext.getFilesDir(), "models");
            internal.mkdirs();
            return internal;
        }

        private void deleteItem(String itemId) {
            ItemSpec spec = CATALOG.get(itemId);
            if (spec == null) {
                emitStatus(itemId, "error", 0, 0, "Item não encontrado.", null);
                return;
            }
            File target = new File(modelsRoot(), spec.relativeTarget);
            deleteRecursive(target);
            File part = new File(modelsRoot(), ".dl-" + spec.id + ".part");
            if (part.exists()) part.delete();
            emitStatus(itemId, "deleted", 0, 0, "Removido com sucesso.", null);
        }

        private void runDownload(ItemSpec spec) {
            File root = modelsRoot();
            File part = new File(root, ".dl-" + spec.id + ".part");
            try {
                // 1. Check free disk space
                StatFs stat = new StatFs(root.getAbsolutePath());
                long availBytes = stat.getAvailableBytes();
                if (availBytes < spec.minFreeBytes) {
                    long reqMb = spec.minFreeBytes / (1024 * 1024);
                    long freeMb = availBytes / (1024 * 1024);
                    emitStatus(spec.id, "error", 0, 0,
                        "Espaço insuficiente: necessário ~" + reqMb + " MB livres (disponível " + freeMb + " MB).", null);
                    return;
                }

                emitStatus(spec.id, "downloading", 0, 0, "Conectando ao servidor oficial…", null);

                // 2. Stream download with redirect handling & optional Range resume
                long existingLen = part.exists() ? part.length() : 0L;
                HttpURLConnection conn = openWithRedirects(spec.url, existingLen);
                int code = conn.getResponseCode();
                boolean resuming = (code == 206 && existingLen > 0);
                if (code == 416) {
                    // Range invalid -> restart clean
                    conn.disconnect();
                    part.delete();
                    existingLen = 0L;
                    conn = openWithRedirects(spec.url, 0L);
                    code = conn.getResponseCode();
                    resuming = false;
                }
                if (code < 200 || code >= 300) {
                    conn.disconnect();
                    emitStatus(spec.id, "error", 0, 0, "Falha HTTP " + code + " ao baixar componente.", null);
                    return;
                }

                long contentLen = conn.getContentLengthLong();
                long totalBytes = contentLen > 0 ? (resuming ? existingLen + contentLen : contentLen) : 0L;
                long downloaded = resuming ? existingLen : 0L;

                try (InputStream in = new BufferedInputStream(conn.getInputStream(), 64 * 1024);
                     FileOutputStream out = new FileOutputStream(part, resuming)) {
                    byte[] buf = new byte[64 * 1024];
                    long lastEmitMs = 0L;
                    int read;
                    while ((read = in.read(buf)) != -1) {
                        if (cancelled.get()) {
                            out.close();
                            part.delete();
                            emitStatus(spec.id, "cancelled", 0, totalBytes, "Download cancelado e arquivo parcial removido.", null);
                            return;
                        }
                        out.write(buf, 0, read);
                        downloaded += read;
                        long now = System.currentTimeMillis();
                        if (now - lastEmitMs >= 350L) {
                            lastEmitMs = now;
                            emitStatus(spec.id, "downloading", downloaded, totalBytes, "Baixando…", null);
                        }
                    }
                    out.flush();
                } finally {
                    conn.disconnect();
                }

                if (cancelled.get()) {
                    part.delete();
                    emitStatus(spec.id, "cancelled", 0, totalBytes, "Download cancelado.", null);
                    return;
                }

                // 3. Verify integrity & install atomically
                emitStatus(spec.id, "verifying", downloaded, Math.max(totalBytes, downloaded), "Verificando integridade…", null);

                if ("gguf".equals(spec.kind)) {
                    verifyGgufHeader(part);
                    String sha = computeSha256(part);
                    File dest = new File(root, spec.relativeTarget);
                    if (dest.getParentFile() != null) dest.getParentFile().mkdirs();
                    if (dest.exists()) dest.delete();
                    if (!part.renameTo(dest)) {
                        copyFile(part, dest);
                        part.delete();
                    }
                    emitStatus(spec.id, "installed", dest.length(), dest.length(), "Modelo instalado e verificado.", sha);
                } else if ("onnx_file".equals(spec.kind)) {
                    String sha = computeSha256(part);
                    if (spec.expectedSha256 != null && !spec.expectedSha256.equalsIgnoreCase(sha)) {
                        part.delete();
                        emitStatus(spec.id, "error", 0, 0, "Falha de integridade SHA-256 — arquivo descartado.", null);
                        return;
                    }
                    File dest = new File(root, spec.relativeTarget);
                    if (dest.getParentFile() != null) dest.getParentFile().mkdirs();
                    if (dest.exists()) dest.delete();
                    if (!part.renameTo(dest)) {
                        copyFile(part, dest);
                        part.delete();
                    }
                    emitStatus(spec.id, "installed", dest.length(), dest.length(), "Componente instalado e verificado (SHA-256).", sha);
                } else {
                    emitStatus(spec.id, "verifying", downloaded, Math.max(totalBytes, downloaded), "Extraindo pacote offline…", null);
                    extractTarBz2(part, root, spec);
                    part.delete();
                    emitStatus(spec.id, "installed", downloaded, Math.max(totalBytes, downloaded), "Pacote extraído e pronto para uso offline.", null);
                }
            } catch (Throwable err) {
                if (cancelled.get()) {
                    part.delete();
                    emitStatus(spec.id, "cancelled", 0, 0, "Download cancelado.", null);
                } else {
                    part.delete();
                    String msg = err.getMessage() != null ? err.getMessage() : err.getClass().getSimpleName();
                    emitStatus(spec.id, "error", 0, 0, "Erro no download: " + msg, null);
                }
            } finally {
                active = false;
                activeId = "";
            }
        }

        private HttpURLConnection openWithRedirects(String urlStr, long rangeStart) throws IOException {
            String current = urlStr;
            for (int i = 0; i < 8; i++) {
                HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(20_000);
                conn.setReadTimeout(45_000);
                conn.setRequestProperty("User-Agent", "NIX.AI-Android/1.18.23");
                if (rangeStart > 0) {
                    conn.setRequestProperty("Range", "bytes=" + rangeStart + "-");
                }
                int code = conn.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String loc = conn.getHeaderField("Location");
                    conn.disconnect();
                    if (loc == null || loc.isEmpty()) throw new IOException("Redirect sem Location");
                    current = new URL(new URL(current), loc).toString();
                    continue;
                }
                return conn;
            }
            throw new IOException("Muitos redirecionamentos HTTP");
        }

        private void verifyGgufHeader(File file) throws IOException {
            if (file.length() < 64) throw new IOException("Arquivo GGUF incompleto");
            byte[] magic = new byte[4];
            try (FileInputStream fis = new FileInputStream(file)) {
                if (fis.read(magic) != 4
                    || magic[0] != 'G' || magic[1] != 'G' || magic[2] != 'U' || magic[3] != 'F') {
                    throw new IOException("Cabeçalho mágico GGUF inválido — arquivo corrompido");
                }
            }
        }

        private String computeSha256(File file) throws Exception {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[128 * 1024];
            try (FileInputStream fis = new FileInputStream(file)) {
                int r;
                while ((r = fis.read(buf)) != -1) {
                    md.update(buf, 0, r);
                }
            }
            byte[] digest = md.digest();
            StringBuilder sb = new StringBuilder(64);
            for (byte b : digest) sb.append(String.format(Locale.US, "%02x", b & 0xFF));
            return sb.toString();
        }

        private void extractTarBz2(File archive, File root, ItemSpec spec) throws IOException {
            File targetDir = new File(root, spec.relativeTarget);
            File staging = new File(root, ".stage-" + spec.id);
            deleteRecursive(staging);
            staging.mkdirs();
            String stagingCanon = staging.getCanonicalPath() + File.separator;

            try (InputStream fi = new BufferedInputStream(new FileInputStream(archive), 64 * 1024);
                 BZip2CompressorInputStream bzi = new BZip2CompressorInputStream(fi);
                 TarArchiveInputStream tar = new TarArchiveInputStream(bzi)) {
                TarArchiveEntry entry;
                byte[] buf = new byte[64 * 1024];
                while ((entry = tar.getNextTarEntry()) != null) {
                    if (cancelled.get()) throw new IOException("Cancelado durante extração");
                    String name = entry.getName().replace('\\', '/');
                    while (name.startsWith("./")) name = name.substring(2);
                    if (name.isEmpty()) continue;

                    // Strip top-level archive folder (e.g. "sherpa-onnx-whisper-base/")
                    int slash = name.indexOf('/');
                    String rel = slash >= 0 ? name.substring(slash + 1) : name;
                    if (rel.isEmpty()) continue;

                    // For Whisper INT8, only keep INT8 weights & tokens (saves ~450 MB!)
                    if ("tar_bz2_whisper".equals(spec.kind)) {
                        if (entry.isDirectory()) continue;
                        if (!(rel.endsWith("int8.onnx") || rel.endsWith("tokens.txt"))) continue;
                    }
                    // For Sherpa KWS, only keep encoder/decoder/joiner/tokens
                    if ("tar_bz2_kws".equals(spec.kind)) {
                        if (entry.isDirectory()) continue;
                        if (!(rel.endsWith(".onnx") || rel.endsWith("tokens.txt"))) continue;
                    }

                    File out = new File(staging, rel);
                    String outCanon = out.getCanonicalPath();
                    if (!outCanon.startsWith(stagingCanon)) {
                        throw new IOException("Caminho inválido no arquivo compactado: " + rel);
                    }
                    if (entry.isDirectory()) {
                        out.mkdirs();
                    } else {
                        if (out.getParentFile() != null) out.getParentFile().mkdirs();
                        try (FileOutputStream fos = new FileOutputStream(out)) {
                            int r;
                            while ((r = tar.read(buf)) != -1) {
                                fos.write(buf, 0, r);
                            }
                        }
                    }
                }
            }

            // Write validated PT-BR keywords.txt for Sherpa KWS ("NIX" / "Oi NIX")
            if ("tar_bz2_kws".equals(spec.kind)) {
                File kwFile = new File(staging, "keywords.txt");
                try (FileOutputStream fos = new FileOutputStream(kwFile)) {
                    fos.write(KWS_KEYWORDS_PT_BR.getBytes(StandardCharsets.UTF_8));
                }
            }

            if (targetDir.getParentFile() != null) targetDir.getParentFile().mkdirs();
            deleteRecursive(targetDir);
            if (!staging.renameTo(targetDir)) {
                throw new IOException("Falha ao mover pacote extraído para " + targetDir.getName());
            }
        }

        private void copyFile(File src, File dst) throws IOException {
            byte[] buf = new byte[128 * 1024];
            try (FileInputStream in = new FileInputStream(src); FileOutputStream out = new FileOutputStream(dst)) {
                int r;
                while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
            }
        }

        private void deleteRecursive(File f) {
            if (f == null || !f.exists()) return;
            if (f.isDirectory()) {
                File[] children = f.listFiles();
                if (children != null) {
                    for (File c : children) deleteRecursive(c);
                }
            }
            f.delete();
        }

        private void emitStatus(String itemId, String phase, long bytes, long total, String message, String sha256) {
            final Map<String, Object> payload = new HashMap<>();
            payload.put("itemId", itemId);
            payload.put("phase", phase);
            payload.put("bytesDownloaded", bytes);
            payload.put("totalBytes", total);
            payload.put("progress01", total > 0 ? Math.min(1.0, (double) bytes / (double) total) : 0.0);
            payload.put("message", message != null ? message : "");
            if (sha256 != null) payload.put("sha256", sha256);
            main.post(() -> {
                try {
                    emit.invoke(context, "progress", payload);
                } catch (Throwable ignored) {}
            });
        }

        void dispose() {
            cancelled.set(true);
            executor.shutdownNow();
        }
    }
}
