// Generated sound only — drips, splashes, brass chimes and a sonar ping,
// synthesised with WebAudio so the game ships no audio files and stays offline.
let context = null;
let muted = false;
let dripTimer = 0;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (typeof window === 'undefined') return null;
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  return context;
}

function tone(freq, seconds, type, gain, slideTo) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

function splash(strength = 1) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const length = Math.floor(ctx.sampleRate * 0.14);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900 * strength;
  const amp = ctx.createGain();
  amp.gain.value = 0.05 * strength;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start();
}

export const sound = {
  unlock() { ensureContext(); },
  step(flooded) { splash(flooded ? 1.6 : 0.7); },
  bump() { tone(90, 0.09, 'triangle', 0.06, 60); },
  seal() { tone(880, 0.35, 'sine', 0.08); tone(1320, 0.45, 'sine', 0.05); },
  lantern() { tone(520, 0.25, 'sine', 0.06, 780); },
  shell() { tone(660, 0.2, 'triangle', 0.06, 990); },
  ping() { tone(1560, 0.7, 'sine', 0.07, 1180); },
  gateOpen() { [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.07), i * 110)); },
  current() { splash(2.2); tone(220, 0.3, 'sine', 0.04, 330); },
  chalk() { tone(1800, 0.05, 'square', 0.015); },
  chapter() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'sine', 0.07), i * 130)); },
  drowned() { tone(330, 1.1, 'sine', 0.08, 110); splash(2.6); },
  win() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.7, 'triangle', 0.08), i * 150)); },
  ambient(dt) {
    dripTimer -= dt;
    if (dripTimer > 0 || muted || !context) return;
    dripTimer = 2.5 + Math.random() * 4;
    tone(1400 + Math.random() * 700, 0.16, 'sine', 0.012, 700);
  },
};
