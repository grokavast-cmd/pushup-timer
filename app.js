/* Push-up Timer — v1.1.0 */
(() => {
  "use strict";

  const TARGET = 300;
  const JACKS_SEC = 30;
  const WARM_REST_SEC = 30;
  const SET_REST_SEC = 90;
  const REP_PACE_SEC = 2;
  const MIN_REPS = 8;
  const MAX_REPS = 75;
  const LS_REPS = "pushup-timer-reps";
  const LS_VOICE = "pushup-timer-voice";
  const VERSION = "1.1.0";

  const params = new URLSearchParams(location.search);
  const speedParam = parseFloat(params.get("speed") || "1");
  const SPEED = Number.isFinite(speedParam) && speedParam > 0 ? speedParam : 1;

  const DRAIN_END = [10, 11, 13];
  const DRAIN_WORK = [224, 20, 32];
  const DRAIN_REST = [196, 16, 56];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function mixRgb(from, to, t) {
    return [
      Math.round(lerp(from[0], to[0], t)),
      Math.round(lerp(from[1], to[1], t)),
      Math.round(lerp(from[2], to[2], t)),
    ];
  }

  function rgbCss(rgb) {
    return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  }

  function drainAmount() {
    if (!session || !session.logicalDurationMs) return 0;
    return Math.min(1, Math.max(0, logicalRemaining() / session.logicalDurationMs));
  }

  function updateDrainVisual() {
    const drainEl = $("drain");
    if (!drainEl) return;
    if (!session) {
      clearDrain();
      return;
    }
    const phase = session.phases[session.index];
    if (!phase || phase.type !== "timed") {
      clearDrain();
      return;
    }
    const t = drainAmount();
    const start = phase.kind === "rest" ? DRAIN_REST : DRAIN_WORK;
    const rgb = mixRgb(DRAIN_END, start, t);
    document.body.dataset.drain = "on";
    document.body.style.background = rgbCss(rgb);
    drainEl.style.background = rgbCss(rgb);
    document.documentElement.style.setProperty("--drain-t", t.toFixed(4));

    const opacity = (0.8 + 0.2 * t) * (session.paused ? 0.72 : 1);
    els.timer.style.opacity = String(opacity);
    els.timer.style.color = rgbCss(mixRgb([232, 226, 218], [255, 255, 255], t));
    const shade = (0.4 * t).toFixed(3);
    els.timer.style.textShadow = `0 2px 0 rgba(0, 0, 0, ${shade}), 0 0 ${Math.round(24 + 40 * t)}px rgba(0, 0, 0, ${shade})`;
  }

  function clearDrain() {
    document.body.removeAttribute("data-drain");
    document.body.classList.remove("drain-flash");
    document.body.style.background = "";
    const drainEl = $("drain");
    if (drainEl) drainEl.style.background = "";
    document.documentElement.style.removeProperty("--drain-t");
    if (els.timer) {
      els.timer.style.opacity = "";
      els.timer.style.color = "";
      els.timer.style.textShadow = "";
    }
  }

  function flashDrain() {
    if (reduceMotion.matches) return;
    document.body.classList.remove("drain-flash");
    void document.body.offsetWidth;
    document.body.classList.add("drain-flash");
  }


  const $ = (id) => document.getElementById(id);

  const els = {
    home: $("view-home"),
    workout: $("view-workout"),
    done: $("view-done"),
    repsValue: $("reps-value"),
    repsMath: $("reps-math"),
    etaLine: $("eta-line"),
    btnMinus: $("btn-minus"),
    btnPlus: $("btn-plus"),
    btnPlus2: $("btn-plus2"),
    voiceToggle: $("voice-toggle"),
    btnStart: $("btn-start"),
    progressLabel: $("progress-label"),
    progressEta: $("progress-eta"),
    progressFill: $("progress-fill"),
    progressBar: document.querySelector(".progress-bar"),
    phaseKicker: $("phase-kicker"),
    phaseTitle: $("phase-title"),
    phaseSub: $("phase-sub"),
    timer: $("timer"),
    repStage: $("rep-stage"),
    repCount: $("rep-count"),
    btnDone: $("btn-done"),
    btnPause: $("btn-pause"),
    btnSkip: $("btn-skip"),
    btnQuit: $("btn-quit"),
    keysHint: $("keys-hint"),
    doneTotal: $("done-total"),
    doneSub: $("done-sub"),
    doneDetail: $("done-detail"),
    doneTime: $("done-time"),
    btnHome: $("btn-home"),
  };

  let reps = loadReps();
  let voiceOn = loadVoice();
  let audioCtx = null;
  let wakeLock = null;

  /** @type {null | {
   *  phases: object[],
   *  index: number,
   *  paused: boolean,
   *  endAt: number | null,
   *  remainingMs: number,
   *  logicalDurationMs: number,
   *  completedSets: number,
   *  startedAt: number,
   *  beeped: Set<number>,
   *  raf: number | null
   * }} */
  let session = null;

  function loadReps() {
    const n = parseInt(localStorage.getItem(LS_REPS) || "22", 10);
    if (!Number.isFinite(n)) return 22;
    return clamp(n, MIN_REPS, MAX_REPS);
  }

  function loadVoice() {
    return localStorage.getItem(LS_VOICE) === "1";
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function setsFor(r) {
    return Math.ceil(TARGET / r);
  }

  function totalFor(r) {
    return setsFor(r) * r;
  }

  function formatMins(sec) {
    const m = Math.round(sec / 60);
    return m <= 1 ? "about 1 min" : `about ${m} min`;
  }

  function formatClock(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function formatElapsed(ms) {
    const sec = Math.round(ms / 1000);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m === 0) return `${s}s`;
    return `${m} min ${s}s`;
  }

  function estimatedSeconds(r) {
    const sets = setsFor(r);
    const warm = JACKS_SEC * 2 + WARM_REST_SEC * 2;
    const work = sets * r * REP_PACE_SEC;
    const rest = Math.max(0, sets - 1) * SET_REST_SEC;
    return warm + work + rest;
  }

  function renderHome() {
    const sets = setsFor(reps);
    const total = totalFor(reps);
    els.repsValue.textContent = String(reps);
    els.repsMath.textContent = `${sets} set${sets === 1 ? "" : "s"} · ${total} push-ups`;
    els.etaLine.textContent = `Estimated time ${formatMins(estimatedSeconds(reps))}`;
    els.btnMinus.disabled = reps <= MIN_REPS;
    els.btnPlus.disabled = reps >= MAX_REPS;
    els.voiceToggle.checked = voiceOn;
  }

  function setReps(next) {
    reps = clamp(next, MIN_REPS, MAX_REPS);
    localStorage.setItem(LS_REPS, String(reps));
    renderHome();
  }

  function show(view) {
    els.home.classList.toggle("hidden", view !== "home");
    els.workout.classList.toggle("hidden", view !== "workout");
    els.done.classList.toggle("hidden", view !== "done");
    if (view === "home") {
      setMood("home");
      clearDrain();
    }
    if (view === "done") {
      setMood("good");
      clearDrain();
    }
  }

  function setMood(mood) {
    document.body.dataset.mood = mood;
  }

  function buildPhases(r) {
    const sets = setsFor(r);
    const phases = [
      { type: "timed", kind: "jacks", kicker: "Warm-up", title: "Jumping jacks", sub: "", duration: JACKS_SEC, voice: "Jumping jacks" },
      { type: "timed", kind: "rest", kicker: "Warm-up", title: "Rest", sub: "Next: jumping jacks", duration: WARM_REST_SEC, voice: "Rest" },
      { type: "timed", kind: "jacks", kicker: "Warm-up", title: "Jumping jacks", sub: "", duration: JACKS_SEC, voice: "Jumping jacks" },
      { type: "timed", kind: "rest", kicker: "Warm-up", title: "Rest", sub: "Next: push-ups", duration: WARM_REST_SEC, voice: "Rest" },
    ];
    for (let i = 1; i <= sets; i++) {
      phases.push({
        type: "set",
        kind: "pushups",
        kicker: "Push-ups",
        title: `Set ${i} of ${sets}`,
        sub: "",
        duration: 0,
        set: i,
        sets,
        reps: r,
        voice: `Set ${i}, go`,
      });
      if (i < sets) {
        phases.push({
          type: "timed",
          kind: "rest",
          kicker: "Rest",
          title: "Rest",
          sub: `Next: set ${i + 1} of ${sets}`,
          duration: SET_REST_SEC,
          voice: "Rest",
        });
      }
    }
    return phases;
  }

  function ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function tone({ freq = 880, duration = 0.12, type = "sine", gain = 0.12, slideTo }) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    }
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  function countdownBeep() {
    tone({ freq: 980, duration: 0.11, type: "square", gain: 0.07 });
  }

  function startBeep(kind) {
    if (kind === "rest") {
      tone({ freq: 392, duration: 0.22, type: "sine", gain: 0.1, slideTo: 330 });
    } else {
      tone({ freq: 523, duration: 0.16, type: "sine", gain: 0.11 });
      setTimeout(() => tone({ freq: 784, duration: 0.2, type: "sine", gain: 0.11 }), 90);
    }
  }

  function completeBeep() {
    tone({ freq: 523, duration: 0.16, type: "sine", gain: 0.11 });
    setTimeout(() => tone({ freq: 659, duration: 0.16, type: "sine", gain: 0.11 }), 140);
    setTimeout(() => tone({ freq: 784, duration: 0.28, type: "sine", gain: 0.12 }), 280);
  }

  function speak(text) {
    if (!voiceOn || !window.speechSynthesis || !text) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1;
      u.pitch = 1;
      speechSynthesis.speak(u);
    } catch (_) {
      /* ignore */
    }
  }

  async function requestWake() {
    try {
      if (wakeLock) {
        try { await wakeLock.release(); } catch (_) {}
        wakeLock = null;
      }
      if ("wakeLock" in navigator) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => {});
      }
    } catch (_) {
      wakeLock = null;
    }
  }

  async function releaseWake() {
    try {
      if (wakeLock) await wakeLock.release();
    } catch (_) {}
    wakeLock = null;
  }

  function cancelTick() {
    if (session && session.raf != null) {
      cancelAnimationFrame(session.raf);
      session.raf = null;
    }
  }

  function startWorkout() {
    ensureAudio();
    const r = reps;
    session = {
      phases: buildPhases(r),
      index: 0,
      paused: false,
      endAt: null,
      remainingMs: 0,
      logicalDurationMs: 0,
      completedSets: 0,
      startedAt: performance.now(),
      beeped: new Set(),
      raf: null,
      reps: r,
      sets: setsFor(r),
    };
    show("workout");
    requestWake();
    enterPhase(0, true);
  }

  function enterPhase(index, announce) {
    cancelTick();
    session.index = index;
    session.paused = false;
    session.endAt = null;
    session.beeped = new Set();
    els.btnPause.textContent = "Pause";
    els.timer.classList.remove("paused");

    if (index >= session.phases.length) {
      finishWorkout();
      return;
    }

    const phase = session.phases[index];
    renderPhase(phase);

    if (announce) {
      startBeep(phase.kind);
      speak(phase.voice);
    }

    if (phase.type === "timed") {
      const logical = phase.duration * 1000;
      session.logicalDurationMs = logical;
      session.remainingMs = logical;
      session.endAt = performance.now() + logical / SPEED;
      document.body.classList.remove("drain-flash");
      updateDrainVisual();
      tick();
    } else {
      clearDrain();
    }
  }

  function renderPhase(phase) {
    const mood = phase.kind === "rest" ? "rest" : "work";
    setMood(mood);
    els.phaseKicker.textContent = phase.kicker;
    els.phaseTitle.textContent = phase.title;
    els.phaseSub.textContent = phase.sub || "";

    const isSet = phase.type === "set";
    els.timer.hidden = isSet;
    els.repStage.hidden = !isSet;
    els.btnDone.classList.toggle("hidden", !isSet);
    els.btnPause.classList.toggle("hidden", isSet);
    els.keysHint.textContent = isSet ? "Space or Enter done · S skip" : "Space pause · S skip";

    if (isSet) {
      els.repCount.textContent = String(phase.reps);
      els.timer.textContent = "";
    } else {
      els.timer.textContent = formatClock(phase.duration * 1000);
    }

    updateProgress(phase.type === "timed" ? 0 : 1);
  }

  function logicalRemaining() {
    if (!session) return 0;
    if (session.paused) return session.remainingMs;
    if (session.endAt == null) return 0;
    return Math.max(0, (session.endAt - performance.now()) * SPEED);
  }

  function updateProgress(phaseFraction) {
    if (!session) return;
    const total = session.phases.length;
    const frac = Math.min(1, (session.index + phaseFraction) / total);
    const pct = Math.round(frac * 1000) / 10;
    els.progressFill.style.width = `${pct}%`;
    els.progressBar.setAttribute("aria-valuenow", String(Math.round(pct)));

    const phase = session.phases[session.index];
    if (phase.kind === "jacks" || (phase.kind === "rest" && session.index < 4)) {
      const warmIndex = Math.min(session.index, 3) + 1;
      els.progressLabel.textContent = `Warm-up ${warmIndex} of 4`;
    } else if (phase.type === "set") {
      els.progressLabel.textContent = `Set ${phase.set} of ${phase.sets}`;
    } else {
      const next = session.phases[session.index + 1];
      els.progressLabel.textContent = next && next.type === "set"
        ? `Rest · set ${next.set} of ${next.sets} next`
        : "Rest";
    }

    els.progressEta.textContent = remainingEstimate();
  }

  function remainingEstimate() {
    if (!session) return "";
    let sec = 0;
    const cur = session.phases[session.index];
    if (cur.type === "timed") sec += logicalRemaining() / 1000;
    else sec += session.reps * REP_PACE_SEC;
    for (let i = session.index + 1; i < session.phases.length; i++) {
      const p = session.phases[i];
      if (p.type === "timed") sec += p.duration;
      else sec += p.reps * REP_PACE_SEC;
    }
    if (sec <= 0) return "";
    const m = Math.max(1, Math.ceil(sec / 60));
    return `~${m} min left`;
  }

  function tick() {
    if (!session || session.paused) return;
    const logical = logicalRemaining();
    els.timer.textContent = formatClock(logical);
    els.timer.classList.toggle("paused", false);

    const whole = Math.ceil(logical / 1000);
    if (whole === 3 || whole === 2 || whole === 1) {
      if (!session.beeped.has(whole) && logical > 0) {
        session.beeped.add(whole);
        countdownBeep();
        flashDrain();
      }
    }

    updateDrainVisual();

    const frac = session.logicalDurationMs
      ? 1 - logical / session.logicalDurationMs
      : 1;
    updateProgress(Math.min(1, Math.max(0, frac)));

    if (logical <= 0) {
      enterPhase(session.index + 1, true);
      return;
    }
    session.raf = requestAnimationFrame(tick);
  }

  function togglePause() {
    if (!session) return;
    const phase = session.phases[session.index];
    if (phase.type !== "timed") return;
    if (session.paused) {
      session.paused = false;
      session.endAt = performance.now() + session.remainingMs / SPEED;
      els.btnPause.textContent = "Pause";
      els.timer.classList.remove("paused");
      tick();
    } else {
      session.remainingMs = logicalRemaining();
      session.paused = true;
      session.endAt = null;
      cancelTick();
      els.btnPause.textContent = "Resume";
      els.timer.classList.add("paused");
      updateDrainVisual();
    }
  }

  function onDone() {
    if (!session) return;
    const phase = session.phases[session.index];
    if (phase.type !== "set") return;
    session.completedSets += 1;
    enterPhase(session.index + 1, true);
  }

  function onSkip() {
    if (!session) return;
    enterPhase(session.index + 1, true);
  }

  function quitWorkout() {
    if (!session) return;
    cancelTick();
    session = null;
    if (window.speechSynthesis) speechSynthesis.cancel();
    releaseWake();
    show("home");
  }

  function finishWorkout() {
    const s = session;
    cancelTick();
    const elapsed = performance.now() - s.startedAt;
    const pushUps = s.completedSets * s.reps;
    session = null;
    releaseWake();
    completeBeep();
    speak("Workout complete");
    show("done");
    els.doneTotal.textContent = String(pushUps);
    els.doneSub.textContent = pushUps === 1 ? "push-up" : "push-ups";
    if (s.completedSets === s.sets) {
      els.doneDetail.textContent = `${s.completedSets} sets of ${s.reps}`;
    } else {
      els.doneDetail.textContent = `${s.completedSets} of ${s.sets} sets · ${s.reps} reps`;
    }
    els.doneTime.textContent = `Time ${formatElapsed(elapsed)}`;
  }

  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;

    const workoutOpen = !els.workout.classList.contains("hidden");
    if (!workoutOpen || !session) return;

    const phase = session.phases[session.index];
    if (e.code === "Space" || e.key === " ") {
      e.preventDefault();
      if (phase.type === "set") onDone();
      else togglePause();
      return;
    }
    if (e.key === "Enter" && phase.type === "set") {
      e.preventDefault();
      onDone();
      return;
    }
    if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      onSkip();
    }
  }

  els.btnMinus.addEventListener("click", () => setReps(reps - 1));
  els.btnPlus.addEventListener("click", () => setReps(reps + 1));
  els.btnPlus2.addEventListener("click", () => setReps(reps + 2));
  els.voiceToggle.addEventListener("change", () => {
    voiceOn = els.voiceToggle.checked;
    localStorage.setItem(LS_VOICE, voiceOn ? "1" : "0");
  });
  els.btnStart.addEventListener("click", startWorkout);
  els.btnDone.addEventListener("click", onDone);
  els.btnPause.addEventListener("click", togglePause);
  els.btnSkip.addEventListener("click", onSkip);
  els.btnQuit.addEventListener("click", quitWorkout);
  els.btnHome.addEventListener("click", () => show("home"));
  document.addEventListener("keydown", onKey);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && session) requestWake();
  });

  document.body.addEventListener("animationend", (e) => {
    if (e.animationName === "drainFlash") {
      document.body.classList.remove("drain-flash");
    }
  });

  renderHome();
  show("home");

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(`./sw.js?v=${VERSION}`).catch(() => {});
    });
  }

  window.__workoutTest = {
    version: VERSION,
    speed: SPEED,
    getReps: () => reps,
    getSets: () => setsFor(reps),
    getTotal: () => totalFor(reps),
    getState: () => {
      if (!session) {
        const view = els.home.classList.contains("hidden")
          ? (els.done.classList.contains("hidden") ? "unknown" : "done")
          : "home";
        return { view, reps, sets: setsFor(reps), total: totalFor(reps) };
      }
      const phase = session.phases[session.index];
      return {
        view: "workout",
        index: session.index,
        phaseType: phase.type,
        kind: phase.kind,
        title: phase.title,
        paused: session.paused,
        remainingMs: logicalRemaining(),
        completedSets: session.completedSets,
        sets: session.sets,
        reps: session.reps,
        phaseCount: session.phases.length,
        drainT: phase.type === "timed" ? drainAmount() : null,
        drainOn: document.body.dataset.drain === "on",
        flashing: document.body.classList.contains("drain-flash"),
      };
    },
    start: startWorkout,
    done: onDone,
    skip: onSkip,
    pause: togglePause,
    quit: quitWorkout,
    getDrain: () => {
      const drainEl = $("drain");
      const bg = drainEl ? drainEl.style.background : "";
      const bodyBg = document.body.style.background;
      if (!session) {
        return { t: null, drainOn: false, flashing: false, bg, bodyBg };
      }
      const phase = session.phases[session.index];
      return {
        t: phase.type === "timed" ? drainAmount() : null,
        kind: phase.kind,
        phaseType: phase.type,
        drainOn: document.body.dataset.drain === "on",
        flashing: document.body.classList.contains("drain-flash"),
        bg,
        bodyBg,
        paused: session.paused,
      };
    },
  };
})();
