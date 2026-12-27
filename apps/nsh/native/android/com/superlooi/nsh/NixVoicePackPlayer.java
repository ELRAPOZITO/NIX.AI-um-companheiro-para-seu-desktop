package com.superlooi.nsh;

import android.app.Activity;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.LruCache;
import android.view.View;
import android.widget.FrameLayout;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Reprodutor nativo de Voice Packs `.ogg` (Opus) com Audio Stitching (crossfade 20 ms)
 * e sincronização em tempo real de `lipSync` (40 ms) usando exclusivamente APIs AOSP
 * (`MediaExtractor` + `MediaCodec` + `AudioTrack` — 100% compatível com GNU GPL-3.0).
 *
 * Procura arquivos primeiro em `<filesDir>/voicepacks/` (permite atualizar pacotes ElevenLabs
 * no aparelho sem recompilar o APK) e faz fallback transparente para `assets/voicepacks/`.
 */
final class NixVoicePackPlayer {
    private static final String TAG = "NixVoicePackPlayer";
    private static final int OUTPUT_SAMPLE_RATE = 24000;
    private static final int DEFAULT_CROSSFADE_MS = 20;

    static void registerComponent(Activity activity) {
        FrameLayout root = activity.findViewById(android.R.id.content);
        if (root == null || root.getChildCount() == 0) return;
        View host = root.getChildAt(0);
        if (!"com.longbridge.nsh.NshView".equals(host.getClass().getName())) return;
        try {
            ClassLoader loader = host.getClass().getClassLoader();
            Class<?> factory = Class.forName("com.longbridge.nsh.NshComponent$Factory", true, loader);
            Class<?> component = Class.forName("com.longbridge.nsh.NshComponent", true, loader);
            Object value = Proxy.newProxyInstance(loader, new Class<?>[]{factory}, (proxy, method, args) -> {
                if ("create".equals(method.getName())) {
                    PlayerView view = new PlayerView(activity, args[0]);
                    return Proxy.newProxyInstance(loader, new Class<?>[]{component}, (p, m, a) -> {
                        switch (m.getName()) {
                            case "view": return view;
                            case "setProp":
                                if ("command".equals(a[0])) {
                                    view.handleCommand(a[1] instanceof String ? (String) a[1] : "");
                                }
                                return null;
                            case "destroy": view.dispose(); return null;
                            case "hashCode": return System.identityHashCode(p);
                            case "equals": return p == a[0];
                            default: return "NixVoicePackPlayer";
                        }
                    });
                }
                if ("hashCode".equals(method.getName())) return System.identityHashCode(proxy);
                if ("equals".equals(method.getName())) return proxy == args[0];
                return "NixVoicePackPlayerFactory";
            });
            host.getClass().getMethod("registerComponent", String.class, factory)
                .invoke(host, "nix.VoicePackPlayer", value);
        } catch (ReflectiveOperationException error) {
            throw new IllegalStateException("nix_voicepack_player_register", error);
        }
    }

    /** Costura segmentos PCM16 mono @ 24 kHz com crossfade suave de cosseno (~20 ms). */
    static short[] stitchWithCrossfade(List<short[]> segments, int sampleRate, int crossfadeMs) {
        List<short[]> nonEmpty = new ArrayList<>();
        for (short[] seg : segments) {
            if (seg != null && seg.length > 0) nonEmpty.add(seg);
        }
        if (nonEmpty.isEmpty()) return new short[0];
        if (nonEmpty.size() == 1) return nonEmpty.get(0);

        int fadeTarget = Math.max(0, Math.round((sampleRate * crossfadeMs) / 1000f));
        int[] overlaps = new int[nonEmpty.size() - 1];
        int total = nonEmpty.get(0).length;
        for (int i = 1; i < nonEmpty.size(); i++) {
            int ov = Math.min(fadeTarget, Math.min(nonEmpty.get(i - 1).length / 2, nonEmpty.get(i).length / 2));
            overlaps[i - 1] = ov;
            total += nonEmpty.get(i).length - ov;
        }

        short[] out = new short[total];
        System.arraycopy(nonEmpty.get(0), 0, out, 0, nonEmpty.get(0).length);
        int cursor = nonEmpty.get(0).length;
        for (int i = 1; i < nonEmpty.size(); i++) {
            short[] seg = nonEmpty.get(i);
            int ov = overlaps[i - 1];
            int joinStart = cursor - ov;
            for (int k = 0; k < ov; k++) {
                double t = ov > 1 ? ((double) k / (ov - 1)) : 0.5;
                double fadeOut = Math.cos(t * Math.PI * 0.5);
                double fadeIn = Math.sin(t * Math.PI * 0.5);
                int mixed = (int) Math.round(out[joinStart + k] * fadeOut + seg[k] * fadeIn);
                out[joinStart + k] = (short) Math.max(-32768, Math.min(32767, mixed));
            }
            if (seg.length > ov) {
                System.arraycopy(seg, ov, out, cursor, seg.length - ov);
            }
            cursor += seg.length - ov;
        }
        return out;
    }

    private static final class PlayerView extends View {
        private final Activity activity;
        private final Object bridge;
        private final Method emit;
        private final Handler mainHandler = new Handler(Looper.getMainLooper());
        private final ExecutorService playExecutor = Executors.newSingleThreadExecutor();
        private final AtomicBoolean abortFlag = new AtomicBoolean(false);
        // Cache LRU (máx. 6 MB de PCM) para números 0-59 e conectores responderem em < 15 ms
        private final LruCache<String, short[]> pcmCache = new LruCache<String, short[]>(3 * 1024 * 1024) {
            @Override protected int sizeOf(String key, short[] value) {
                return value != null ? value.length : 1;
            }
        };
        private volatile AudioTrack currentTrack;
        private String lastCommand = "";
        private volatile boolean disposed;

        PlayerView(Activity activity, Object bridge) throws NoSuchMethodException {
            super(activity);
            this.activity = activity;
            this.bridge = bridge;
            this.emit = bridge.getClass().getMethod("emit", String.class, Object.class);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        @Override protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            post(() -> {
                loadAndEmitManifest("amber");
                loadAndEmitManifest("nix");
            });
        }

        void handleCommand(String raw) {
            if (disposed || raw == null || raw.isEmpty() || raw.equals(lastCommand)) return;
            lastCommand = raw;
            try {
                JSONObject req = new JSONObject(raw);
                String action = req.optString("action", "");
                if ("stop".equals(action)) {
                    stopPlaybackInternal();
                } else if ("loadManifest".equals(action)) {
                    loadAndEmitManifest(req.optString("character", "amber"));
                } else if ("play".equals(action)) {
                    JSONArray filesArr = req.optJSONArray("files");
                    if (filesArr == null || filesArr.length() == 0) return;
                    List<String> files = new ArrayList<>();
                    for (int i = 0; i < filesArr.length(); i++) {
                        String path = filesArr.optString(i, "").trim();
                        if (!path.isEmpty()) files.add(path);
                    }
                    int crossfadeMs = req.optInt("crossfadeMs", DEFAULT_CROSSFADE_MS);
                    String expression = req.optString("expression", "original");
                    String playbackId = req.optString("playbackId", "");
                    playStitchedFiles(playbackId, files, crossfadeMs, expression);
                }
            } catch (Exception error) {
                Log.w(TAG, "Falha ao processar comando VoicePack", error);
            }
        }

        private void loadAndEmitManifest(String character) {
            final String safeChar = "nix".equals(character) ? "nix" : "amber";
            playExecutor.execute(() -> {
                if (disposed) return;
                String jsonText = readTextAssetOrFile("voicepacks/" + safeChar + "/voice_manifest.json");
                if (jsonText == null || jsonText.isEmpty()) return;
                mainHandler.post(() -> {
                    if (disposed) return;
                    Map<String, Object> payload = new HashMap<>();
                    payload.put("character", safeChar);
                    payload.put("manifestJson", jsonText);
                    try {
                        emit.invoke(bridge, "manifest", payload);
                    } catch (ReflectiveOperationException ignored) { }
                });
            });
        }

        private void stopPlaybackInternal() {
            abortFlag.set(true);
            AudioTrack track = currentTrack;
            if (track != null) {
                try {
                    track.pause();
                    track.flush();
                    track.stop();
                } catch (IllegalStateException ignored) { }
            }
        }

        private void playStitchedFiles(String playbackId, List<String> files, int crossfadeMs, String expression) {
            stopPlaybackInternal();
            playExecutor.execute(() -> {
                if (disposed) return;
                abortFlag.set(false);
                try {
                    List<short[]> decoded = new ArrayList<>();
                    for (String rawPath : files) {
                        if (abortFlag.get() || disposed) return;
                        String assetPath = rawPath.startsWith("assets/") ? rawPath.substring("assets/".length()) : rawPath;
                        short[] pcm = pcmCache.get(assetPath);
                        if (pcm == null) {
                            pcm = decodeAudioToMono24k(assetPath);
                            if (pcm != null && pcm.length > 0 && pcm.length <= OUTPUT_SAMPLE_RATE * 6) {
                                pcmCache.put(assetPath, pcm);
                            }
                        }
                        if (pcm != null && pcm.length > 0) decoded.add(pcm);
                    }
                    short[] stitched = stitchWithCrossfade(decoded, OUTPUT_SAMPLE_RATE, crossfadeMs);
                    if (stitched.length == 0 || abortFlag.get() || disposed) {
                        emitProgress(playbackId, false, 0, 0, expression, "empty");
                        return;
                    }
                    playPcm24k(playbackId, stitched, expression);
                } catch (Exception error) {
                    Log.w(TAG, "Erro ao reproduzir VoicePack", error);
                    emitProgress(playbackId, false, 0, 0, expression, "error");
                }
            });
        }

        private void playPcm24k(String playbackId, short[] pcm, String expression) {
            int durationMs = Math.max(40, Math.round((pcm.length * 1000f) / OUTPUT_SAMPLE_RATE));
            int minBuf = AudioTrack.getMinBufferSize(
                OUTPUT_SAMPLE_RATE,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            );
            int bufBytes = Math.max(minBuf * 2, OUTPUT_SAMPLE_RATE * 2 / 4);
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(Build.VERSION.SDK_INT >= 26 ? AudioAttributes.USAGE_ASSISTANT : AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
            AudioFormat format = new AudioFormat.Builder()
                .setSampleRate(OUTPUT_SAMPLE_RATE)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .build();

            AudioTrack track = new AudioTrack(
                attrs,
                format,
                bufBytes,
                AudioTrack.MODE_STREAM,
                android.media.AudioManager.AUDIO_SESSION_ID_GENERATE
            );
            currentTrack = track;
            try {
                track.play();
                emitProgress(playbackId, true, 0, durationMs, expression, "started");
                int chunkSize = (OUTPUT_SAMPLE_RATE * 40) / 1000; // 40 ms por passo
                int offset = 0;
                while (offset < pcm.length && !abortFlag.get() && !disposed) {
                    int count = Math.min(chunkSize, pcm.length - offset);
                    int written = track.write(pcm, offset, count);
                    if (written <= 0) break;
                    offset += written;
                    int headFrames = 0;
                    try {
                        headFrames = Math.max(0, track.getPlaybackHeadPosition());
                    } catch (IllegalStateException ignored) { }
                    int playedMs = Math.min(durationMs, Math.round((headFrames * 1000f) / OUTPUT_SAMPLE_RATE));
                    emitProgress(playbackId, true, playedMs, durationMs, expression, "playing");
                }
                while (!abortFlag.get() && !disposed) {
                    int headFrames = track.getPlaybackHeadPosition();
                    if (headFrames >= pcm.length) break;
                    int playedMs = Math.min(durationMs, Math.round((headFrames * 1000f) / OUTPUT_SAMPLE_RATE));
                    emitProgress(playbackId, true, playedMs, durationMs, expression, "playing");
                    try {
                        Thread.sleep(36L);
                    } catch (InterruptedException ignored) {
                        break;
                    }
                }
            } finally {
                try {
                    track.stop();
                } catch (IllegalStateException ignored) { }
                track.release();
                if (currentTrack == track) currentTrack = null;
                emitProgress(
                    playbackId,
                    false,
                    abortFlag.get() ? 0 : durationMs,
                    durationMs,
                    expression,
                    abortFlag.get() ? "interrupted" : "done"
                );
            }
        }

        private short[] decodeAudioToMono24k(String relativePath) {
            MediaExtractor extractor = new MediaExtractor();
            MediaCodec codec = null;
            AssetFileDescriptor afd = null;
            try {
                File userFile = resolveUserFile(relativePath);
                if (userFile != null && userFile.isFile()) {
                    extractor.setDataSource(userFile.getAbsolutePath());
                } else {
                    afd = activity.getAssets().openFd(relativePath);
                    extractor.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                }

                int trackIndex = -1;
                MediaFormat format = null;
                for (int i = 0; i < extractor.getTrackCount(); i++) {
                    MediaFormat f = extractor.getTrackFormat(i);
                    String mime = f.getString(MediaFormat.KEY_MIME);
                    if (mime != null && mime.startsWith("audio/")) {
                        trackIndex = i;
                        format = f;
                        break;
                    }
                }
                if (trackIndex < 0 || format == null) return null;
                extractor.selectTrack(trackIndex);

                String mime = format.getString(MediaFormat.KEY_MIME);
                int srcRate = format.containsKey(MediaFormat.KEY_SAMPLE_RATE)
                    ? format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                    : 48000;
                int srcChannels = format.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                    ? format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                    : 1;

                codec = MediaCodec.createDecoderByType(mime);
                codec.configure(format, null, null, 0);
                codec.start();

                ByteArrayOutputStream pcmBytes = new ByteArrayOutputStream(32768);
                MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
                boolean inputDone = false;
                boolean outputDone = false;

                while (!outputDone && !abortFlag.get() && !disposed) {
                    if (!inputDone) {
                        int inIdx = codec.dequeueInputBuffer(10_000L);
                        if (inIdx >= 0) {
                            ByteBuffer inBuf = codec.getInputBuffer(inIdx);
                            int sampleSize = inBuf != null ? extractor.readSampleData(inBuf, 0) : -1;
                            if (sampleSize < 0) {
                                codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                inputDone = true;
                            } else {
                                codec.queueInputBuffer(inIdx, 0, sampleSize, extractor.getSampleTime(), 0);
                                extractor.advance();
                            }
                        }
                    }
                    int outIdx = codec.dequeueOutputBuffer(info, 10_000L);
                    if (outIdx >= 0) {
                        ByteBuffer outBuf = codec.getOutputBuffer(outIdx);
                        if (outBuf != null && info.size > 0) {
                            byte[] chunk = new byte[info.size];
                            outBuf.position(info.offset);
                            outBuf.limit(info.offset + info.size);
                            outBuf.get(chunk);
                            pcmBytes.write(chunk);
                        }
                        codec.releaseOutputBuffer(outIdx, false);
                        if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                            outputDone = true;
                        }
                    } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        MediaFormat outFmt = codec.getOutputFormat();
                        if (outFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                            srcRate = outFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                        }
                        if (outFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                            srcChannels = outFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                        }
                    }
                }

                byte[] raw = pcmBytes.toByteArray();
                int totalShorts = raw.length / 2;
                if (totalShorts <= 0) return new short[0];
                short[] interleaved = new short[totalShorts];
                ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(interleaved);

                // Downmix para mono se necessário
                short[] mono;
                if (srcChannels > 1) {
                    int frames = totalShorts / srcChannels;
                    mono = new short[frames];
                    for (int i = 0; i < frames; i++) {
                        int sum = 0;
                        for (int ch = 0; ch < srcChannels; ch++) sum += interleaved[i * srcChannels + ch];
                        mono[i] = (short) (sum / srcChannels);
                    }
                } else {
                    mono = interleaved;
                }

                if (srcRate == OUTPUT_SAMPLE_RATE) return mono;
                // Reamostragem linear leve (ex.: 48 kHz nativo Opus -> 24 kHz)
                int outLen = Math.max(1, (int) Math.round(mono.length * (OUTPUT_SAMPLE_RATE / (double) srcRate)));
                short[] resampled = new short[outLen];
                double ratio = (double) (mono.length - 1) / Math.max(1, outLen - 1);
                for (int i = 0; i < outLen; i++) {
                    double pos = i * ratio;
                    int lo = (int) pos;
                    int hi = Math.min(mono.length - 1, lo + 1);
                    double frac = pos - lo;
                    resampled[i] = (short) Math.round(mono[lo] * (1.0 - frac) + mono[hi] * frac);
                }
                return resampled;
            } catch (Exception error) {
                Log.w(TAG, "Falha ao decodificar " + relativePath, error);
                return null;
            } finally {
                if (codec != null) {
                    try { codec.stop(); } catch (Exception ignored) { }
                    try { codec.release(); } catch (Exception ignored) { }
                }
                extractor.release();
                if (afd != null) {
                    try { afd.close(); } catch (Exception ignored) { }
                }
            }
        }

        private File resolveUserFile(String relativePath) {
            if (relativePath == null || relativePath.contains("..")) return null;
            File internal = new File(activity.getFilesDir(), relativePath);
            if (internal.isFile()) return internal;
            File ext = activity.getExternalFilesDir(null);
            if (ext != null) {
                File extFile = new File(ext, relativePath);
                if (extFile.isFile()) return extFile;
            }
            return null;
        }

        private String readTextAssetOrFile(String relativePath) {
            try {
                File userFile = resolveUserFile(relativePath);
                InputStream in = userFile != null
                    ? new FileInputStream(userFile)
                    : activity.getAssets().open(relativePath, AssetManager.ACCESS_STREAMING);
                try (InputStream stream = in) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = stream.read(buf)) != -1) out.write(buf, 0, n);
                    return out.toString(StandardCharsets.UTF_8.name());
                }
            } catch (Exception ignored) {
                return null;
            }
        }

        private void emitProgress(
            String playbackId,
            boolean active,
            int positionMs,
            int durationMs,
            String expression,
            String kind
        ) {
            if (disposed) return;
            mainHandler.post(() -> {
                if (disposed) return;
                Map<String, Object> payload = new HashMap<>();
                payload.put("playbackId", playbackId);
                payload.put("active", active);
                payload.put("positionMs", positionMs);
                payload.put("durationMs", durationMs);
                payload.put("expression", expression);
                payload.put("kind", kind);
                try {
                    emit.invoke(bridge, "progress", payload);
                } catch (ReflectiveOperationException ignored) { }
            });
        }

        void dispose() {
            disposed = true;
            stopPlaybackInternal();
            playExecutor.shutdownNow();
            pcmCache.evictAll();
        }
    }
}
