// Cache Dash: WebAudio synthesis, proximity sonar & local TTS engine

let globalAudioCtx = null;
let sonarTimeout = null;

export function getMasterVolume(settings) {
  const v = Number(settings?.soundVolume);
  return Number.isFinite(v) ? Math.max(0.05, Math.min(1, v)) : 0.7;
}

export function computeSonarParams(distFeet, triggerFt = 75) {
  if (!Number.isFinite(distFeet) || distFeet < 0) {
    return { warmth: 0, freq: 380, nextDelayMs: 2600 };
  }
  const warmth = Math.max(0, Math.min(1, 1 - (distFeet - triggerFt) / 1400));
  const freq = Math.round(380 + warmth * 680);
  const nextDelayMs = Math.round(2800 - warmth * 2300);
  return { warmth, freq, nextDelayMs };
}

function getAudioContext() {
  if (!globalAudioCtx && typeof window !== 'undefined') {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) globalAudioCtx = new AudioCtx();
  }
  if (globalAudioCtx && globalAudioCtx.state === 'suspended') {
    globalAudioCtx.resume().catch(() => {});
  }
  return globalAudioCtx;
}

export function playTone(settings, freq, duration = 0.18, type = 'sine', volume = 0.08, delay = 0) {
  if (!settings?.soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const scaledVol = Math.max(0.002, volume * getMasterVolume(settings));
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(scaledVol, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch (_) {}
}

export function playTargetLockTick(settings) {
  const jitter = 0.96 + Math.random() * 0.08;
  playTone(settings, 620 * jitter, 0.06, 'sine', 0.05, 0);
  playTone(settings, 840 * jitter, 0.08, 'triangle', 0.045, 0.045);
}

export function playCaptureChime(settings, combo = 1) {
  const base = combo >= 3 ? 660 : combo === 2 ? 587 : 523.25;
  playTone(settings, base, 0.14, 'triangle', 0.1, 0);
  playTone(settings, base * 1.25, 0.16, 'triangle', 0.1, 0.09);
  playTone(settings, base * 1.5, 0.28, 'sine', 0.11, 0.18);
}

export function playVictoryFanfare(settings) {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => playTone(settings, n, 0.26, 'triangle', 0.1, idx * 0.11));
}

export function playRedAlert(settings) {
  if (!settings?.soundEnabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(780, ctx.currentTime);
    osc.frequency.setValueAtTime(560, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(Math.max(0.005, 0.06 * getMasterVolume(settings)), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.38);
  } catch (_) {}
}

export function speakLocal(settings, text) {
  if (!settings?.voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  } catch (_) {}
}

export function stopSonarLoop() {
  if (sonarTimeout) {
    clearTimeout(sonarTimeout);
    sonarTimeout = null;
  }
}

export function scheduleSonarPing({ getSettings, getCaches, getHome, calcDistanceMiles }) {
  stopSonarLoop();
  const settings = getSettings();
  if (!settings?.game?.isActive || !settings?.sonarEnabled || !settings?.soundEnabled) {
    return;
  }

  const targetId = settings.game.activeTargetId;
  const home = getHome();
  const target = getCaches().find((c) => c.id === targetId && !c.checkedInTime);

  let nextDelay = 2600;
  if (home && target) {
    const distFeet = calcDistanceMiles(home.lat, home.lng, target.lat, target.lng) * 5280;
    const { freq, nextDelayMs } = computeSonarParams(distFeet, settings.triggerRadiusFt || 75);
    nextDelay = nextDelayMs;
    playTone(settings, freq, 0.09, 'sine', 0.06);
  }

  sonarTimeout = setTimeout(
    () => scheduleSonarPing({ getSettings, getCaches, getHome, calcDistanceMiles }),
    nextDelay
  );
}
