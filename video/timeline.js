// Tap-Tap demo timeline (60 s). window.render(t) draws the frame at time t and waits for video seeks.
(() => {
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const p = (t, a, b) => clamp((t - a) / (b - a));
  const E = {
    out: (x) => 1 - Math.pow(1 - x, 3),
    inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
    back: (x) => { const c1 = 1.6, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  };
  const lerp = (a, b, x) => a + (b - a) * x;
  const set = (el, st) => { if (typeof el === 'string') el = $(el); if (el) Object.assign(el.style, st); };
  const rise = (el, t, a, d = 0.7, dy = 40) => { const x = E.out(p(t, a, a + d)); set(el, { opacity: x, transform: `translateY(${(1 - x) * dy}px)` }); return x; };
  const slide = (el, t, a, d = 0.6) => { const x = E.out(p(t, a, a + d)); set(el, { opacity: x, transform: `translateX(${(1 - x) * 80}px)` }); };
  const pop = (el, t, a) => { const x = E.back(p(t, a, a + 0.55)); set(el, { opacity: p(t, a, a + 0.25), transform: `scale(${0.6 + 0.4 * x})` }); };
  const pending = [];
  const seek = (id, time) => {
    const v = $(id); if (!v) return;
    const target = Math.max(0, Math.min(time, (v.duration || 1e9) - 0.04));
    if (Math.abs(v.currentTime - target) < 0.001 && v.readyState >= 2) return;
    pending.push(new Promise((res) => { const done = () => { v.removeEventListener('seeked', done); res(); }; v.addEventListener('seeked', done); v.currentTime = target; setTimeout(res, 4000); }));
  };
  const map = (lt, pts) => {
    if (lt <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [ta, sa] = pts[i - 1]; const [tb, sb] = pts[i];
      if (lt <= tb) return lerp(sa, sb, (lt - ta) / (tb - ta));
    }
    return pts[pts.length - 1][1];
  };
  const phoneIn = (id, t, a) => { const x = E.out(p(t, a, a + 0.9)); set(id, { opacity: x, transform: `translateY(${(1 - x) * 80}px) rotate(${(1 - x) * -3}deg)` }); };

  const S = { s1: [0, 9.4], s2: [9.0, 16.6], s3: [16.2, 29.3], s4: [28.9, 37.4], s5: [37.0, 44.6], s6: [44.2, 53.4], s7: [53.0, 60] };
  const FADE = 0.45;

  // narration: [file offset seconds, text]
  const VO = [
    [0.5, 8.59, 'Every morning in Haiti, a tap-tap driver solves a puzzle: who to pick up first, and how to get everyone home without wasting gas.'],
    [9.4, 6.77, "Tap-Tap turns it into a daily game on Reddit: one new city every day, the same for everyone."],
    [16.5, 12.28, 'Drag the bus through the streets. Riders hop on, but there are only two seats, so the order is the puzzle. Mud costs double, arrows are one way, and fuel runs out.'],
    [29.1, 7.81, 'Finish, and the city lights up with every route your community drove today. Check your rank, and share your result in the comments.'],
    [37.2, 6.77, "Streaks earn flair, and players build their own neighbourhoods. The most upvoted becomes Sunday's puzzle."],
    [44.3, 8.36, 'A solver proves every city is fair and finds the exact par, and the server replays every route, so nobody can cheat.'],
    [53.4, 4.05, 'Tap-Tap. A new route every day, together.'],
  ];
  // caption cues: split each line into sentences, timed by length
  const CUES = [];
  VO.forEach(([a, d, txt]) => {
    const parts = txt.match(/[^.!?:]+[.!?:]?/g).map((s) => s.trim()).filter(Boolean);
    const merged = [];
    parts.forEach((s) => { if (merged.length && (merged[merged.length - 1].length < 28 || s.length < 18)) merged[merged.length - 1] += ' ' + s; else merged.push(s); });
    const total = merged.reduce((s, x) => s + x.length, 0);
    let c = a;
    merged.forEach((s) => { const dd = (d * s.length) / total; CUES.push([c, c + dd, s]); c += dd; });
  });
  window.CUES = CUES; window.VO = VO;

  const scenes = {
    s1(t) {
      rise('s1k', t, 0.2);
      const l = E.back(p(t, 0.4, 1.2)); set('s1logo', { opacity: p(t, 0.4, 0.7), transform: `scale(${0.7 + 0.3 * l})`, transformOrigin: '0 50%' });
      set('s1bar', { transform: `scaleX(${E.out(p(t, 0.9, 1.8))})` });
      rise('s1a', t, 3.4, 0.7, 30); rise('s1b', t, 5.6, 0.7, 30);
      const c = E.out(p(t, 0.6, 2.0)); set('s1city', { opacity: c, transform: `translateX(${(1 - c) * 160}px) rotate(${-4 + 2 * E.inOut(p(t, 2, 9.4))}deg) scale(${1 + 0.05 * p(t, 2, 9.4)})` });
    },
    s2(t) {
      const a = 9.0;
      phoneIn('s2p', t, a + 0.1);
      rise('s2k', t, a + 0.4); rise('s2t', t, a + 0.6, 0.8, 50); rise('s2s', t, a + 1.4, 0.7, 24);
      document.querySelectorAll('#s2days .chip').forEach((c, i) => pop(c, t, a + 3.0 + i * 0.35));
      set('s2img', { transform: `scale(${1 + 0.04 * p(t, a, a + 7.5)})` });
    },
    s3(t) {
      const a = 16.2, lt = t - a;
      phoneIn('s3p', t, a + 0.1);
      rise('s3k', t, a + 0.3); rise('s3t', t, a + 0.5, 0.7, 30);
      slide('c31', t, a + 0.9); slide('c32', t, a + 3.7); slide('c33', t, a + 7.2); slide('c34', t, a + 10.2);
      // segments: play (drag) → full bus → play (traps) → out of fuel
      const segs = [['v3a', 0.2, 3.8], ['v3b', 3.8, 7.2], ['v3a', 7.2, 9.6], ['v3c', 9.6, 13.2]];
      const active = segs.find(([, s, e]) => lt >= s && lt < e) || segs[0];
      ['v3a', 'v3b', 'v3c'].forEach((id) => set(id, { opacity: id === active[0] ? 1 : 0 }));
      if (active === segs[0]) seek('v3a', map(lt, [[0.2, 1.0], [3.8, 7.6]]));
      if (active === segs[1]) seek('v3b', map(lt, [[3.8, 3.4], [6.4, 8.0], [7.2, 8.4]]));
      if (active === segs[2]) seek('v3a', map(lt, [[7.2, 7.6], [9.6, 12.6]]));
      if (active === segs[3]) seek('v3c', map(lt, [[9.6, 2.0], [11.6, 10.8], [13.2, 12.6]]));
      $('s3tag').textContent = active === segs[3] ? '4× speed' : '2× speed';
    },
    s4(t) {
      const a = 28.9, lt = t - a;
      phoneIn('s4p', t, a + 0.1);
      rise('s4k', t, a + 0.3); rise('s4t', t, a + 0.5, 0.8, 50); rise('s4s', t, a + 1.2, 0.7, 24);
      slide('c41', t, a + 1.8); slide('c42', t, a + 4.0); slide('c43', t, a + 6.0);
      seek('v4', map(lt, [[0, 13.1], [1.6, 14.6], [3.6, 16.8], [5.2, 20.6], [6.6, 23.6], [8.5, 25.0]]));
      set('s4tag', { opacity: p(t, a + 1.6, a + 2.0) });
    },
    s5(t) {
      const a = 37.0, lt = t - a;
      phoneIn('s5p', t, a + 0.1);
      rise('s5k', t, a + 0.3); rise('s5t', t, a + 0.5, 0.8, 50);
      pop('s5f', t, a + 1.0); slide('c51', t, a + 3.0); slide('c52', t, a + 4.8);
      seek('v5', map(lt, [[0, 0.8], [7.4, 12.8]]));
    },
    s6(t) {
      const a = 44.2;
      rise('s6k', t, a + 0.3); rise('s6t', t, a + 0.5, 0.8, 40);
      rise('s6c', t, a + 1.0, 0.8, 60); slide('s6a', t, a + 3.6); slide('s6b', t, a + 5.4);
    },
    s7(t) {
      const a = 53.0;
      const l = E.back(p(t, a + 0.3, a + 1.1)); set('s7logo', { opacity: p(t, a + 0.3, a + 0.6), transform: `scale(${0.7 + 0.3 * l})` });
      set('s7bar', { transform: `scaleX(${E.out(p(t, a + 0.8, a + 1.7))})` });
      rise('s7s', t, a + 1.4, 0.7, 30); rise('s7u', t, a + 2.2, 0.7, 20);
    },
  };

  window.ready = async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('video')].map((v) => (v.readyState >= 1 ? 1 : new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true })))));
  };

  window.render = async (t) => {
    pending.length = 0;
    for (const [id, [s, e]] of Object.entries(S)) {
      const vis = Math.min(p(t, s, s + FADE), 1 - p(t, e - FADE, e));
      const el = $(id);
      el.style.opacity = t < s || t > e ? 0 : vis;
      if (t >= s - 0.01 && t <= e + 0.01) scenes[id](t);
    }
    // captions
    const cue = CUES.find(([a, b]) => t >= a && t < b);
    const cap = $('cap');
    if (cue) { cap.textContent = cue[2]; cap.style.opacity = Math.min(p(t, cue[0], cue[0] + 0.15), 1 - p(t, cue[1] - 0.12, cue[1])) ; } else cap.style.opacity = 0;
    // chapters: idea 0-9.4, play 9.4-28.9, community 28.9-44.2, built 44.2-60
    const ch = [[0, 9.4], [9.4, 28.9], [28.9, 44.2], [44.2, 58.6]];
    set('chapters', { opacity: p(t, 1, 1.6) * (1 - p(t, 57.8, 58.4)) });
    ch.forEach(([a, b], i) => set(`cb${i}`, { width: `${p(t, a, b) * 100}%` }));
    set('fade', { opacity: p(t, 58.7, 59.6) });
    await Promise.all(pending);
  };
})();
