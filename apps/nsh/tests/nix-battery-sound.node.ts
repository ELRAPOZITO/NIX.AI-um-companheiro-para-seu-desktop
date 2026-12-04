import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createNixBatteryResponder,
  createNixLocalSoundGate,
  describeNixBatteryReaction,
  NIX_CUE_SAMPLE_RATE,
  nixCueDurationMs,
  selectNixSoundForBattery,
  selectNixSoundForGesture,
  selectNixSoundForMotion,
  synthesizeNixCuePcm,
  type NixLocalSoundCue,
} from "../nix-battery-sound.js";
import { VoiceRuntime, type VoiceAudioPort, type VoiceSocket } from "../runtime/voice.js";
import { getNixSceneSpec } from "../nix-interactions.js";

test("battery responder reacts to plug, full charge, unplug, and low/critical thresholds without noise spam", () => {
  const responder = createNixBatteryResponder({
    lowCooldownMs: 60_000,
    fullCooldownMs: 60_000,
    plugCooldownMs: 2_000,
  });

  // Initial normal reading sets baseline silently
  assert.equal(responder.update({ level: 54, charging: false, full: false, plugged: "none", ms: 1_000 }), undefined);

  // Plugged in triggers charge reaction
  const plugged = responder.update({ level: 54, charging: true, full: false, plugged: "ac", ms: 5_000 });
  assert.ok(plugged);
  assert.equal(plugged.event, "plugged_in");
  assert.equal(plugged.sound, "charge_up");
  assert.ok(getNixSceneSpec(plugged.scene).ms > 0);

  // Rapid chatter within plugCooldown is suppressed
  assert.equal(responder.update({ level: 54, charging: false, full: false, plugged: "none", ms: 5_500 }), undefined);
  assert.equal(responder.update({ level: 54, charging: true, full: false, plugged: "ac", ms: 6_000 }), undefined);

  // Reaching 100% triggers full reaction once
  const full = responder.update({ level: 100, charging: true, full: true, plugged: "ac", ms: 15_000 });
  assert.ok(full);
  assert.equal(full.event, "full");
  assert.equal(full.sound, "full_chime");
  assert.equal(responder.update({ level: 100, charging: true, full: true, plugged: "ac", ms: 25_000 }), undefined);

  // Unplugging after cooldown triggers unplug reaction
  const unplugged = responder.update({ level: 99, charging: false, full: false, plugged: "none", ms: 30_000 });
  assert.ok(unplugged);
  assert.equal(unplugged.event, "unplugged");
  assert.equal(unplugged.sound, "unplug");

  // Dropping to low battery triggers low_battery once; ±1% jitter (15 -> 16 -> 15) must not re-fire
  const low = responder.update({ level: 15, charging: false, full: false, plugged: "none", ms: 40_000 });
  assert.ok(low);
  assert.equal(low.event, "low_battery");
  assert.equal(low.sound, "sleepy_sigh");
  assert.equal(responder.update({ level: 16, charging: false, full: false, plugged: "none", ms: 42_000 }), undefined);
  assert.equal(responder.update({ level: 15, charging: false, full: false, plugged: "none", ms: 44_000 }), undefined);
  assert.equal(responder.update({ level: 14, charging: false, full: false, plugged: "none", ms: 45_000 }), undefined);

  // Crossing critical threshold triggers critical_battery immediately; ±1% jitter (7 -> 8 -> 7) must not re-fire
  const critical = responder.update({ level: 7, charging: false, full: false, plugged: "none", ms: 50_000 });
  assert.ok(critical);
  assert.equal(critical.event, "critical_battery");
  assert.equal(critical.sound, "sleepy_sigh");
  assert.equal(responder.update({ level: 8, charging: false, full: false, plugged: "none", ms: 52_000 }), undefined);
  assert.equal(responder.update({ level: 7, charging: false, full: false, plugged: "none", ms: 54_000 }), undefined);
});

test("battery responder alerts once on startup at low or critical battery and ignores non-monotonic timestamps", () => {
  const lowStart = createNixBatteryResponder();
  const initialLow = lowStart.update({ level: 12, charging: false, full: false, plugged: "none", ms: 1_000 });
  assert.ok(initialLow);
  assert.equal(initialLow.event, "low_battery");
  assert.equal(lowStart.update({ level: 12, charging: false, full: false, plugged: "none", ms: 5_000 }), undefined);

  // Starting already critical must not emit a spurious low_battery on the next sample
  const criticalStart = createNixBatteryResponder();
  const initialCritical = criticalStart.update({ level: 6, charging: false, full: false, plugged: "none", ms: 10_000 });
  assert.ok(initialCritical);
  assert.equal(initialCritical.event, "critical_battery");
  assert.equal(criticalStart.update({ level: 5, charging: false, full: false, plugged: "none", ms: 12_000 }), undefined);

  // Negative or backward timestamps are ignored without corrupting state/cooldowns
  assert.equal(criticalStart.update({ level: 5, charging: true, full: false, plugged: "usb", ms: -50 }), undefined);
  assert.equal(criticalStart.update({ level: 5, charging: true, full: false, plugged: "usb", ms: 9_000 }), undefined);
  const realPlug = criticalStart.update({ level: 5, charging: true, full: false, plugged: "dock", ms: 15_000 });
  assert.ok(realPlug);
  assert.equal(realPlug.event, "plugged_in");
});

test("synthesizes bounded, non-silent 24kHz PCM16 buffers for all 8 local companion sound cues", () => {
  const cues: readonly NixLocalSoundCue[] = [
    "curious_chirp",
    "happy_pop",
    "playful_boing",
    "charge_up",
    "unplug",
    "full_chime",
    "sleepy_sigh",
    "dizzy_wobble",
  ];

  for (const cue of cues) {
    const pcm = synthesizeNixCuePcm(cue);
    const expectedSamples = Math.round((nixCueDurationMs(cue) * NIX_CUE_SAMPLE_RATE) / 1000);
    assert.equal(pcm.byteLength, expectedSamples * 2, cue);
    // Cached instance reused on repeat calls
    assert.equal(synthesizeNixCuePcm(cue), pcm, cue);

    const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    let peak = 0;
    for (let i = 0; i < expectedSamples; i++) {
      peak = Math.max(peak, Math.abs(view.getInt16(i * 2, true)));
    }
    assert.ok(peak > 1500 && peak < 31000, `${cue} peak=${peak}`);
    // Smooth envelope starts and ends near zero (no DC click)
    assert.ok(Math.abs(view.getInt16(0, true)) < 500, `${cue} start click`);
    assert.ok(Math.abs(view.getInt16((expectedSamples - 1) * 2, true)) < 500, `${cue} end click`);
  }
});

test("maps gaze, motion, and battery events to local cues and respects quiet personality, NaN, and clock jumps", () => {
  assert.equal(selectNixSoundForGesture("orient"), "curious_chirp");
  assert.equal(selectNixSoundForGesture("winkSettle"), "happy_pop");
  assert.equal(selectNixSoundForGesture("recoil"), "playful_boing");
  assert.equal(selectNixSoundForGesture("drowsy"), "sleepy_sigh");
  assert.equal(selectNixSoundForMotion("dizzy"), "dizzy_wobble");
  assert.equal(selectNixSoundForMotion("waking"), "happy_pop");
  assert.equal(selectNixSoundForBattery("plugged_in"), "charge_up");
  assert.equal(selectNixSoundForBattery("full"), "full_chime");

  assert.equal(describeNixBatteryReaction("plugged_in", 72, "pt-BR"), "Carregando · 72%");
  assert.equal(describeNixBatteryReaction("low_battery", 14, "en-US"), "Low battery · 14%");
  assert.equal(describeNixBatteryReaction("full", 100, "zh-CN"), "电量已充满 · 100%");

  const gate = createNixLocalSoundGate(1000);
  assert.equal(gate.shouldPlay(Number.NaN, { personality: "calmo", source: "touch" }), false);
  assert.equal(gate.shouldPlay(1_000, { personality: "quieto", source: "idle" }), false);
  assert.equal(gate.shouldPlay(1_000, { personality: "quieto", source: "camera" }), false);
  assert.equal(gate.shouldPlay(1_000, { personality: "calmo", source: "touch" }), true);
  assert.equal(gate.shouldPlay(1_400, { personality: "calmo", source: "touch" }), false);
  assert.equal(gate.shouldPlay(1_500, { personality: "calmo", source: "battery" }), true);
  // Clock jump backward (NTP) recovers instead of muting forever
  assert.equal(gate.shouldPlay(200, { personality: "calmo", source: "touch" }), true);
});

test("VoiceRuntime.playLocalCue avoids standbyPreparing races, uses playCuePcm in standby, and blocks listening", async () => {
  const slots = new Map<string, string>();
  const vault = {
    get: (key: string) => slots.get(key) ?? "",
    set: (key: string, value: string) => {
      slots.set(key, value);
    },
    remove: (key: string) => {
      slots.delete(key);
    },
  };

  let audioState = "idle";
  let permissionRequests = 0;
  let stops = 0;
  let resolveWake: ((ready: boolean) => void) | undefined;
  const startArgs: boolean[] = [];
  const cuePcmCalls: Array<{ bytes: number; rate: number }> = [];
  const enqueueCalls: Array<{ bytes: number; rate: number }> = [];

  const audio: VoiceAudioPort = {
    requestPermission: () => {
      permissionRequests++;
      return "granted";
    },
    start: (capture: boolean) => {
      startArgs.push(capture);
      audioState = "running";
    },
    beginWake: () => 1,
    startWake: () => new Promise<boolean>((resolve) => {
      resolveWake = (ready) => {
        if (ready) audioState = "running";
        resolve(ready);
      };
    }),
    stop: () => {
      stops++;
      audioState = "idle";
    },
    setCaptureMode: () => {
      audioState = "running";
    },
    playReadyCue: () => {},
    playCuePcm: (pcm: Uint8Array, rate: number) => {
      cuePcmCalls.push({ bytes: pcm.byteLength, rate });
    },
    enqueue: (pcm: Uint8Array, rate: number) => {
      enqueueCalls.push({ bytes: pcm.byteLength, rate });
    },
    clearPlayback: () => {},
    setMuted: () => {},
    drainCapture: () => [],
    status: () => ({
      state: audioState,
      permission: "granted",
      error: "",
      queuedPlaybackMs: 0,
      captureMode: audioState === "running" ? "kws" : "idle",
      wakeWord: "",
      kwsReady: true,
    }),
  };

  const incoming: Array<string | Uint8Array | null> = [];
  let waitRead: ((value: string | Uint8Array | null) => void) | undefined;
  const pushSocketEvent = (payload: Record<string, unknown>) => {
    const raw = JSON.stringify(payload);
    if (waitRead) {
      const resolve = waitRead;
      waitRead = undefined;
      resolve(raw);
    } else {
      incoming.push(raw);
    }
  };
  const socket: VoiceSocket = {
    read: () => {
      if (incoming.length > 0) return Promise.resolve(incoming.shift() ?? null);
      return new Promise((resolve) => {
        waitRead = resolve;
      });
    },
    write: async () => {},
    close: async () => {
      const resolve = waitRead;
      waitRead = undefined;
      resolve?.(null);
    },
  };

  const voice = new VoiceRuntime({
    vault,
    audio,
    connect: async () => socket,
    onState: () => {},
  });
  voice.setWakeEnabled(false);

  try {
    const sampleCue = synthesizeNixCuePcm("curious_chirp");

    // 1. Idle: opens output-only stream without mic permission and releases via stopIdleCue
    voice.playLocalCue(sampleCue, NIX_CUE_SAMPLE_RATE, nixCueDurationMs("curious_chirp"));
    assert.equal(permissionRequests, 0);
    assert.deepEqual(startArgs, [false]);
    assert.equal(cuePcmCalls.length, 1);
    assert.equal(enqueueCalls.length, 0);
    assert.equal(audioState, "running");
    voice.stopIdleCue();
    assert.equal(audioState, "idle");
    assert.equal(stops, 1);

    // 2. While enterStandby() is awaiting startWake (standbyPreparing), cues must be ignored so KWS is not aborted
    voice.configure("TEST_LOCAL_CUE_KEY");
    voice.setWakeEnabled(true);
    const standbyPromise = voice.enterStandby();
    voice.playLocalCue(sampleCue, NIX_CUE_SAMPLE_RATE, 260);
    voice.playDockCue(true);
    assert.equal(startArgs.length, 1, "playLocalCue must not call start(false) while standbyPreparing");
    assert.equal(cuePcmCalls.length, 1, "playLocalCue must be skipped while standbyPreparing");
    resolveWake?.(true);
    await standbyPromise;
    assert.equal(voice.snapshot().phase, "standby");

    // 3. In standby: shares running KWS stream via playCuePcm without stopping KWS
    const stopsBeforeStandbyCue = stops;
    voice.playLocalCue(sampleCue, NIX_CUE_SAMPLE_RATE, 260);
    assert.equal(cuePcmCalls.length, 2);
    assert.equal(stops, stopsBeforeStandbyCue);
    assert.equal(voice.snapshot().phase, "standby");

    // 4. In listening: blocks local cue injection into active conversation microphone
    await voice.start();
    pushSocketEvent({ type: "session.created" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(voice.snapshot().phase, "listening");
    voice.playLocalCue(sampleCue, NIX_CUE_SAMPLE_RATE, 260);
    assert.equal(cuePcmCalls.length, 2, "playLocalCue must be ignored during listening");
    assert.equal(enqueueCalls.length, 0);
  } finally {
    voice.close();
  }
});
