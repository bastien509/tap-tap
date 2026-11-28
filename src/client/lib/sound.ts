// Tiny synthesised sounds (no audio files). Off until the player turns them on,
// and silenced when the page is hidden.
import { store } from './platform';

let ctx: AudioContext | null = null;
let on = store.get('sound') === '1';

const audio = (): AudioContext | null => {
  if (!on) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden && ctx) void ctx.suspend();
});

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'triangle', vol = 0.12) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = a.currentTime + start;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sound = {
  get enabled() {
    return on;
  },
  toggle(): boolean {
    on = !on;
    store.set('sound', on ? '1' : '0');
    if (on) this.horn();
    return on;
  },
  step() {
    tone(220, 0, 0.06, 'square', 0.03);
  },
  pickup() {
    tone(660, 0, 0.12);
    tone(880, 0.08, 0.14);
  },
  drop() {
    tone(523, 0, 0.12);
    tone(659, 0.09, 0.12);
    tone(784, 0.18, 0.2);
  },
  bump() {
    tone(110, 0, 0.12, 'sawtooth', 0.05);
  },
  horn() {
    tone(392, 0, 0.18, 'square', 0.06);
    tone(494, 0, 0.18, 'square', 0.05);
    tone(392, 0.24, 0.3, 'square', 0.06);
    tone(494, 0.24, 0.3, 'square', 0.05);
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25));
  },
};
