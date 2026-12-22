// Quiet synthesised sounds, no audio files. The browser allows audio only after a click, tap or key press.

const KEY = 'tree-sound';
let ctx = null;
let out;
let noise;
let last = {};
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* storage can be blocked */ }

export const soundOn = () => on;

export function setSound(next) {
  on = next;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage can be blocked */ }
  if (ctx) out.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.03);
  if (on) wake();
}

export function wake() {
  if (!on) return;
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.5;
    const soft = ctx.createDynamicsCompressor();
    out.connect(soft).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function hush(freq, length, volume, type = 'lowpass') {
  const c = ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise;
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(freq * 0.45, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(volume, t + Math.min(0.012, length / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.5, length + 0.05);
}

function tone(freq, delay, length, volume, to = freq) {
  const c = ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + Math.min(length, 0.12));
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(volume, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + length + 0.05);
}

// a small bell: a clear note with two quiet overtones
function chime(freq, delay, volume) {
  tone(freq, delay, 1.1, volume);
  tone(freq * 2.76, delay, 0.5, volume * 0.28);
  tone(freq * 5.4, delay, 0.22, volume * 0.12);
}

const SCALE = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093];
const GAP = { hang: 30, puff: 45, bell: 90, brush: 70, rustle: 90, lights: 800, dark: 800 };

export function play(kind, force) {
  if (!on || !ctx || ctx.state !== 'running') return;
  const now = performance.now();
  if (now - (last[kind] ?? -1e4) < GAP[kind]) return;
  last[kind] = now;
  const k = Math.min(1, force / 18);
  if (kind === 'puff') { hush(420 + 260 * k, 0.16, 0.1 + 0.5 * k); tone(120, 0, 0.12, 0.05 + 0.22 * k, 62); }
  if (kind === 'brush') hush(1500, 0.13, 0.03 + 0.08 * k, 'bandpass');
  if (kind === 'rustle') hush(2100, 0.24, 0.13, 'bandpass');
  if (kind === 'bell') { hush(500, 0.1, 0.06 + 0.2 * k); chime(SCALE[Math.floor(Math.random() * SCALE.length)], 0, 0.015 + 0.05 * k); }
  if (kind === 'hang') { tone(330, 0, 0.12, 0.16, 210); if (force > 1) chime(1568, 0.03, 0.045); }
  if (kind === 'lights') [523.3, 659.3, 784, 1046.5, 1318.5, 1568, 2093].forEach((f, i) => chime(f, i * 0.13, 0.075));
  if (kind === 'dark') [1046.5, 784, 523.3].forEach((f, i) => chime(f, i * 0.12, 0.035));
}
