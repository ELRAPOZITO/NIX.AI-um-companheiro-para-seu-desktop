(() => {
  "use strict";
  const root = document.getElementById("nix-welcome");
  const q = s => root.querySelector(s);
  const all = s => [...root.querySelectorAll(s)];
  const phone = q(".na-phone");
  const screen = q(".na-screen");
  const face = q(".na-face");
  const faceSlot = q("#na-face-slot");
  const faceBreath = q("#na-face-breath");
  const faceGaze = q("#na-face-gaze");
  const page = q(".na-page");
  const thread = q(".na-thread");
  const drawer = q("#duo-drawer");
  const scrim = q("#duo-scrim");
  const bridge = window.NixMobile;
  const native = !!bridge;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const key = "nix.duo.v1";

  const titles = {
    calendar: "Agenda",
    support: "Sistema e suporte",
    voice: "Voz e microfone",
    links: "Conexões e serviços",
    gemini: "Gemini",
    chat: "Conversa",
    agenda: "Meu dia",
    wellness: "Movimento",
    settings: "Configurações",
    engine: "Inteligência",
    faces: "Expressões",
    house: "Minha casa",
    more: "Assistente e recursos",
    help: "Ajuda",
  };
  const poseMeta = {
    neutra: { label: "Neutra", desc: "Calma e atenta", status: "" },
    feliz: { label: "Feliz", desc: "Sorrindo com leveza", status: "Que bom te ver!" },
    piscada: { label: "Piscadinha", desc: "Cúmplice e animada", status: "Pode deixar comigo." },
    timida: { label: "Tímida", desc: "Carinhosa e corada", status: "Ah, que carinho!" },
    risada: { label: "Risada", desc: "Alegria contagiante", status: "Essa foi boa!" },
    curiosa: { label: "Curiosa", desc: "Querendo saber mais", status: "Me conta mais?" },
  };
  const names = { ai: "NIX", amber: "Amber" };
  const moods = { ai: "calmo", amber: "brincalhao" };
  const replyPose = { calmo: "feliz", brincalhao: "piscada", quieto: "neutra",
    rabugento: "curiosa", melancolico: "timida", ansioso: "curiosa" };
  const profiles = {
    ai: { tint: "#a78bfa", glow: 66, size: 100, blue: false },
    amber: { tint: "#f384ac", glow: 66, size: 100 },
  };

  let confirmed = null;
  let agent = "amber";
  let choosing = true;
  let orientation = "vertical";
  let theme = "rose";
  let headerMode = "gradient";
  let autoExpressions = true;
  let nightMode = false;
  let pureBlackOled = false;
  let bgStyle = "circles";
  let engine = "Local";
  let panel = "home";
  let drawerOpen = false;
  let pose = "neutra";
  let voicePoseBackup = null;
  let voiceFxTimer = null;
  let houseTab = "res";

  const voiceExprToDuoPose = {
    original: "neutra",
    neutral: "neutra",
    happy: "feliz",
    wink: "piscada",
    shy: "timida",
    laughing: "risada",
    thinking: "pensando",
    surprised: "surpresa",
    sleepy: "sonolenta",
    talking: "neutra",
  };

  const conversations = { ai: [], amber: [] };
  const drafts = { ai: "", amber: "" };
  const chatScrollPos = { ai: null, amber: null };
  const trail = [];

  let noticeTimer = null;
  let autoExprTimer = null;
  let busy = null;
  let seq = Date.now();
  let installed = "";
  let modelName = "";
  let modelResident = false;
  let modelSwitching = false;
  let modelHasFile = false;
  let contextUsed = null;
  let contextLimit = null;
  let otherProvidersConfigured = false;
  let hardware = "";
  let backend = "";
  let nvidiaKeyConfigured = false;
  let showKeyBox = false;
  let tracking = false;
  let editing = false;
  let recording = false;
  let processing = false;
  let clock = false;
  let appInfo = { versionName: "", versionCode: 0 };

  let accountState = {
    signedIn: false,
    name: "",
    email: "",
    hasPhoto: false,
    expired: false,
    calendarPermission: "undetermined",
    calendarLinked: false,
  };
  let homeState = {
    mode: "disabled",
    configured: false,
    healthy: false,
    totalAppliances: 0,
    activeAppliances: 0,
    refreshing: false,
    googleHomeSupported: false,
    googleHomePhase: "idle",
    googleHomeCount: 0,
    rooms: [],
    appliances: [],
  };
  const pendingDevices = new Set();
  let reminders = [];
  let weatherState = { available: false, tempC: null, city: "" };

  const dayKey = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
  };
  const fresh = () => ({ day: dayKey(), steps: 0, goal: 5000, minutes: 0, water: 0, tasks: [] });
  let day = fresh();
  let events = [];
  let calendar = [];
  const today = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");
  };
  const nowTime = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const fields = ["steps", "goal", "minutes", "water"];

  /* =========================================================
     MOTOR FACIAL CONTÍNUO ÚNICO (RESPIRAÇÃO + PISCADA + OLHAR)
     ========================================================= */
  const faceEngine = {
    rafId: 0,
    lastTs: 0,
    breathPhase: 0,
    breathTotal: 0,
    blinkTimer: 2600 + Math.random() * 1800,
    blinkElapsed: -1,
    doubleBlinkPending: false,
    blinkValL: 1,
    blinkValR: 1,
    blinkCount: 0,
    sensorX: 0,
    sensorY: 0,
    idleTargetX: 0,
    idleTargetY: 0,
    idleTimer: 5200,
    curX: 0,
    curY: 0,
    bounceStart: -1000,
    bounceY: 0,
    paused: false,
  };

  function setFaceVars() {
    faceBreath.style.setProperty("--breath-y", (Math.sin(faceEngine.breathPhase) * 4.2 + faceEngine.bounceY).toFixed(2) + "px");
    faceBreath.style.setProperty("--breath-s", (1 + Math.sin(faceEngine.breathPhase) * 0.015).toFixed(4));
    faceGaze.style.setProperty("--gaze-x", faceEngine.curX.toFixed(2) + "px");
    faceGaze.style.setProperty("--gaze-y", faceEngine.curY.toFixed(2) + "px");
    face.style.setProperty("--blink-l", faceEngine.blinkValL.toFixed(3));
    face.style.setProperty("--blink-r", faceEngine.blinkValR.toFixed(3));
  }

  function stepFace(ts) {
    if (faceEngine.paused || document.hidden || reduced.matches) {
      faceEngine.rafId = 0;
      faceEngine.lastTs = 0;
      return;
    }
    const dt = faceEngine.lastTs ? Math.min(64, ts - faceEngine.lastTs) : 16;
    faceEngine.lastTs = ts;

    // 1. Respiração orgânica contínua (~4.2s por ciclo; nunca congela ao desligar reações automáticas)
    const dPhase = (dt / 4200) * Math.PI * 2;
    faceEngine.breathTotal += dPhase;
    faceEngine.breathPhase = (faceEngine.breathPhase + dPhase) % (Math.PI * 2);

    // O mesmo arco da versão 61, somado à respiração sem reiniciar o olhar.
    const tapPhase = Math.min(1, Math.max(0, (performance.now() - faceEngine.bounceStart) / 440));
    faceEngine.bounceY = -6 * Math.sin(Math.PI * tapPhase);

    // 3. Piscada natural única (nunca conflita com poses de olho fechado)
    const canBlinkL = pose !== "risada";
    const canBlinkR = pose !== "risada" && pose !== "piscada";
    if (faceEngine.blinkElapsed >= 0) {
      faceEngine.blinkElapsed += dt;
      const closeMs = 75;
      const holdMs = 28;
      const openMs = 115;
      const total = closeMs + holdMs + openMs;
      let openness = 1;
      if (faceEngine.blinkElapsed < closeMs) {
        const t = faceEngine.blinkElapsed / closeMs;
        openness = 1 - t * t * 0.92;
      } else if (faceEngine.blinkElapsed < closeMs + holdMs) {
        openness = 0.08;
      } else if (faceEngine.blinkElapsed < total) {
        const t = (faceEngine.blinkElapsed - closeMs - holdMs) / openMs;
        const ease = 1 - Math.pow(1 - t, 2);
        openness = 0.08 + ease * 0.92;
      } else {
        openness = 1;
        faceEngine.blinkElapsed = -1;
        faceEngine.blinkCount += 1;
        if (faceEngine.doubleBlinkPending) {
          faceEngine.doubleBlinkPending = false;
          faceEngine.blinkTimer = 170;
        } else {
          faceEngine.blinkTimer = 2900 + Math.random() * 2700;
        }
      }
      faceEngine.blinkValL = canBlinkL ? openness : 1;
      faceEngine.blinkValR = canBlinkR ? openness : 1;
    } else {
      faceEngine.blinkValL = 1;
      faceEngine.blinkValR = 1;
      faceEngine.blinkTimer -= dt;
      if (faceEngine.blinkTimer <= 0) {
        faceEngine.blinkElapsed = 0;
        faceEngine.doubleBlinkPending = Math.random() < 0.16;
      }
    }

    // 4. Micro-olhar natural + giroscópio + pensamento
    faceEngine.idleTimer -= dt;
    if (faceEngine.idleTimer <= 0) {
      if (busy) {
        faceEngine.idleTargetX = 5.5;
        faceEngine.idleTargetY = -4.5;
        faceEngine.idleTimer = 1400;
      } else if (Math.abs(faceEngine.idleTargetX) > 0.5 || Math.abs(faceEngine.idleTargetY) > 0.5) {
        faceEngine.idleTargetX = 0;
        faceEngine.idleTargetY = 0;
        faceEngine.idleTimer = 4600 + Math.random() * 4400;
      } else {
        faceEngine.idleTargetX = (Math.random() - 0.5) * 9;
        faceEngine.idleTargetY = (Math.random() - 0.5) * 5;
        faceEngine.idleTimer = 1800 + Math.random() * 1400;
      }
    }
    const targetX = Math.max(-12, Math.min(12, faceEngine.sensorX + faceEngine.idleTargetX));
    const targetY = Math.max(-8, Math.min(8, faceEngine.sensorY + faceEngine.idleTargetY));
    const blend = Math.min(1, dt * 0.008);
    faceEngine.curX += (targetX - faceEngine.curX) * blend;
    faceEngine.curY += (targetY - faceEngine.curY) * blend;

    setFaceVars();
    drawAnimBg(ts, dt);
    faceEngine.rafId = requestAnimationFrame(stepFace);
  }

  /* =========================================================
     FUNDO ANIMADO SUTIL GPU/CANVAS (Círculos / Anéis / Partículas)
     ========================================================= */
  const bgCanvas = q("#na-anim-bg");
  const bgCtx = bgCanvas ? bgCanvas.getContext("2d") : null;
  const bgState = {
    lastDrawTs: 0,
    phase: 0,
    curRgb: [[247, 195, 214], [243, 132, 172], [229, 168, 216]],
  };
  const hexToRgb = hex => {
    const c = /^#[0-9a-f]{6}$/i.test(hex || "") ? hex.slice(1) : "f7c3d6";
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  };
  function activeBgColors() {
    if (agent === "ai") {
      return profiles.ai.blue
        ? ["#9fd7ff", "#549ffc", "#7cb8ff"]
        : ["#cabaff", "#9e86ff", "#88b8ff"];
    }
    return theme === "gold"
      ? ["#efd39a", "#e69a34", "#f5c27b"]
      : ["#f7c3d6", "#f384ac", "#e5a8d8"];
  }
  function drawAnimBg(ts, dt) {
    if (!bgCanvas || !bgCtx) return;
    // Nas telas de configurações e subtelas, desativa o fundo animado para superfície limpa
    if (bgStyle === "none" || (panel !== "home" && panel !== "faces")) {
      if (bgCanvas.width > 0) bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
      return;
    }
    if (ts - bgState.lastDrawTs < 32) return; // ~30 fps leve para bateria
    bgState.lastDrawTs = ts;
    const rect = bgCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (bgCanvas.width !== w || bgCanvas.height !== h) {
      bgCanvas.width = w;
      bgCanvas.height = h;
    }
    bgState.phase += Math.min(64, dt || 32) / 1000;
    const targets = activeBgColors().map(hexToRgb);
    const blend = Math.min(1, ((dt || 32) / 340) * 2.2);
    for (let i = 0; i < 3; i++) {
      for (let c = 0; c < 3; c++) {
        bgState.curRgb[i][c] += (targets[i][c] - bgState.curRgb[i][c]) * blend;
      }
    }
    const rgba = (idx, a) => {
      const rgb = bgState.curRgb[idx % 3];
      const scale = pureBlackOled ? 0.62 : 1.0;
      return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${(a * scale).toFixed(3)})`;
    };
    const t = bgState.phase;
    bgCtx.clearRect(0, 0, w, h);

    if (bgStyle === "circles") {
      const specs = [
        [0.14, 0.15, 0.25, 0.055, 0.12, 0.09, 0.048, 0],
        [0.86, 0.22, 0.22, -0.045, 0.10, 0.12, 0.042, 1],
        [0.78, 0.78, 0.28, 0.042, 0.09, 0.11, 0.044, 2],
        [0.18, 0.76, 0.21, -0.05, 0.11, 0.08, 0.038, 1],
        [0.50, 0.48, 0.20, 0.035, 0.08, 0.10, 0.028, 0],
      ];
      for (const [ax, ay, rRatio, spd, axX, axY, alpha, ci] of specs) {
        const cx = w * (ax + Math.sin(t * spd * 3.1 + ci * 1.4) * axX);
        const cy = h * (ay + Math.cos(t * spd * 2.5 + ci * 1.9) * axY);
        const r = Math.min(w, h) * rRatio;
        bgCtx.beginPath();
        bgCtx.arc(cx, cy, r, 0, Math.PI * 2);
        bgCtx.fillStyle = rgba(ci, alpha);
        bgCtx.fill();
      }
    } else if (bgStyle === "rings") {
      const rings = [
        [0.14, 0.16, 0.24, 0.14, 0.10, 0],
        [0.88, 0.26, 0.21, -0.11, 0.085, 1],
        [0.80, 0.80, 0.27, 0.12, 0.095, 2],
        [0.18, 0.78, 0.22, -0.13, 0.08, 0],
      ];
      for (const [ax, ay, rRatio, spd, alpha, ci] of rings) {
        const cx = w * (ax + Math.sin(t * 0.24 + ci) * 0.05);
        const cy = h * (ay + Math.cos(t * 0.20 + ci) * 0.05);
        const r = Math.min(w, h) * rRatio;
        bgCtx.beginPath();
        bgCtx.arc(cx, cy, r, 0, Math.PI * 2);
        bgCtx.strokeStyle = rgba(ci, alpha);
        bgCtx.lineWidth = 1.6;
        bgCtx.stroke();
        bgCtx.beginPath();
        bgCtx.arc(cx, cy, r * 0.62, t * spd, t * spd + Math.PI * 1.15);
        bgCtx.strokeStyle = rgba(ci + 1, alpha * 0.72);
        bgCtx.lineWidth = 1.2;
        bgCtx.stroke();
      }
    } else if (bgStyle === "particles") {
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const s = i * 1.6180339;
        const bx = ((s * 73) % 100) / 100;
        const by = ((s * 41) % 100) / 100;
        const x = w * (0.06 + ((bx + t * (0.011 + (i % 3) * 0.004) + Math.sin(t * 0.4 + s) * 0.025) % 0.88));
        const y = h * (0.06 + ((by + Math.cos(t * 0.34 + s) * 0.04 + 1) % 0.88));
        pts.push({ x, y, r: 2.2 + (i % 3) * 1.2, ci: i % 3 });
      }
      const maxD = Math.min(w, h) * 0.28;
      bgCtx.lineWidth = 1;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
          if (d < maxD) {
            bgCtx.beginPath();
            bgCtx.moveTo(pts[i].x, pts[i].y);
            bgCtx.lineTo(pts[j].x, pts[j].y);
            bgCtx.strokeStyle = rgba(pts[i].ci, (1 - d / maxD) * 0.09);
            bgCtx.stroke();
          }
        }
      }
      for (const p of pts) {
        bgCtx.beginPath();
        bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        bgCtx.fillStyle = rgba(p.ci, 0.22);
        bgCtx.fill();
      }
    }
  }

  function startFaceLoop() {
    if (reduced.matches || document.hidden) {
      faceEngine.blinkValL = 1;
      faceEngine.blinkValR = 1;
      faceEngine.bounceY = 0;
      setFaceVars();
      return;
    }
    faceEngine.paused = false;
    if (!faceEngine.rafId) faceEngine.rafId = requestAnimationFrame(stepFace);
  }

  function pauseFaceLoop() {
    faceEngine.paused = true;
    if (faceEngine.rafId) {
      cancelAnimationFrame(faceEngine.rafId);
      faceEngine.rafId = 0;
    }
    faceEngine.lastTs = 0;
  }

  function bounce() {
    if (reduced.matches) return;
    faceEngine.bounceStart = performance.now();
    startFaceLoop();
  }

  // Exposto para testes de continuidade e regressão de fase do motor facial
  window.__duoFaceState = () => ({
    svgNode: q(".na-face svg"),
    breathPhase: faceEngine.breathPhase,
    breathTotal: faceEngine.breathTotal,
    blinkElapsed: faceEngine.blinkElapsed,
    blinkValL: faceEngine.blinkValL,
    blinkValR: faceEngine.blinkValR,
    blinkCount: faceEngine.blinkCount,
    running: faceEngine.rafId !== 0,
    pose,
    agent,
    drawerOpen,
    panel,
  });

  function positionFaceSlot() {
    let mode = "home";
    let anchor = null;
    if (choosing) {
      mode = "welcome";
    } else if (drawerOpen) {
      mode = "drawer";
    } else if (panel === "faces") {
      mode = "stage";
      anchor = q("#faces-stage-anchor");
    } else if (panel !== "home") {
      mode = "bg";
    }
    phone.dataset.faceMode = mode;

    if (mode === "stage" && anchor) {
      const sr = screen.getBoundingClientRect();
      const ar = anchor.getBoundingClientRect();
      if (sr.width > 0 && ar.width > 0 && ar.height > 0) {
        const dx = (ar.left + ar.width / 2) - (sr.left + sr.width / 2);
        const dy = (ar.top + ar.height / 2) - (sr.top + sr.height / 2);
        const baseW = face.offsetWidth || 210;
        const baseH = face.offsetHeight || (baseW * 178 / 280);
        const fitW = (ar.width * 0.88) / baseW;
        const fitH = (ar.height * 0.88) / baseH;
        const fit = Math.max(0.36, Math.min(1.05, fitW, fitH));
        faceSlot.style.setProperty("--slot-x", dx.toFixed(1) + "px");
        faceSlot.style.setProperty("--slot-y", dy.toFixed(1) + "px");
        faceSlot.style.setProperty("--slot-fit", fit.toFixed(3));
        return;
      }
    }
    faceSlot.style.setProperty("--slot-x", "0px");
    faceSlot.style.setProperty("--slot-y", "-12px");
    faceSlot.style.setProperty("--slot-fit", "1");
  }

  /* =========================================================
     UTILITÁRIOS DE INSETS, RELÓGIO, PONTE E PERSISTÊNCIA
     ========================================================= */
  window.duoInsets = (l, t, r, b) => {
    [l, t, r, b].forEach((n, i) =>
      root.style.setProperty("--safe-" + ["l", "t", "r", "b"][i], Math.max(0, Number(n) || 0) + "px")
    );
    requestAnimationFrame(positionFaceSlot);
  };

  function clockTick() {
    const el = q("#duo-clock");
    el.hidden = !clock || choosing || drawerOpen || panel !== "home";
    if (clock) el.textContent = nowTime();
  }

  function currentThemeMeta() {
    const ai = agent === "ai";
    const p = profiles[agent];
    return {
      agent,
      tint: p.tint,
      glow: p.glow,
      headerMode,
      alt: ai ? !!profiles.ai.blue : theme === "gold",
      oled: pureBlackOled,
      bgStyle,
    };
  }

  function send(action, extra = {}) {
    if (native) bridge.post(JSON.stringify({ action, ...extra }));
    else notify("Esta opção usa os serviços do aplicativo Android.");
  }

  function details(targetPage, group = "", extra = {}) {
    if ((recording || processing) && panel === "voice") {
      notify("Termine a gravação antes de abrir os ajustes.");
      return;
    }
    closeDrawer();
    send("detail", { page: targetPage, group, ...currentThemeMeta(), ...extra });
  }

  function notify(text) {
    const box = q("#notice");
    box.textContent = text;
    box.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { box.hidden = true; }, 4200);
  }

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({
        confirmed,
        profiles,
        theme,
        headerMode,
        autoExpressions,
        nightMode,
        pureBlackOled,
        bgStyle,
        engine,
        orientation,
        day,
        drafts,
      }));
    } catch {
      notify("Não foi possível salvar neste dispositivo.");
    }
  }

  function restore() {
    try {
      const data = JSON.parse(localStorage.getItem(key) || "{}");
      if (Object.hasOwn(names, data.confirmed) && location.hash !== "#boas-vindas") {
        agent = confirmed = data.confirmed;
        choosing = false;
      }
      for (const id of Object.keys(names)) {
        const old = data.profiles?.[id];
        const p = profiles[id];
        if (!old) continue;
        if (id === "ai" && typeof old.blue === "boolean") p.blue = old.blue;
        if (/^#[a-f0-9]{6}$/i.test(old.tint)) p.tint = old.tint.toLowerCase();
        if (Number.isFinite(old.glow)) p.glow = Math.min(100, Math.max(0, Math.round(old.glow)));
        if (Number.isFinite(old.size)) p.size = Math.min(100, Math.max(50, Math.round(old.size)));
      }
      if (data.theme === "gold" || data.theme === "rose") theme = data.theme;
      if (data.headerMode === "transparent" || data.headerMode === "gradient") headerMode = data.headerMode;
      if (typeof data.autoExpressions === "boolean") autoExpressions = data.autoExpressions;
      if (typeof data.nightMode === "boolean") nightMode = data.nightMode;
      if (typeof data.pureBlackOled === "boolean") pureBlackOled = data.pureBlackOled;
      if (["circles", "rings", "particles", "none"].includes(data.bgStyle)) bgStyle = data.bgStyle;
      if (data.engine === "Ultra") engine = "Ultra";
      if (data.orientation === "horizontal") orientation = "horizontal";
      if (data.day?.goal > 0) day.goal = data.day.goal;
      if (data.day?.day === day.day && Array.isArray(data.day.tasks) && fields.every(k => Number.isFinite(data.day[k]))) {
        day = data.day;
      }
      if (data.drafts) {
        if (typeof data.drafts.ai === "string") drafts.ai = data.drafts.ai.slice(0, 2000);
        if (typeof data.drafts.amber === "string") drafts.amber = data.drafts.amber.slice(0, 2000);
      }
    } catch {
      notify("Iniciei com as preferências padrão.");
    }
  }

  function reactToSuccess(who) {
    if (!autoExpressions || who !== agent || (pose !== "neutra" && !autoExprTimer)) return;
    clearTimeout(autoExprTimer);
    const reaction = replyPose[moods[who]];
    pose = reaction;
    autoExprTimer = setTimeout(() => {
      autoExprTimer = null;
      if (pose === reaction && agent === who) { pose = "neutra"; paint(); }
    }, 2600);
  }

  function syncAppearanceToHost() {
    if (native) send("appearance", currentThemeMeta());
  }

  /* =========================================================
     GAVETA LATERAL (menu unificado)
     ========================================================= */
  const updateButton = q("#drawer-update");
  const releaseDialog = q("#release-dialog");
  const seenKey = "nix.duo.update.seen";
  let seenBuild = 0;
  try { seenBuild = Number(localStorage.getItem(seenKey)) || 0; } catch {}
  let nextBuild = 0;
  let nextVersion = "";
  function offerUpdate() {
    if (!nextBuild || seenBuild >= nextBuild || choosing || panel !== "home" ||
        recording || processing || busy || phone.dataset.paused === "true" ||
        releaseDialog.open || !releaseDialog.showModal || document.hidden) return;
    q("#release-version").textContent = "v" + nextVersion;
    releaseDialog.showModal();
    seenBuild = nextBuild;
    try { localStorage.setItem(seenKey, String(seenBuild)); } catch {}
  }
  function updateStatus(packet) {
    nextBuild = packet.version && Number.isSafeInteger(packet.build) && packet.build > appInfo.versionCode ? packet.build : 0;
    nextVersion = nextBuild ? packet.version : "";
    updateButton.toggleAttribute("data-new", !!nextBuild);
    updateButton.toggleAttribute("data-checking", !!packet.checking);
    updateButton.setAttribute("aria-label", nextBuild ? "Atualização disponível, versão " + nextVersion : "Verificar atualizações");
    if (!nextBuild && releaseDialog.open) releaseDialog.close();
    offerUpdate();
  }
  document.addEventListener("visibilitychange", offerUpdate);

  function openDrawer() {
    if (choosing) return;
    if (panel !== "home") show("home");
    if (!drawerOpen) {
      drawerOpen = true;
      q(".na-drawer-scroll").scrollTop = 0;
    }
    phone.dataset.drawer = "open";
    drawer.setAttribute("aria-hidden", "false");
    scrim.setAttribute("aria-hidden", "false");
    renderDrawerMeta();
    clockTick();
    positionFaceSlot();
    q('#duo-drawer [data-go="home"]')?.focus({ preventScroll: true });
    offerUpdate();
  }

  function closeDrawer() {
    if (!drawerOpen) return;
    drawerOpen = false;
    phone.dataset.drawer = "closed";
    drawer.setAttribute("aria-hidden", "true");
    scrim.setAttribute("aria-hidden", "true");
    clockTick();
    positionFaceSlot();
  }

  function greetingByHour() {
    const h = new Date().getHours();
    const base = (h < 5 || h >= 18) ? "Boa noite" : h < 12 ? "Bom dia" : "Boa tarde";
    const first = (accountState.name || "").trim().split(/\s+/)[0];
    return first ? `${base}, ${first}` : base;
  }

  function renderDrawerMeta() {
    const ai = agent === "ai";
    q("#drawer-greet").textContent = greetingByHour();
    q("#drawer-status").textContent = ai
      ? "NIX ativo · Amber em espera"
      : "Amber ativa · NIX em espera";

    const hist = conversations[agent];
    const lastTurn = hist[hist.length - 1];
    q("#drawer-chat-sub").textContent = lastTurn
      ? lastTurn.text.slice(0, 44) + (lastTurn.text.length > 44 ? "…" : "")
      : (ai ? "Conversar ou pesquisar" : "Organizar seu dia");

    const tasksAll = allTasks();
    const pendingTasks = tasksAll.filter(x => !x.done).length;
    q("#drawer-agenda-sub").textContent = tasksAll.length
      ? `${pendingTasks} pendente${pendingTasks === 1 ? "" : "s"} hoje`
      : (events.length ? `${events.length} compromisso${events.length === 1 ? "" : "s"}` : "Meu dia");

    q("#drawer-house-sub").textContent = homeState.configured && homeState.totalAppliances > 0
      ? `${homeState.activeAppliances} de ${homeState.totalAppliances} ligados`
      : "Conectar serviços";

    q("#drawer-face-sub").textContent = "Atual: " + (poseMeta[pose]?.label || "Neutra");
    const model = modelName?.replace(/\.gguf$/i, "") || "GGUF local";
    q("#drawer-engine-sub").textContent = engine === "Ultra"
      ? (nvidiaKeyConfigured ? "Nemotron 3 Ultra · NVIDIA" : "Falta chave NVIDIA")
      : (backend ? model + " · " + backend : model);

    // Só exibe barra de uso se houver medição real disponível (contextUsed / contextLimit)
    const meter = q("#drawer-meter");
    if (engine === "Local" && contextUsed != null && contextLimit > 0) {
      const pct = Math.max(2, Math.min(100, Math.round((contextUsed / contextLimit) * 100)));
      meter.hidden = false;
      q("#drawer-meter-bar").style.width = pct + "%";
    } else {
      meter.hidden = true;
    }

    q("#night-chip").setAttribute("aria-pressed", String(nightMode));
    const verLabel = appInfo.versionName ? `v${appInfo.versionName}` : "NIX & Amber";
    q("#drawer-version").textContent = appInfo.versionName ? "NIX & Amber · " + verLabel : verLabel;
    q("#settings-version").textContent = appInfo.versionName
      ? `NIX & Amber · v${appInfo.versionName} (${appInfo.versionCode})`
      : "NIX & Amber";
    q("#help-ver-pill").textContent = verLabel;
  }

  /* =========================================================
     AGENDA, ROTINA, CALENDÁRIO E LEMBRETES
     ========================================================= */
  function checkDate() {
    if (day.day === dayKey()) return;
    if (q("#event-day").value && !editing && !q("#event-title").value) q("#event-day").value = today();
    day = { ...fresh(), goal: day.goal };
    events = [];
    save();
    sendCalendar();
    if (panel === "agenda" || panel === "wellness") renderDay();
  }
  function sendCalendar() {
    if (native) send("events");
  }
  function allTasks() {
    return [...day.tasks, ...events.map(item => ({ ...item, done: !!day.calendar?.[item.id] }))];
  }
  function summary() {
    const rows = allTasks();
    const next = rows.find(x => !x.done);
    const plan = !rows.length
      ? "Que tal anotar a primeira tarefa?"
      : next
        ? `${rows.filter(x => x.done).length} de ${rows.length} concluídas. Próxima tarefa: ${next.text}`
        : "Tudo feito por hoje!";
    const remNote = reminders.length ? ` ${reminders.length} lembrete${reminders.length === 1 ? "" : "s"} ativo${reminders.length === 1 ? "" : "s"}.` : "";
    return `${plan} ${day.steps.toLocaleString("pt-BR")} passos, ${day.minutes} min de atividade e ${day.water} copos de água registrados.${remNote}`;
  }

  function renderDay() {
    q("#day-label").textContent = new Date().toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    q("#day-insight").textContent = summary();
    const list = q("#task-list");
    list.replaceChildren();
    allTasks().forEach(task => {
      const row = document.createElement("label");
      row.className = "na-task-row";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = task.done;
      const txt = document.createElement("span");
      txt.textContent = task.text;
      check.onchange = () => {
        if (task.id != null) {
          day.calendar ??= {};
          day.calendar[task.id] = check.checked;
        } else {
          task.done = check.checked;
        }
        save();
        renderDay();
        if (check.checked) {
          reactToSuccess(agent);
          paint();
        }
      };
      row.append(check, txt);
      if (task.id == null) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "na-task-del";
        del.textContent = "×";
        del.setAttribute("aria-label", "Remover " + task.text);
        del.onclick = e => {
          e.preventDefault();
          day.tasks = day.tasks.filter(t => t !== task);
          save();
          renderDay();
        };
        row.append(del);
      }
      list.append(row);
    });
    const pct = Math.round((day.steps / Math.max(1, day.goal)) * 100);
    q("#move-label").textContent = `${pct}% da meta de passos`;
    q("#move-detail").textContent = "Registros de hoje neste aparelho. O contador soma passos com o app ativo.";
    q("#agenda-move-pill").textContent = `${day.steps.toLocaleString("pt-BR")} passos · ${day.water} copos`;
    q("#agenda-cal-pill").textContent = `${events.length} hoje · ${reminders.length} lembretes`;
    fields.forEach(k => { q("#" + k).value = day[k]; });
    q("#step-state").textContent = tracking ? "Pausar" : "Ativar";
  }

  function setEditing(value) {
    editing = value;
    all("#event-form input, #event-form button, #event-list button").forEach(el => { el.disabled = value; });
  }

  function renderEvents() {
    const date = q("#event-day");
    if (!date.value) date.value = today();
    const list = q("#event-list");
    list.replaceChildren();
    const matching = calendar.filter(x => x.day === date.value);
    const heading = document.createElement("strong");
    heading.textContent = matching.length ? "Compromissos deste dia" : "Nenhum compromisso nesta data";
    list.append(heading);
    for (const item of matching) {
      const row = document.createElement("div");
      row.className = "duo-event";
      const title = document.createElement("span");
      title.textContent = item.text + (item.linked ? " · Google" : "");
      const del = document.createElement("button");
      del.type = "button";
      del.textContent = "Remover";
      del.disabled = editing;
      del.onclick = () => {
        if (editing || !native) return;
        if (confirm(item.linked ? "Remover este compromisso do celular e do Google Agenda?" : "Remover este compromisso do celular?")) {
          setEditing(true);
          send("removeEvent", { id: item.id });
        }
      };
      row.append(title, del);
      list.append(row);
    }
    const dates = [...new Set(calendar.map(x => x.day).filter(x => x && x !== date.value))].sort();
    if (dates.length) {
      const other = document.createElement("details");
      const sum = document.createElement("summary");
      sum.textContent = "Outras datas com compromissos";
      sum.style.color = "var(--acc)";
      sum.style.cursor = "pointer";
      other.append(sum);
      const wrap = document.createElement("div");
      wrap.style.display = "flex";
      wrap.style.flexWrap = "wrap";
      wrap.style.gap = "6px";
      wrap.style.marginTop = "8px";
      for (const d of dates) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "na-pill-tag accent";
        btn.style.minHeight = "36px";
        btn.textContent = d.split("-").reverse().join("/");
        btn.onclick = () => {
          if (!editing) {
            date.value = d;
            renderEvents();
          }
        };
        wrap.append(btn);
      }
      other.append(wrap);
      list.append(other);
    }

    // Lembretes reais
    const rList = q("#reminder-list");
    rList.replaceChildren();
    if (!reminders.length) {
      const empty = document.createElement("div");
      empty.className = "na-hero-sub";
      empty.textContent = "Nenhum lembrete pendente.";
      rList.append(empty);
    } else {
      for (const rem of reminders) {
        const row = document.createElement("div");
        row.className = "duo-event";
        const span = document.createElement("span");
        const due = rem.dueAt ? new Date(rem.dueAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";
        span.textContent = due ? `${rem.title} · ${due}` : rem.title;
        const del = document.createElement("button");
        del.type = "button";
        del.textContent = "Cancelar";
        del.onclick = () => send("removeReminder", { id: rem.id });
        row.append(span, del);
        rList.append(row);
      }
    }
  }

  /* =========================================================
     CONVERSA (conversa_amber.html + NIX isolado)
     ========================================================= */
  function say(who, cls, text, extra = {}) {
    const history = conversations[who];
    const turn = { cls, text, time: nowTime(), ...extra };
    history.push(turn);
    if (history.length > 60) history.shift();
    if (who === agent && panel === "chat") renderChat(true);
    if (drawerOpen) renderDrawerMeta();
    return turn;
  }

  function renderChatSuggestions() {
    const box = q("#chat-suggestions");
    box.replaceChildren();
    const list = agent === "amber"
      ? [
          { icon: "i-sun", label: "Resumo do dia", doAction: "today" },
          { icon: "i-list", label: "Planejar meu dia", prompt: "Ajude a organizar minhas prioridades de hoje." },
          { icon: "i-alarm", label: "Criar lembrete", go: "calendar" },
          { icon: "i-home", label: "Minha casa", go: "house" },
        ]
      : [
          { icon: "i-search", label: "Pesquisar na web", doAction: "search" },
          { icon: "i-sparkles", label: "Explicar um tema", prompt: "Explique um conceito de forma simples e objetiva." },
          { icon: "i-list", label: "Resumir uma ideia", prompt: "Me ajude a estruturar e resumir uma ideia em tópicos." },
          { icon: "i-cpu", label: "Trocar motor", go: "engine" },
        ];
    for (const item of list) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "na-sg";
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "ic");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "#" + item.icon);
      svg.append(use);
      btn.append(svg, document.createTextNode(item.label));
      if (item.doAction) btn.dataset.chipDo = item.doAction;
      else if (item.go) btn.dataset.go = item.go;
      else btn.dataset.suggest = item.prompt;
      box.append(btn);
    }
  }

  function renderChat(forceBottom = false) {
    const wasNearBottom = forceBottom || (thread.scrollHeight - thread.scrollTop - thread.clientHeight < 64);
    thread.replaceChildren();

    const dayPill = document.createElement("div");
    dayPill.className = "na-chat-day";
    dayPill.textContent = "Hoje";
    thread.append(dayPill);

    const history = conversations[agent];
    const turns = history.length
      ? history
      : [{
          cls: "hers",
          text: agent === "amber"
            ? "Oi! Vamos organizar o seu dia?"
            : "Oi! Sobre o que vamos conversar ou pesquisar?",
          time: nowTime(),
        }];

    for (const item of turns) {
      const bubble = document.createElement("div");
      bubble.className = "na-msg " + item.cls;
      const body = document.createElement("div");
      body.textContent = item.text;
      const meta = document.createElement("div");
      meta.className = "na-msg-time";
      const tm = document.createElement("span");
      tm.textContent = item.time || "";
      meta.append(tm);
      if (item.error && item.retryText) {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "na-retry-btn";
        retry.textContent = "Tentar novamente";
        retry.onclick = () => ask(item.retryText);
        meta.append(retry);
      }
      bubble.append(body, meta);
      thread.append(bubble);
    }

    // Na Amber: exibe card de resumo real do dia (tarefas + agenda + lembretes, zero dados inventados)
    if (agent === "amber" && history.length === 0) {
      const card = document.createElement("div");
      card.className = "na-summary-card";
      const h4 = document.createElement("h4");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "ic ic-sm");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "#i-cal");
      svg.append(use);
      h4.append(svg, document.createTextNode("Seu dia em resumo"));
      card.append(h4);

      const items = [
        ...events.slice(0, 3).map(e => ({ tag: "Hoje", text: e.text, src: e.linked ? "Google" : "Agenda" })),
        ...day.tasks.filter(t => !t.done).slice(0, 3).map(t => ({ tag: "Tarefa", text: t.text, src: "Meu dia" })),
        ...reminders.slice(0, 2).map(r => ({
          tag: r.dueAt ? new Date(r.dueAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "Aviso",
          text: r.title,
          src: "Lembrete",
        })),
      ].slice(0, 4);

      if (!items.length) {
        const row = document.createElement("div");
        row.className = "na-summary-row";
        const desc = document.createElement("div");
        desc.style.color = "var(--mut)";
        desc.textContent = "Nenhum compromisso ou tarefa registrada hoje. Toque em Agenda para começar.";
        row.append(desc);
        card.append(row);
      } else {
        for (const it of items) {
          const row = document.createElement("div");
          row.className = "na-summary-row";
          const i = document.createElement("i");
          i.textContent = it.tag;
          const t = document.createElement("div");
          t.textContent = it.text;
          t.style.minWidth = "0";
          t.style.overflow = "hidden";
          t.style.textOverflow = "ellipsis";
          const s = document.createElement("span");
          s.textContent = it.src;
          row.append(i, t, s);
          card.append(row);
        }
      }
      thread.append(card);
    }

    // Indicador de digitação (3 pontinhos 1.1s) somente enquanto houver resposta pendente
    if (busy?.agent === agent) {
      const typ = document.createElement("div");
      typ.className = "na-typing";
      typ.setAttribute("aria-label", "Respondendo");
      const dots = document.createElement("div");
      dots.className = "na-typing-dots";
      dots.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "na-cancel-btn";
      cancelBtn.textContent = "Cancelar";
      cancelBtn.onclick = cancelPendingAsk;
      typ.append(dots, cancelBtn);
      thread.append(typ);
    }

    renderChatSuggestions();
    updateChatSubmitButton();

    if (wasNearBottom) {
      thread.scrollTop = thread.scrollHeight;
    } else if (chatScrollPos[agent] != null) {
      thread.scrollTop = chatScrollPos[agent];
    }
  }

  function updateChatSubmitButton() {
    const isBusyHere = busy?.agent === agent;
    q("#chat-submit-ic").setAttribute("href", isBusyHere ? "#i-stop" : "#i-up");
    q("#chat-submit").setAttribute("aria-label", isBusyHere ? "Cancelar resposta" : "Enviar");
  }

  function cancelPendingAsk() {
    if (!busy) return;
    const current = busy;
    busy = null;
    if (native) {
      send(current.engine === "Ultra" ? "cancelUltra" : "cancelLocal", { id: current.id });
    }
    say(current.agent, "hers", "Resposta cancelada.", { error: true, retryText: current.question.text });
    paint();
  }

  function search(text) {
    if (!text) {
      notify("Digite o assunto da pesquisa no campo de mensagem.");
      q("#chat-form input").focus();
      return;
    }
    if (native) send("search", { text });
    else window.open("https://www.google.com/search?q=" + encodeURIComponent(text), "_blank", "noopener,noreferrer");
  }

  function ask(text) {
    if (busy) {
      notify("Aguarde a resposta em andamento ou toque em Cancelar.");
      return;
    }
    const who = agent;
    const history = conversations[who]
      .filter(x => x.model === engine)
      .slice(-6)
      .map(x => ({ role: x.cls === "mine" ? "user" : "assistant", content: x.text.slice(0, 1200) }));
    const question = say(who, "mine", text);
    drafts[who] = "";
    q("#chat-form input").value = "";
    save();

    if (who === "amber" && /resumo do dia|o que (eu )?tenho hoje|minha agenda|minhas tarefas|quantos passos/i.test(text)) {
      say(who, "hers", summary());
      return;
    }
    if (!native) {
      say(who, "hers", "Esta é a prévia HTML. Use o aplicativo Android para conversar com o modelo.");
      return;
    }
    if (engine === "Ultra" && !nvidiaKeyConfigured) {
      say(who, "hers", "Falta configurar sua chave da NVIDIA em Inteligência para usar o Nemotron 3 Ultra.", { error: true, retryText: text });
      return;
    }
    const id = ++seq;
    busy = { agent: who, id, engine, question };
    paint();
    renderChat(true);
    send(engine === "Ultra" ? "ultra" : "local", { id, agent: who, text, history });
    setTimeout(() => {
      if (busy?.id === id) {
        busy = null;
        say(who, "hers", "Tempo de resposta excedido. Confira o motor selecionado.", { error: true, retryText: text });
        paint();
      }
    }, 135000);
  }

  /* =========================================================
     MINHA CASA (estado real ou estado vazio útil)
     ========================================================= */
  function applianceIcon(kind) {
    if (kind === "light" || kind === "lamp") return "i-bulb";
    if (kind === "tv" || kind === "media") return "i-tv";
    if (kind === "fan" || kind === "ac" || kind === "air") return "i-fan";
    if (kind === "lock") return "i-lock";
    if (kind === "outlet" || kind === "plug" || kind === "switch") return "i-plug";
    return "i-home";
  }

  function renderHouse() {
    all("[data-house-tab]").forEach(t => t.setAttribute("aria-selected", String(t.dataset.houseTab === houseTab)));
    q("#house-view-res").hidden = houseTab !== "res";
    q("#house-view-con").hidden = houseTab !== "con";

    const hasReal = homeState.configured && homeState.totalAppliances > 0;
    const onlyGoogleHome = !hasReal && homeState.googleHomeCount > 0;
    q("#house-empty").hidden = hasReal;
    q("#house-live").hidden = !hasReal;
    q("#house-disable-btn").hidden = !homeState.configured || homeState.mode === "disabled";
    const emptyTitle = q("#house-empty h3");
    const emptyDesc = q("#house-empty p");
    if (emptyTitle && emptyDesc) {
      if (onlyGoogleHome) {
        emptyTitle.textContent = `Google Home conectado (${homeState.googleHomeCount})`;
        emptyDesc.textContent = "Seus dispositivos do Google Home estão disponíveis em Serviços ou você pode ativar a demonstração offline para explorar controles locais.";
      } else {
        emptyTitle.textContent = "Nenhum serviço de casa inteligente ativo";
        emptyDesc.textContent = "Conecte o Xiaomi Home ou o Home Assistant em Serviços ou ative a demonstração offline para explorar os controles.";
      }
    }

    q("#house-tab-count").textContent = hasReal
      ? `${homeState.activeAppliances} ligados`
      : (onlyGoogleHome ? `${homeState.googleHomeCount} Google Home` : "");
    q("#house-con-dev-pill").textContent = hasReal
      ? `${homeState.totalAppliances} dispositivos (${homeState.mode === "simulation" ? "Demonstração" : "Ativo"})`
      : (onlyGoogleHome ? `Google Home · ${homeState.googleHomeCount} dispositivos` : "Nenhum serviço ativo");
    q("#house-con-google-pill").textContent = accountState.signedIn
      ? `Conectado · ${accountState.name || accountState.email}`
      : "Modo local · Conta e casa";

    if (!hasReal) return;

    q("#house-active-num").textContent = String(homeState.activeAppliances);
    q("#house-active-sub").textContent = homeState.activeAppliances === 1 ? "dispositivo ligado" : "dispositivos ligados";
    q("#house-mode-pill").textContent = homeState.mode === "simulation"
      ? "Demonstração offline"
      : (homeState.mode === "external_ha" ? "Home Assistant" : "Xiaomi Home");

    const wp = q("#house-weather-pill");
    if (weatherState.available && weatherState.tempC != null) {
      wp.hidden = false;
      wp.textContent = `${weatherState.tempC}°C · ${weatherState.city}`;
    } else {
      wp.hidden = true;
    }

    const grid = q("#house-dev-grid");
    grid.replaceChildren();
    for (const dev of homeState.appliances) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "na-dev-card";
      btn.setAttribute("aria-pressed", String(dev.isOn));
      const isPending = pendingDevices.has(dev.entityId);
      btn.disabled = !dev.controllable || isPending;

      const top = document.createElement("div");
      top.className = "na-dev-top";
      const tile = document.createElement("span");
      tile.className = "na-tile";
      tile.style.width = "38px";
      tile.style.height = "38px";
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "ic");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "#" + applianceIcon(dev.icon));
      svg.append(use);
      tile.append(svg);

      const tg = document.createElement("span");
      tg.className = "na-tg";
      tg.setAttribute("aria-pressed", String(dev.isOn));
      top.append(tile, tg);

      const info = document.createElement("div");
      const b = document.createElement("b");
      b.textContent = dev.name;
      const sm = document.createElement("small");
      sm.textContent = isPending ? "Confirmando…" : (dev.room || "Casa");
      info.append(b, sm);

      btn.append(top, info);
      btn.onclick = () => {
        if (!native || !dev.controllable || pendingDevices.has(dev.entityId)) return;
        pendingDevices.add(dev.entityId);
        setTimeout(() => {
          if (pendingDevices.delete(dev.entityId) && panel === "house") renderHouse();
        }, 15000);
        renderHouse();
        send("homeToggle", { entityId: dev.entityId, domain: dev.domain, turnOn: !dev.isOn });
      };
      grid.append(btn);
    }
  }

  function runHouseScene(sceneId) {
    if (!native || !homeState.configured || !homeState.appliances.length) {
      notify("Conecte um serviço de casa inteligente para executar cenas.");
      return;
    }
    const labels = { night: "Boa noite", arrive: "Cheguei", cinema: "Cinema", leave: "Saindo" };
    const controllable = homeState.appliances.filter(d => d.controllable);
    if (!controllable.length) {
      notify("Nenhum dispositivo controlável disponível para esta cena.");
      return;
    }
    const turnOn = sceneId === "arrive";
    const targets = sceneId === "cinema"
      ? controllable.filter(d => d.icon === "light" || d.icon === "lamp")
      : controllable;
    if (!targets.length) {
      notify(`Nenhum dispositivo compatível para a cena ${labels[sceneId]}.`);
      return;
    }
    if (!confirm(`Aplicar cena "${labels[sceneId]}" em ${targets.length} dispositivo(s)?`)) return;
    for (const dev of targets) {
      pendingDevices.add(dev.entityId);
      send("homeToggle", { entityId: dev.entityId, domain: dev.domain, turnOn });
    }
    renderHouse();
  }

  /* =========================================================
     INTELIGÊNCIA & VOZ
     ========================================================= */
  function renderEngine() {
    const isUltra = engine === "Ultra";
    q("#eng-hero-ic").setAttribute("href", isUltra ? "#i-cloud" : "#i-cpu");
    q("#eng-hero-name").textContent = isUltra ? "Nemotron 3 Ultra" : (modelName ? modelName.replace(/\.gguf$/i, "") : "Modelo local");
    q("#eng-hero-pill").textContent = isUltra ? "Nuvem NVIDIA" : "GGUF · Offline";
    q("#eng-st-exec").textContent = isUltra ? "Nuvem" : "Local";
    q("#eng-st-hw").textContent = isUltra
      ? "API NVIDIA"
      : (backend ? backend.replace(/^NPU\s+/i, "").slice(0, 12) : (hardware.includes("Hexagon") ? "Hexagon" : "CPU ARM64"));
    q("#eng-st-ready").textContent = isUltra
      ? (nvidiaKeyConfigured ? "Pronto" : "Sem chave")
      : (modelSwitching ? "Carregando" : (modelHasFile ? "Pronto" : "Sem GGUF"));

    const priv = q("#eng-priv");
    priv.classList.toggle("is-local", !isUltra);
    q("#eng-priv-ic").setAttribute("href", isUltra ? "#i-shield" : "#i-lock");
    q("#model-state").textContent = isUltra
      ? "A NVIDIA recebe a mensagem e até três trocas anteriores desta conversa no Ultra. A rotina não é anexada."
      : (installed || "Tudo roda no seu aparelho. Importe um arquivo .gguf para conversar sem internet.");

    q("#hardware-state").textContent = backend
      ? `Em uso · ${backend}`
      : (hardware || "Aceleração automática no Android");
    q("#hardware-state").hidden = isUltra;

    q("#eng-local-pill").textContent = modelHasFile
      ? `GGUF · ${modelName.replace(/\.gguf$/i, "")}`
      : "GGUF · Offline (sem modelo)";

    const keyBox = q("#nvidia-key-box");
    keyBox.hidden = !(isUltra || showKeyBox);
    const kp = q("#nvidia-key-pill");
    kp.textContent = nvidiaKeyConfigured ? "Configurada" : "Não configurada";
    kp.className = "na-pill-tag " + (nvidiaKeyConfigured ? "ok" : "");
  }

  function renderMic() {
    q("#mic-title").textContent = recording ? "Ouvindo…" : processing ? "Transcrevendo…" : "Mensagem de voz";
    q("#mic-record span").textContent = recording ? "Terminar" : processing ? "Aguarde" : "Falar agora";
    q("#mic-record").disabled = processing;
    q("#mic-record").setAttribute("aria-pressed", String(recording));
    q(".na-wave").hidden = !(recording || processing);
    q("#nav-mic-ic").hidden = recording;
    q("#nav-audio-ic").hidden = !recording;
    q("nav [data-go=voice]").setAttribute("aria-pressed", String(recording));
  }

  /* =========================================================
     PAINT UNIFICADO (SEM RECRIAR SVG NEM REINICIAR FASE)
     ========================================================= */
  function setSliderProgress(input) {
    const min = Number(input.min);
    const max = Number(input.max);
    const val = Number(input.value);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    input.parentElement.style.setProperty("--fraction", String(Math.max(0, Math.min(1, pct / 100))));
  }

  function renderProfileBadge() {
    const title = q("#profile-title");
    const sub = q("#profile-sub");
    const icon = q("#profile-icon");
    const init = q("#profile-initials");
    avatar.hidden = !(accountState.signedIn && accountState.hasPhoto && avatar.complete && avatar.naturalWidth > 0);
    if (accountState.signedIn) {
      const displayName = accountState.name || accountState.email || "Conta Google";
      title.textContent = displayName;
      sub.textContent = accountState.email && accountState.email !== displayName
        ? accountState.email
        : "Conectado · tocar para gerenciar";
      const initials = displayName.trim().split(/\s+/).slice(0, 2).map(s => Array.from(s)[0]).join("").toUpperCase();
      init.textContent = initials || "G";
      const hasLoadedPhoto = !avatar.hidden;
      icon.hidden = hasLoadedPhoto || Boolean(initials);
      init.hidden = hasLoadedPhoto || !initials;
    } else {
      title.textContent = "Conta Google";
      sub.textContent = accountState.expired
        ? "Sessão expirada · modo local ativo"
        : "Entrar com o Google";
      icon.hidden = false;
      init.hidden = true;
      init.textContent = "";
    }
  }

  function paint() {
    const ai = agent === "ai";
    const p = profiles[agent];
    const name = names[agent];
    const covered = choosing || panel !== "home";

    phone.toggleAttribute("data-covered", covered);
    phone.dataset.direction = native ? (innerWidth > innerHeight ? "horizontal" : "vertical") : orientation;
    phone.dataset.theme = ai ? "ai" : theme;
    phone.toggleAttribute("data-blue", ai && !!p.blue);
    phone.dataset.header = headerMode;
    phone.dataset.night = String(nightMode);
    phone.dataset.oled = String(pureBlackOled);
    document.documentElement.style.background = pureBlackOled ? "#000000" : "#07050a";
    document.body.style.background = pureBlackOled ? "#000000" : "#07050a";
    q("#oled-toggle")?.setAttribute("aria-pressed", String(pureBlackOled));
    all("[data-bg-style]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.bgStyle === bgStyle)));
    phone.setAttribute("aria-label", choosing ? "Escolha de assistente" : name);
    phone.style.setProperty("--light-color", p.tint);
    phone.style.setProperty("--na-glow", (p.glow / 100).toFixed(2));
    phone.style.setProperty("--na-scale", (p.size / 100).toFixed(2));

    q(".na-app").hidden = choosing && !confirmed;
    all(".na-app > header, .na-app > nav, .na-body").forEach(el => { el.inert = covered || drawerOpen; });
    q(".na-welcome").hidden = !choosing;
    q("[data-go=cancel]").hidden = !confirmed;
    q("#nix-greeting").textContent = confirmed ? "Seu assistente" : "Que bom te ver!";
    q("[data-go=begin] span").textContent = (confirmed ? "Continuar com " : "Começar com ") + (ai ? "o NIX" : "a Amber");

    // Marca no topo (NIX ou Amber; nome do produto: NIX & Amber)
    q(".na-brand b").textContent = name;
    q(".na-brand").setAttribute("aria-label", name + (ai ? ", alternar para Amber" : ", alternar para NIX"));
    q("#brand-face-use").setAttribute("href", ai ? "#i-nix-mini" : "#i-amber-mini");
    q("#chat-face-use").setAttribute("href", ai ? "#i-nix-mini" : "#i-amber-mini");
    q("#settings-agent-pill").textContent = name;

    // Cabeçalho da Conversa
    q("#chat-agent-name").textContent = name;
    q("#chat-agent-sub").textContent = busy?.agent === agent
      ? "Pensando…"
      : engine === "Ultra"
        ? (nvidiaKeyConfigured ? "Nuvem NVIDIA · pronta" : "Falta chave da NVIDIA")
        : (modelName ? `Local · ${modelName.replace(/\.gguf$/i, "")}` : "Modo local");
    q("#chat-av").dataset.online = engine === "Ultra"
      ? (nvidiaKeyConfigured ? "ok" : "warn")
      : (modelHasFile ? "ok" : "warn");

    // Temas por assistente
    q(".na-themes").setAttribute("aria-label", "Tema de " + name);
    all("[data-palette]").forEach(b => {
      const second = b.dataset.palette === "gold";
      b.querySelector("span").textContent = ai ? (second ? "Azul" : "Lilás") : (second ? "Dourado" : "Rosé");
    });

    q(".na-engine span").textContent = engine;
    q(".na-face svg").setAttribute("aria-label", "Rosto de " + name);
    face.dataset.expr = pose;
    face.dataset.state = (recording || processing) ? "listening" : busy ? "thinking" : "rest";
    face.setAttribute("aria-label", name + ", tocar para interagir");

    const pm = poseMeta[pose] || poseMeta.neutra;
    q(".na-status").textContent = pm.status || (ai ? "O que vamos descobrir?" : "Vamos cuidar do seu dia?");
    q("#face-pose-name").textContent = pm.label;
    q("#face-pose-desc").textContent = pm.desc;
    q("#auto-expr-toggle").setAttribute("aria-pressed", String(autoExpressions));

    q("nav").setAttribute("aria-label", "Atalhos de " + name);
    q("#chat-form input").placeholder = "Mensagem para " + (ai ? "o NIX" : "a Amber");
    q(".duo-quick").hidden = panel !== "chat";
    q("#page-title").hidden = panel === "chat" || !searchField.hidden;
    q("#chat-header-who").hidden = panel !== "chat";
    q("[data-do=today]").hidden = ai;
    q("[data-do=search]").hidden = !ai;

    // Sliders e cor da luz
    const glowInput = q("#na-glow");
    const sizeInput = q("#na-size");
    glowInput.value = p.glow;
    sizeInput.value = p.size;
    setSliderProgress(glowInput);
    setSliderProgress(sizeInput);
    q("#val-glow").textContent = p.glow + "%";
    q("#val-size").textContent = p.size + "%";
    q("#val-tint").textContent = p.tint.toUpperCase();
    if (q("#na-tint").value.toLowerCase() !== p.tint.toLowerCase()) q("#na-tint").value = p.tint;
    q(".na-custom").classList.toggle("custom-active", !q('[data-tint="' + p.tint.toLowerCase() + '"]'));

    for (const [prop, val] of Object.entries({
      persona: agent,
      orient: orientation,
      palette: ai ? (p.blue ? "gold" : "rose") : theme,
      "header-mode": headerMode,
      engine,
      pose,
      tint: p.tint.toLowerCase(),
    })) {
      all("[data-" + prop + "]").forEach(b => b.setAttribute("aria-pressed", String((b.dataset[prop.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] || "").toLowerCase() === String(val).toLowerCase())));
    }

    renderProfileBadge();
    renderEngine();
    renderDrawerMeta();
    offerUpdate();
    renderMic();
    clockTick();
    positionFaceSlot();
  }

  // A troca só muda o personagem em repouso. A instância do rosto e o motor continuam vivos.
  let switchingAgent = false;
  function switchAgent() {
    if (switchingAgent || choosing || panel !== "home" || drawerOpen) return;
    if (busy) { notify("Aguarde a resposta ou cancele na conversa antes de trocar."); return; }
    if (recording || processing) { notify("Termine a gravação antes de trocar de assistente."); return; }
    const brand = q(".na-brand");
    const next = agent === "amber" ? "ai" : "amber";
    const direction = next === "ai" ? 1 : -1;
    const swap = () => {
      clearTimeout(autoExprTimer);
      autoExprTimer = null;
      agent = confirmed = next;
      pose = "neutra";
      save();
      paint();
      syncAppearanceToHost();
      sendCalendar();
    };
    if (reduced.matches || !face.animate) { swap(); return; }
    switchingAgent = true;
    const ease = "cubic-bezier(.22,.8,.25,1)";
    const badge = [brand.querySelector("b"),brand.querySelector(".na-brand-mini")];
    const eyes = all(".na-eye-blink-l, .na-eye-blink-r");
    const out = face.animate([{translate:"0 0"},{translate:direction*9+"px 3px"}],{duration:160,easing:"ease-in"});
    for(const eye of eyes) eye.animate([{transform:"scaleY(1)"},{transform:"scaleY(.06)"}],{duration:160,easing:"ease-in"});
    for(const item of badge) item.animate([{opacity:1,translate:"0 0"},{opacity:0,translate:"0 -9px"}],{duration:160});
    brand.animate([{scale:1},{scale:.94,offset:.36},{scale:1.03,offset:.74},{scale:1}],{duration:400});
    const finish = () => {
      try {
        if (choosing || panel !== "home" || drawerOpen || busy || recording || processing) return;
        swap();
        if (reduced.matches) return;
        for (const eye of eyes) eye.animate([{transform:"scaleY(.06)"},{transform:"scaleY(1)"}],{duration:230,easing:ease});
        face.animate([{translate:direction*9+"px 3px"},{translate:"0 -5px",offset:.55},{translate:"0 0"}],{duration:340,easing:ease});
        for (const item of badge) item.animate([{opacity:0,translate:"0 9px"},{opacity:1,translate:"0 0"}],{duration:240,easing:ease});
        q(".na-status").animate([{opacity:0},{opacity:1}],{duration:320});
      } finally { switchingAgent = false; }
    };
    out.finished.then(finish,()=>{switchingAgent=false;});
  }

  // A ponte devolve apenas o estado do provedor. A chave digitada não entra em save().
  const gemSecret = q("#gem-secret");
  let gem = { ready:false, configured:false, active:false, pending:false, model:"" };
  function resetGemInput() {
    gemSecret.value = "";
    gemSecret.type = "password";
    q('[data-do="gemReveal"]').setAttribute("aria-pressed","false");
    q('[data-do="gemReveal"]').setAttribute("aria-label","Mostrar chave");
    q("#gem-confirm").hidden = true;
  }
  function paintGemini() {
    const draft = !!gemSecret.value.trim();
    const saveButton = q('[data-do="gemSave"]');
    q("#gem-state").textContent = !gem.ready ? "Verificando…" : gem.active ? "Provedor ativo" : gem.configured ? "Chave salva" : "Sem chave";
    q("#gem-model").hidden = !gem.active || !gem.model;
    q("#gem-model").textContent = gem.model;
    gemSecret.disabled = gem.pending;
    gemSecret.placeholder = gem.configured ? "Cole uma nova chave para trocar" : "Cole sua chave do AI Studio";
    saveButton.disabled = !gem.ready || gem.pending || (!draft && (!gem.configured || gem.active));
    saveButton.textContent = gem.pending ? "Aguarde…" : gem.configured && !draft && !gem.active ? "Ativar Gemini" : "Salvar chave";
    const gemLiveBtn = q('[data-do="gemLive"]');
    if (gemLiveBtn) gemLiveBtn.hidden = !gem.configured || gem.pending;
    q('[data-do="gemDelete"]').hidden = !gem.configured || gem.pending || !q("#gem-confirm").hidden;
  }
  function gemAction(kind) {
    if (gem.pending) return;
    if (kind === "gemReveal") {
      const visible = gemSecret.type === "password";
      gemSecret.type = visible ? "text" : "password";
      q('[data-do="gemReveal"]').setAttribute("aria-pressed",String(visible));
      q('[data-do="gemReveal"]').setAttribute("aria-label",visible ? "Ocultar chave" : "Mostrar chave");
      return;
    }
    if (kind === "gemDelete" || kind === "gemCancel") {
      q("#gem-confirm").hidden = kind === "gemCancel";
      paintGemini();
      if (kind === "gemDelete") q("#gem-confirm").scrollIntoView({block:"nearest"});
      return;
    }
    if (!native) { notify("Abra o app Android para configurar o Gemini."); return; }
    if (kind === "gemLive") { resetGemInput(); send("gemLive",currentThemeMeta()); return; }
    if (kind === "gemStudio") { send("gemStudio"); return; }
    if (kind !== "gemSave" && kind !== "gemRemove") return;
    if (kind === "gemSave" && q('[data-do="gemSave"]').disabled) return;
    if (kind === "gemRemove" && q("#gem-confirm").hidden) return;
    const secret = kind === "gemSave" ? gemSecret.value.trim() : "";
    gem.pending = true;
    q("#gem-error").hidden = true;
    resetGemInput();
    paintGemini();
    send(kind, {secret});
  }
  gemSecret.addEventListener("input",()=>{q("#gem-error").hidden=true;paintGemini();});
  gemSecret.addEventListener("keydown",e=>{if(e.key==="Enter")gemAction("gemSave");});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden && panel==="gemini"){resetGemInput();paintGemini();}
  });

  // Transições fluidas Material Motion sem queda de opacidade que cause flash.
  let pageMotion;
  function enterPanel(backward) {
    pageMotion?.cancel();
    if (reduced.matches) return;
    const target = page.hidden ? q(".na-app") : page;
    if (target.hidden || !target.animate) return;
    pageMotion = target.animate([
      {opacity:.62, transform:backward ? "translate3d(-20px,0,0)" : "translate3d(24px,0,0)"},
      {opacity:1, transform:"translate3d(0,0,0) scale(1)"}
    ], {duration:290,easing:"cubic-bezier(0.2, 0.0, 0.0, 1.0)"});
  }

  // A intenção fica no botão. Um novo toque retoma a altura visível, mesmo durante o fechamento.
  let advancedMotion;
  function setAdvanced(open, animate = true) {
    const body = q("#settings-adv-body");
    const btn = q("#settings-adv-toggle");
    const height = body.getBoundingClientRect().height;
    const opacity = body.hidden ? 0 : Number(getComputedStyle(body).opacity);
    advancedMotion?.cancel();
    advancedMotion = null;
    btn.setAttribute("aria-expanded", String(open));
    body.hidden = false;
    body.inert = !open;
    if (!animate || reduced.matches || !body.animate) {
      body.hidden = !open;
      return;
    }
    const motion = body.animate([
      { height: height + "px", opacity, overflow: "hidden" },
      { height: (open ? body.scrollHeight : 0) + "px", opacity: open ? 1 : 0, overflow: "hidden" }
    ], {duration:open ? 290 : 210, easing:"cubic-bezier(.2,0,0,1)"});
    advancedMotion = motion;
    motion.onfinish = () => {
      if (advancedMotion !== motion) return;
      body.hidden = !open;
      advancedMotion = null;
    };
  }

  // Índice local das rotas reais. Nunca indexar campos, mensagens ou credenciais.
  const searchButton = q("#settings-search");
  const searchField = q("#settings-query");
  const results = q("#settings-results");
  const canSearch = name => ["settings", "more", "links", "support"].includes(name);
  const fold = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function setSearch(open) {
    searchField.hidden = !open;
    searchField.value = "";
    searchButton.setAttribute("aria-expanded", String(open));
    searchButton.setAttribute("aria-label", open ? "Fechar pesquisa" : "Pesquisar ajustes");
    searchButton.querySelector("use").setAttribute("href", open ? "#i-x" : "#i-search");
    q("#page-title").hidden = open || panel === "chat";
    results.hidden = true;
    page.classList.remove("show-results");
    if (open) searchField.focus();
    else searchField.blur();
  }
  function lookupSettings() {
    const words = fold(searchField.value.trim()).split(/\s+/).filter(Boolean);
    results.hidden = !words.length;
    page.classList.toggle("show-results", words.length > 0);
    if (!words.length) return;
    const group = results.querySelector(".na-seg-group");
    group.replaceChildren();
    const seen = new Set();
    const routes = all("[data-panel] .na-nav-row, [data-panel=settings] :is(.na-opt-row,.na-slider-card,.na-switch-row)");
    for (const row of routes) {
      const from = row.closest("[data-panel]").dataset.panel;
      if (!canSearch(from) && from !== "voice" && from !== "engine") continue;
      const { detail, go, group:sub, do:action } = row.dataset;
      if (!detail && !go && from !== "settings") continue;
      const label = row.querySelector("b, .na-opt-lb, .na-slider-head span")?.textContent.trim();
      const id = [detail || go || action || label, sub].join("/");
      if (!label || seen.has(id) || go === panel) continue;
      const where = row.closest(".na-section")?.querySelector(".na-sec-title")?.textContent || titles[from];
      const labels = [row, ...row.querySelectorAll("[aria-label]")].map(el => el.getAttribute("aria-label"));
      const terms = fold([where, row.textContent, ...labels, row.querySelector("#profile") ? "backup login conta google" : ""].join(" "));
      if (!words.every(w => terms.split(/[^a-z0-9]+/).some(token => token.startsWith(w)))) continue;
      seen.add(id);
      const result = document.createElement("button");
      result.type = "button";
      result.className = "na-nav-row";
      const icon = row.querySelector(".na-tile") || q("#settings-adv-toggle .na-tile");
      const copy = document.createElement("span");
      copy.className = "na-nav-row-body";
      const name = document.createElement("b");
      name.textContent = label;
      const hint = document.createElement("span");
      hint.className = "na-pill-tag";
      hint.textContent = where;
      copy.append(name, hint);
      result.append(icon.cloneNode(true), copy, q(".na-profile-row .na-chev").cloneNode(true));
      result.onclick = () => {
        setSearch(false);
        if (detail || go) { if (go !== panel) row.click(); return; }
        if (panel !== "settings") {
          const previous = trail.lastIndexOf("settings");
          if (previous >= 0) trail.splice(previous);
          else trail.push(panel);
          show("settings");
        }
        if (row.closest("#settings-adv-body") || action === "toggleSettingsAdv")
          setAdvanced(true, false);
        row.scrollIntoView({block:"center", behavior:reduced.matches ? "instant" : "smooth"});
        if (!reduced.matches) row.animate([{opacity:.52},{opacity:1}], {duration:400});
      };
      if (words.every(w => fold(label).includes(w))) group.prepend(result);
      else group.append(result);
    }
    results.querySelector('[role="status"]').textContent = seen.size ? "Resultados" : "Nenhum ajuste encontrado";
    results.scrollTop = 0;
  }
  searchButton.onclick = () => setSearch(searchField.hidden);
  searchField.addEventListener("input", lookupSettings);

  function show(next, backward=false) {
    if (!searchField.hidden) setSearch(false);
    searchButton.hidden = !canSearch(next);
    const changed = next !== panel;
    if (next === "menu") {
      openDrawer();
      return;
    }
    if (drawerOpen) closeDrawer();
    if (panel === "voice" && next !== "voice" && (recording || processing)) send("stopMic");
    if (panel === "chat") chatScrollPos[agent] = thread.scrollTop;
    if (next === "home") trail.length = 0;
    if (panel !== next && document.activeElement?.matches("input")) document.activeElement.blur();

    if (panel === "gemini" && next !== panel) resetGemInput();
    panel = next;
    if (panel === "gemini") {
      q("#gem-error").hidden = true;
      paintGemini();
      if (native) send("gemStatus");
    }
    page.hidden = panel === "home";
    page.dataset.activePanel = panel;
    q("#notice").hidden = true;
    all("[data-panel]").forEach(el => { el.hidden = el.dataset.panel !== panel; });
    q("#page-title").textContent = titles[panel] || "";

    if (panel === "calendar") { sendCalendar(); renderEvents(); }
    if (panel === "voice") renderMic();
    if (panel === "agenda" || panel === "wellness") { sendCalendar(); renderDay(); }
    if (panel === "house") renderHouse();
    if (panel === "chat") {
      q("#chat-form input").value = drafts[agent] || "";
      renderChat(false);
    }
    if (panel === "engine" && native) send("model");

    paint();
    positionFaceSlot();
    requestAnimationFrame(positionFaceSlot);
    if (changed) enterPanel(backward);
    if (!choosing && !page.hidden) q(".na-pagebar button")?.focus({ preventScroll: true });
  }

  function back() {
    if (releaseDialog.open) { releaseDialog.close(); return true; }
    if (!searchField.hidden) { setSearch(false); return true; }
    if (drawerOpen) { closeDrawer(); return true; }
    if (choosing) {
      if (!confirmed) return false;
      agent = confirmed;
      choosing = false;
      show("home");
      return true;
    }
    if (panel === "home") return false;
    show(trail.pop() || "home",true);
    return true;
  }

  /* =========================================================
     RECEPÇÃO DA PONTE NATIVA (window.duoReceive)
     ========================================================= */
  const avatar = q("#profile img");
  avatar.onerror = renderProfileBadge;
  avatar.onload = renderProfileBadge;

  window.duoReceive = packet => {
    try { receive(packet); }
    finally { if (packet.sequence && native) send("ack", { sequence: packet.sequence }); }
  };

  function receive(packet) {
    if (packet.type === "updateStatus") { updateStatus(packet); return; }
    if (packet.type === "personalities") {
      for (const id of ["ai", "amber"]) {
        if (Object.hasOwn(replyPose, packet[id])) moods[id] = packet[id];
      }
      return;
    }
    if (packet.type === "hostHidden") {
      const hidden = Boolean(packet.hidden);
      phone.dataset.paused = String(hidden);
      if (hidden) pauseFaceLoop();
      else { startFaceLoop(); offerUpdate(); }
      return;
    }
    if (packet.type === "themePrefs") {
      let changed = false;
      if (typeof packet.oled === "boolean" && packet.oled !== pureBlackOled) {
        pureBlackOled = packet.oled;
        changed = true;
      }
      if (["circles", "rings", "particles", "none"].includes(packet.bgStyle) && packet.bgStyle !== bgStyle) {
        bgStyle = packet.bgStyle;
        changed = true;
      }
      if (changed) {
        save();
        paint();
        if (bgStyle === "none") drawAnimBg(performance.now(), 32);
      }
      return;
    }
    if (packet.type === "wakeNotice") {
      const targetAgent = packet.character === "nix" ? "ai" : "amber";
      if (!choosing && targetAgent !== agent) {
        agent = confirmed = targetAgent;
        pose = "neutra";
        save();
        paint();
      }
      if (packet.statusText) {
        q(".na-status").textContent = packet.statusText;
      }
      return;
    }
    if (packet.type === "detailClosed") { enterPanel(true); if(panel==="gemini")send("gemStatus"); return; }
    if (packet.type === "gemState") {
      gem = {ready:true,active:!!packet.active,configured:!!packet.configured,pending:!!packet.pending,model:packet.model || ""};
      q("#gem-error").textContent = packet.error || "";
      q("#gem-error").hidden = !packet.error;
      paintGemini();
      return;
    }
    if (packet.type === "route" || packet.type === "newChat") {
      if (packet.type === "newChat") {
        if (busy?.agent === agent) cancelPendingAsk();
        conversations[agent] = [];
        drafts[agent] = "";
        q("#chat-form input").value = "";
      }
      if (!choosing) {
        trail.length = 0;
        show(packet.page || "chat");
      }
      return;
    }
    if (packet.type === "voiceFx") {
      const talking = Boolean(packet.talking);
      const level = Math.max(0, Math.min(1, Number(packet.level) || 0));
      face.style.setProperty("--lip-open", talking ? level.toFixed(3) : "0");
      face.dataset.talking = talking ? "true" : "false";
      if (packet.fx === "sweat_drop" || packet.fx === "sparkles") {
        face.dataset.fx = packet.fx;
        clearTimeout(voiceFxTimer);
        voiceFxTimer = setTimeout(() => { face.dataset.fx = ""; }, 2600);
      } else if (!talking && packet.fx === null) {
        clearTimeout(voiceFxTimer);
        voiceFxTimer = setTimeout(() => { face.dataset.fx = ""; }, 420);
      }
      if (talking && packet.expression) {
        const mapped = voiceExprToDuoPose[packet.expression];
        if (mapped) {
          if (voicePoseBackup === null) voicePoseBackup = pose;
          face.dataset.expr = mapped;
        }
      } else if (!talking && voicePoseBackup !== null) {
        face.dataset.expr = packet.restore === false ? face.dataset.expr : voicePoseBackup;
        voicePoseBackup = null;
      }
      if (typeof packet.statusText === "string" && packet.statusText) {
        q(".na-status").textContent = packet.statusText;
      }
      return;
    }
    if (packet.type === "motion") {
      if (!reduced.matches) {
        faceEngine.sensorX = (Number(packet.x) || 0) * 10;
        faceEngine.sensorY = (Number(packet.y) || 0) * 7;
      }
      return;
    }
    if (packet.type === "appInfo") {
      appInfo = { versionName: packet.versionName || "", versionCode: Number(packet.versionCode) || 0 };
      renderDrawerMeta();
      return;
    }
    if (packet.type === "nvidiaKey") {
      nvidiaKeyConfigured = Boolean(packet.configured);
      if (packet.saved === true) {
        q("#nvidia-key-input").value = "";
        q("#nvidia-key-input").type = "password";
      }
      paint();
      if (packet.message) notify(packet.message);
      return;
    }
    if (packet.type === "account") {
      accountState = {
        signedIn: Boolean(packet.signedIn),
        name: packet.name || "",
        email: packet.email || "",
        hasPhoto: Boolean(packet.hasPhoto),
        expired: Boolean(packet.expired),
        calendarPermission: packet.calendarPermission || "undetermined",
        calendarLinked: Boolean(packet.calendarLinked),
      };
      if (!accountState.signedIn || !accountState.hasPhoto) {
        avatar.hidden = true;
        avatar.removeAttribute("src");
      }
      renderProfileBadge();
      renderDrawerMeta();
      if (panel === "house") renderHouse();
      return;
    }
    if (packet.type === "homeStatus") {
      homeState = {
        mode: packet.mode || "disabled",
        configured: Boolean(packet.configured),
        healthy: Boolean(packet.healthy),
        totalAppliances: Number(packet.totalAppliances) || 0,
        activeAppliances: Number(packet.activeAppliances) || 0,
        refreshing: Boolean(packet.refreshing),
        googleHomeSupported: Boolean(packet.googleHomeSupported),
        googleHomePhase: packet.googleHomePhase || "idle",
        googleHomeCount: Number(packet.googleHomeCount) || 0,
        rooms: Array.isArray(packet.rooms) ? packet.rooms : [],
        appliances: Array.isArray(packet.appliances) ? packet.appliances : [],
      };
      if (!homeState.configured) pendingDevices.clear();
      if (panel === "house") renderHouse();
      renderDrawerMeta();
      return;
    }
    if (packet.type === "homeResult") {
      if (packet.entityId) pendingDevices.delete(packet.entityId);
      if (panel === "house") renderHouse();
      if (packet.message) notify(packet.message);
      return;
    }
    if (packet.type === "reminders") {
      reminders = Array.isArray(packet.items) ? packet.items : [];
      if (panel === "calendar") renderEvents();
      if (panel === "agenda") renderDay();
      if (panel === "chat" && agent === "amber" && !conversations.amber.length) renderChat(false);
      return;
    }
    if (packet.type === "weather") {
      weatherState = packet.available
        ? { available: true, tempC: packet.tempC, city: packet.city || "" }
        : { available: false, tempC: null, city: "" };
      if (panel === "house") renderHouse();
      return;
    }
    if (packet.type === "clock") { clock = Boolean(packet.enabled); clockTick(); return; }
    if (packet.type === "mic") { recording = Boolean(packet.recording); processing = Boolean(packet.processing); paint(); return; }
    if (packet.type === "transcript") {
      if (panel !== "voice" || choosing) return;
      recording = processing = false;
      show("chat");
      const input = q("#chat-form input");
      const merged = [input.value.trim(), packet.text].filter(Boolean).join(" ").slice(0, input.maxLength);
      input.value = merged;
      drafts[agent] = merged;
      save();
      notify("Revise a mensagem antes de enviar.");
      return;
    }
    if (packet.type === "hardware") {
      hardware = packet.htp ? "Automático · NPU Hexagon v73 com alternativa em CPU" : "Automático · CPU ARM64";
      paint();
      return;
    }
    if (packet.type === "profile") {
      avatar.hidden = true;
      avatar.removeAttribute("src");
      if (packet.photo) avatar.src = "profile.jpg?rev=" + Number(packet.revision);
      renderProfileBadge();
      return;
    }
    if (packet.type === "back") {
      if (!back()) send("minimize");
      return;
    }
    if (packet.type === "events") {
      calendar = packet.items || [];
      events = calendar.filter(item => !item.day || item.day === today());
      if (packet.saved !== undefined) {
        setEditing(false);
        if (packet.saved) q("#event-title").value = "";
      }
      if (panel === "calendar") renderEvents();
      if (panel === "agenda") renderDay();
      if (panel === "chat" && agent === "amber" && !conversations.amber.length) renderChat(false);
      renderDrawerMeta();
      if (packet.message) notify(packet.message);
      return;
    }
    if (packet.type === "model") {
      installed = packet.name || "";
      backend = packet.backend || "";
      modelName = packet.modelName || "";
      modelResident = Boolean(packet.resident);
      modelSwitching = Boolean(packet.switching);
      modelHasFile = Boolean(packet.hasModel || packet.modelName);
      contextUsed = typeof packet.contextUsed === "number" ? packet.contextUsed : null;
      contextLimit = typeof packet.contextLimit === "number" ? packet.contextLimit : null;
      otherProvidersConfigured = Boolean(packet.otherProvidersConfigured);
      paint();
      return;
    }
    if (packet.type === "step") {
      checkDate();
      tracking = Boolean(packet.active);
      if (packet.delta > 0) {
        day.steps += packet.delta;
        save();
        if (panel === "wellness" || panel === "agenda") renderDay();
      }
      q("#step-state").textContent = tracking ? "Pausar" : "Ativar";
      return;
    }
    if (packet.type === "answer" && busy?.id === packet.id) {
      const { agent: who, engine: used, question } = busy;
      busy = null;
      const answer = say(who, "hers", packet.text || "Não recebi uma resposta.", {
        error: Boolean(packet.error),
        retryText: packet.error ? question.text : undefined,
      });
      if (!packet.error) {
        question.model = answer.model = used;
        reactToSuccess(who);
      }
      paint();
      return;
    }
    if (packet.type === "ultraReady") {
      engine = "Ultra";
      if (typeof packet.configured === "boolean") nvidiaKeyConfigured = packet.configured;
      showKeyBox = true;
      save();
      paint();
    }
    if (packet.type === "ultraOff") {
      engine = "Local";
      if (typeof packet.configured === "boolean") nvidiaKeyConfigured = packet.configured;
      save();
      paint();
    }
    if (packet.message) notify(packet.message);
  }

  /* =========================================================
     EVENTOS DE INTERAÇÃO
     ========================================================= */
  scrim.addEventListener("click", closeDrawer);

  root.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) { e.target.closest(".na-switch-row")?.querySelector(".na-tg")?.click(); return; }
    const d = b.dataset;
    if (releaseDialog.contains(b)) {
      releaseDialog.close();
      if (d.do === "releaseLater") return;
    }

    if (d.go === "switch-agent") { switchAgent(); return; }
    if (d.do?.startsWith("gem")) { gemAction(d.do); return; }
    if (d.persona) {
      agent = d.persona;
      paint();
      bounce();
      return;
    }
    if (d.go === "choose") {
      if (busy || recording || processing) { notify("Termine a conversa ou a gravação antes de trocar."); return; }
      closeDrawer();
      choosing = true;
      show("home");
      q("[data-persona][aria-pressed=true]")?.focus({ preventScroll: true });
      return;
    }
    if (d.go === "cancel") { back(); return; }
    if (d.go === "begin") {
      if (confirmed !== agent) {
        pose = "neutra";
      }
      confirmed = agent;
      choosing = false;
      save();
      syncAppearanceToHost();
      show("home");
      bounce();
      sendCalendar();
      return;
    }
    if (d.go === "next") {
      const keys = Object.keys(poseMeta);
      clearTimeout(autoExprTimer);
      autoExprTimer = null;
      pose = keys[(keys.indexOf(pose) + 1) % keys.length];
      paint();
      bounce();
      return;
    }
    if (d.detail) { details(d.detail, d.group || ""); return; }
    if (d.go === "home") { back(); return; }
    if (d.go === "menu") { openDrawer(); return; }
    if (d.go) {
      if (trail[trail.length - 1] === d.go) trail.pop();
      else if (d.go !== panel) trail.push(panel);
      show(d.go);
      return;
    }
    if (d.houseTab) {
      houseTab = d.houseTab;
      renderHouse();
      return;
    }
    if (d.scene) {
      runHouseScene(d.scene);
      return;
    }
    if (d.suggest) {
      ask(d.suggest);
      return;
    }
    if (d.pose) {
      clearTimeout(autoExprTimer);
      autoExprTimer = null;
      pose = d.pose;
      paint();
      bounce();
      return;
    }
    if (d.headerMode) {
      headerMode = d.headerMode;
      paint();
      save();
      syncAppearanceToHost();
      return;
    }
    if (d.palette) {
      if (agent === "ai") profiles.ai.blue = d.palette === "gold";
      else theme = d.palette;
      paint();
      save();
      syncAppearanceToHost();
      return;
    }
    if (d.tint) {
      profiles[agent].tint = d.tint.toLowerCase();
      paint();
      save();
      syncAppearanceToHost();
      return;
    }
    if (d.orient) {
      orientation = d.orient;
      paint();
      save();
      return;
    }
    if (d.engine === "Ultra") {
      showKeyBox = true;
      if (native) {
        if (nvidiaKeyConfigured) send("useUltra");
        else {
          paint();
          notify("Cadastre sua chave da NVIDIA abaixo para ativar o Ultra.");
          q("#nvidia-key-input")?.focus();
        }
      } else {
        engine = "Ultra";
        paint();
        save();
      }
      return;
    }
    if (d.engine === "Local") {
      engine = "Local";
      showKeyBox = false;
      paint();
      save();
      return;
    }
    if (d.do === "saveKey") {
      const inp = q("#nvidia-key-input");
      const token = inp.value.trim();
      if (!token) { notify("Cole sua chave da NVIDIA antes de salvar."); return; }
      if (native) {
        send("saveKey", { token });
        inp.value = "";
        inp.type = "password";
      } else {
        nvidiaKeyConfigured = true;
        inp.value = "";
        paint();
        notify("Chave validada na prévia (no Android é salva no Keystore).");
      }
      return;
    }
    if (d.do === "removeKey") {
      if (native) send("removeKey");
      else {
        nvidiaKeyConfigured = false;
        engine = "Local";
        paint();
        notify("Chave removida. Modo local ativo.");
      }
      return;
    }
    if (d.do === "toggleAutoExpr") {
      autoExpressions = !autoExpressions;
      paint();
      save();
      return;
    }
    if (d.do === "toggleOled") {
      pureBlackOled = !pureBlackOled;
      paint();
      save();
      syncAppearanceToHost();
      return;
    }
    if (d.do === "toggleSettingsAdv") {
      setAdvanced(q("#settings-adv-toggle").getAttribute("aria-expanded") !== "true");
      return;
    }
    if (d.bgStyle && ["circles", "rings", "particles", "none"].includes(d.bgStyle)) {
      bgStyle = d.bgStyle;
      paint();
      save();
      syncAppearanceToHost();
      drawAnimBg(performance.now(), 32);
      return;
    }
    if (d.do === "nightMode") {
      nightMode = !nightMode;
      paint();
      save();
      return;
    }
    if (d.do === "newChat") {
      if (conversations[agent].length && !confirm("Limpar esta conversa atual?")) return;
      if (busy?.agent === agent) cancelPendingAsk();
      conversations[agent] = [];
      drafts[agent] = "";
      q("#chat-form input").value = "";
      save();
      renderChat(true);
      notify("Nova conversa iniciada.");
      return;
    }
    const doAction = d.do || d.chipDo;
    if (doAction === "mic") { send("mic"); return; }
    if (doAction === "search") { search(q("#chat-form input").value.trim()); return; }
    if (doAction === "today") { say("amber", "hers", summary()); return; }
    if (d.do === "homeOpenServices") { send("homeOpenServices", currentThemeMeta()); return; }
    if (d.do === "homeEnableDemo") { send("homeEnableDemo"); return; }
    if (d.do === "homeDisable") { send("homeDisable"); return; }
    if (d.do === "homeRefresh") { send("homeRefresh"); return; }
    if (d.do === "clear") {
      if (confirm("Apagar os registros de rotina deste aparelho? Os eventos da agenda serão mantidos.")) {
        day = fresh();
        if (tracking) send("sensor", { enable: false });
        save();
        renderDay();
        notify("Registros de rotina apagados.");
      }
      return;
    }
    if (d.do) {
      send(d.do, { enable: !tracking });
    }
  });

  q("#nvidia-key-eye").onclick = () => {
    const inp = q("#nvidia-key-input");
    inp.type = inp.type === "password" ? "text" : "password";
  };

  q("#chat-form input").addEventListener("input", e => {
    drafts[agent] = e.target.value;
    save();
  });

  q("#chat-form").onsubmit = e => {
    e.preventDefault();
    if (busy?.agent === agent) {
      cancelPendingAsk();
      return;
    }
    const value = q("#chat-form input").value.trim();
    if (value) ask(value);
  };

  q("#task-form").onsubmit = e => {
    e.preventDefault();
    checkDate();
    const input = q("#task-form input");
    const text = input.value.trim();
    if (!text) return;
    day.tasks.push({ text, done: false });
    input.value = "";
    save();
    renderDay();
    q("#task-list").scrollTop = q("#task-list").scrollHeight;
  };

  q("#move-form").onsubmit = e => {
    e.preventDefault();
    fields.forEach(k => { day[k] = Number(q("#" + k).value); });
    reactToSuccess(agent);
    save();
    if (trail[trail.length - 1] === "agenda") trail.pop();
    show("agenda");
    notify("Registros de hoje salvos.");
  };

  q("#event-day").onchange = renderEvents;
  q("#event-form").onsubmit = e => {
    e.preventDefault();
    const title = q("#event-title").value.trim();
    if (!title || editing) return;
    if (native) setEditing(true);
    send("schedule", { day: q("#event-day").value, title });
  };

  q("#reminder-form").onsubmit = e => {
    e.preventDefault();
    const titleEl = q("#reminder-title");
    const minsEl = q("#reminder-mins");
    const title = titleEl.value.trim();
    const mins = Math.max(1, Math.min(1440, Number(minsEl.value) || 15));
    if (!title) return;
    if (native) {
      send("addReminder", { title, delayMinutes: mins });
      titleEl.value = "";
    } else {
      reminders.push({ id: Date.now(), title, dueAt: Date.now() + mins * 60000 });
      titleEl.value = "";
      renderEvents();
      notify("Lembrete adicionado na prévia.");
    }
  };

  q("[data-panel=settings]").addEventListener("input", e => {
    const p = profiles[agent];
    if (e.target.id === "na-glow") p.glow = Number(e.target.value);
    if (e.target.id === "na-size") p.size = Number(e.target.value);
    if (e.target.id === "na-tint") p.tint = e.target.value.toLowerCase();
    paint();
    save();
    syncAppearanceToHost();
  });

  all("[data-tint]").forEach(b => b.style.setProperty("--sample", b.dataset.tint));
  root.addEventListener("keydown", e => { if (e.key === "Escape") back(); });
  document.addEventListener("visibilitychange", () => {
    phone.dataset.paused = String(document.hidden);
    if (document.hidden) {
      pauseFaceLoop();
      if (recording || processing) send("stopMic");
    } else {
      checkDate();
      sendCalendar();
      clockTick();
      startFaceLoop();
    }
  });
  reduced.addEventListener?.("change", () => {
    if (reduced.matches) pauseFaceLoop();
    else startFaceLoop();
  });
  window.addEventListener("resize", () => {
    if (native) paint();
    else positionFaceSlot();
  });
  setInterval(() => {
    if (!document.hidden) {
      checkDate();
      clockTick();
    }
  }, 15000);

  root.classList.toggle("device", native);
  restore();
  show("home");
  startFaceLoop();
  if (native) {
    send("ready");
    syncAppearanceToHost();
  }
})();
