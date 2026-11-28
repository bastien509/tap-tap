import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Board, type Pop } from './components/Board';
import { Result } from './components/Result';
import { Toasts } from './components/Toasts';
import { applyMove, costOf, dirBetween, fuelFor, isDone, startState, stepTo, THEMES, type PlayState, type Puzzle } from '../shared/engine';
import { storyFor } from '../shared/story';
import { Fuel } from './components/Fuel';
import { RIDER_COLORS, RIDER_NAMES, RIDER_SYMBOLS as SYMBOLS, type StateResponse } from '../shared/api';
import { api } from './lib/api';
import { live, store } from './lib/platform';
import { sound } from './lib/sound';

type Mode = 'loading' | 'play' | 'stalled' | 'sending' | 'result' | 'error';

function themeLabel(p: Puzzle): string {
  if (p.theme === 'community') return p.title ? `“${p.title}” by u/${p.author ?? 'someone'}` : 'Community route';
  return THEMES[p.theme].name;
}

function Seats({ p, s }: { p: Puzzle; s: PlayState }) {
  const on = s.riders.map((r, i) => (r === 1 ? p.riders[i]!.c : -1)).filter((c) => c >= 0);
  const home = s.riders.filter((r) => r === 2).length;
  return (
    <div className="flex items-center gap-3">
      <div className="flex gap-1.5" aria-label={`${on.length} of ${p.cap} seats taken`}>
        {Array.from({ length: p.cap }, (_, i) => {
          const c = on[i];
          return (
            <span
              key={i}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black text-white"
              style={{ background: c === undefined ? 'transparent' : RIDER_COLORS[c], border: c === undefined ? '2px dashed var(--line)' : '2px solid transparent' }}
            >
              {c === undefined ? '' : SYMBOLS[c]}
            </span>
          );
        })}
      </div>
      <span className="text-xs font-bold muted">
        {home}/{p.riders.length} home
      </span>
    </div>
  );
}

export const App = () => {
  const [data, setData] = useState<StateResponse | null>(null);
  const [mode, setMode] = useState<Mode>('loading');
  const [err, setErr] = useState('');
  const [hist, setHist] = useState<PlayState[]>([]);
  const [trail, setTrail] = useState<number[]>([]);
  const [dir, setDir] = useState(0);
  const [pops, setPops] = useState<Pop[]>([]);
  const [shake, setShake] = useState(0);
  const [msg, setMsg] = useState('');
  const [practice, setPractice] = useState(false);
  const [soundOn, setSoundOn] = useState(sound.enabled);
  const [livePlays, setLivePlays] = useState(0);
  const [burned, setBurned] = useState(0);
  const [tries, setTries] = useState(1);
  const [stalls, setStalls] = useState(0);
  const startedAt = useRef<number | null>(null);
  const popId = useRef(1);

  const p = data?.puzzle;
  const s = hist[hist.length - 1];
  const story = useMemo(() => (p ? storyFor(p) : null), [p]);
  const tank = p ? fuelFor(p.par) : 0;
  const [coached, setCoached] = useState(() => store.get('coached') === '1');

  const reset = useCallback((pz: Puzzle) => {
    setHist([startState(pz)]);
    setTrail([pz.depot]);
    setDir(0);
    setMsg('');
    setBurned(0);
    startedAt.current = null;
  }, []);

  useEffect(() => {
    api
      .state()
      .then((d) => {
        setData(d);
        setStalls(d.stats.stalls);
        reset(d.puzzle);
        setMode(d.me.result ? 'result' : 'play');
        if (d.me.played > 0) setCoached(true);
      })
      .catch((e: unknown) => {
        setErr(e instanceof Error ? e.message : 'Could not load the city.');
        setMode('error');
      });
  }, [reset]);

  // Live: other drivers finishing today.
  useEffect(() => {
    if (!data) return;
    let stop = () => {};
    void live(data.channel, (m) => {
      setLivePlays((n) => Math.max(n, m.plays));
      setData((d) => {
        if (!d || !d.stats.heat) return d;
        const heat = { ...d.stats.heat };
        for (const c of m.cells) heat[c] = (heat[c] ?? 0) + 1;
        const h = { ...d.stats.hist, [m.cost]: (d.stats.hist[m.cost] ?? 0) + 1 };
        return { ...d, stats: { ...d.stats, heat, hist: h, plays: Math.max(d.stats.plays, m.plays) } };
      });
    }).then((fn) => (stop = fn));
    return () => stop();
  }, [data?.channel]); // eslint-disable-line react-hooks/exhaustive-deps

  const addPop = (cell: number, color: string) => {
    const id = popId.current++;
    setPops((ps) => [...ps, { id, cell, color }]);
    setTimeout(() => setPops((ps) => ps.filter((x) => x.id !== id)), 450);
  };

  const finish = useCallback(
    async (final: PlayState, route: number[]) => {
      if (!p) return;
      sound.win();
      store.set('coached', '1');
      setCoached(true);
      setMode('sending');
      const seconds = startedAt.current ? (Date.now() - startedAt.current) / 1000 : 0;
      try {
        const res = await api.finish({ route, seconds, tries });
        if (practice) {
          res.me.result = { ...res.me.result!, cost: final.cost, route, tries, stars: final.cost <= p.par ? 3 : final.cost <= p.par + 3 ? 2 : 1 };
        }
        setData(res);
        setMode('result');
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Could not save your route.');
        setMode('error');
      }
    },
    [p, practice, tries]
  );

  const move = useCallback(
    (to: number, dragging: boolean) => {
      if (!p || !s || mode !== 'play') return;
      if (to === s.pos) return;
      const d = dirBetween(p.w, s.pos, to);
      if (d < 0) {
        if (!dragging) setMsg('Move one street at a time — drag the tap-tap or tap the next street.');
        return;
      }
      if (stepTo(p, s.pos, d) < 0) {
        sound.bump();
        setShake((n) => n + 1);
        const ch = p.grid[to] ?? '';
        setMsg('^>v<'.includes(ch) || '^>v<'.includes(p.grid[s.pos] ?? '') ? 'One way! Follow the arrow.' : 'No road there.');
        return;
      }
      const r = applyMove(p, s, to)!;
      startedAt.current ??= Date.now();
      const nowBurned = burned + costOf(p.grid[to]);
      setBurned(nowBurned);
      setDir(d);
      const nextHist = [...hist, r.state];
      const nextTrail = [...trail, to];
      setHist(nextHist);
      setTrail(nextTrail);
      if (r.ev.off.length) {
        sound.drop();
        addPop(to, RIDER_COLORS[p.riders[r.ev.off[0]!]!.c]!);
      }
      if (r.ev.on.length) {
        sound.pickup();
        addPop(to, RIDER_COLORS[p.riders[r.ev.on[0]!]!.c]!);
      }
      if (!r.ev.on.length && !r.ev.off.length) sound.step();
      const who = (i: number) => story?.riderNames[i] ?? `The ${RIDER_NAMES[p.riders[i]!.c]!.toLowerCase()} rider`;
      const where = (c: number) => (story ? `${story.places[c]!.name} (${story.places[c]!.sign})` : `the ${RIDER_NAMES[c]!.toLowerCase()} stop`);
      if (r.ev.full.length) {
        setMsg(`Full! ${who(r.ev.full[0]!)} will have to wait. Drop someone off first.`);
      } else if (r.ev.off.length) {
        const left = r.state.riders.filter((x) => x !== 2).length;
        const i = r.ev.off[0]!;
        setMsg(left ? `${who(i)} made it to ${story?.places[p.riders[i]!.c]!.name ?? 'the stop'}! ${left} to go.` : 'Everyone’s home — back to the GARAJ!');
      } else if (r.ev.on.length) {
        const i = r.ev.on[0]!;
        setMsg(`${who(i)} hops on → ${where(p.riders[i]!.c)} ${SYMBOLS[p.riders[i]!.c]}`);
      } else if (!coached && nextHist.length === 2) {
        setMsg(`Drive past riders to pick them up. Your tap-tap has ${p.cap} seats.`);
      }
      if (isDone(p, r.state)) void finish(r.state, nextTrail.slice(1));
      else if (nowBurned >= tank) {
        sound.bump();
        setMsg('');
        setMode('stalled');
        void api.stall().then((x) => setStalls(x.stalls), () => {});
      } else if (tank - nowBurned <= 3 && tank - burned > 3) setMsg('⛽ Fuel is low! Head home soon.');
    },
    [p, s, mode, hist, trail, finish, coached, burned, tank, story]
  );

  const retry = () => {
    if (!p) return;
    setTries((t) => t + 1);
    reset(p);
    setMode('play');
  };

  const undo = () => {
    if (hist.length < 2 || mode !== 'play') return;
    setHist(hist.slice(0, -1));
    setTrail(trail.slice(0, -1));
    setMsg('');
  };

  // Keyboard: arrows / WASD to drive, Z or Backspace to undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!p || !s || mode !== 'play') return;
      const k = e.key.toLowerCase();
      const d = { arrowup: 0, w: 0, arrowright: 1, d: 1, arrowdown: 2, s: 2, arrowleft: 3, a: 3 }[k];
      if (d !== undefined) {
        e.preventDefault();
        const x = (s.pos % p.w) + [0, 1, 0, -1][d]!, y = Math.floor(s.pos / p.w) + [-1, 0, 1, 0][d]!;
        if (x >= 0 && y >= 0 && x < p.w && y < p.h) move(y * p.w + x, false);
      } else if (k === 'z' || k === 'backspace') undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const hintCell = useMemo(() => {
    if (!p || !s || coached || hist.length > 1) return null;
    for (let d = 0; d < 4; d++) {
      const t = stepTo(p, s.pos, d);
      if (t >= 0) return t;
    }
    return null;
  }, [p, s, hist.length, coached]);

  if (mode === 'loading' || !data || !p || !s) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3">
        {mode === 'error' ? (
          <>
            <p className="font-bold">{err}</p>
            <button className="btn btn-cta" onClick={() => location.reload()}>
              Try again
            </button>
          </>
        ) : (
          <p className="display text-xl">Starting the engine…</p>
        )}
      </div>
    );
  }

  const header = (
    <header className="flex items-center gap-2">
      <div className="flex-1 min-w-0">
        <h1 className="display text-xl leading-none">
          TAP-TAP <span style={{ color: 'var(--red)' }}>{p.theme === 'community' ? '' : `#${p.num}`}</span>
        </h1>
        <p className="text-xs font-bold muted truncate mt-1">
          {themeLabel(p)}
          {practice ? ' · practice' : ''}
        </p>
      </div>
      <button
        className="icon-btn"
        aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}
        onClick={() => setSoundOn(sound.toggle())}
        title={soundOn ? 'Sound on' : 'Sound off'}
      >
        {soundOn ? '🔊' : '🔇'}
      </button>
    </header>
  );

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[460px] mx-auto px-4 pt-3 pb-4 flex flex-col gap-3 min-h-full">
        {header}
        <div className="stripes h-1.5 rounded-full" />
        {mode === 'result' && data.me.result ? (
          <Result
            data={data}
            puzzle={p}
            live={livePlays}
            onReplay={() => {
              setPractice(true);
              setTries(1);
              reset(p);
              setMode('play');
            }}
          />
        ) : (
          <>
            <div className="flex items-center justify-between">
              <Seats p={p} s={s} />
              <div className="text-right">
                <span className="display text-2xl leading-none">{s.cost}</span>
                <span className="text-xs font-bold muted"> / par {p.par}</span>
              </div>
            </div>
            <Fuel left={Math.max(0, tank - burned)} tank={tank} tries={tries} />
            <div className="relative w-full mx-auto" style={{ maxWidth: 'min(100%, calc(100vh - 230px))' }}>
              <Board puzzle={p} state={s} trail={trail} dir={dir} pops={pops} shake={shake} hint={hintCell} onCell={move} places={story?.places} weather label="City map. Use arrow keys or drag the tap-tap." />
              {mode === 'stalled' && (
                <div className="absolute inset-0 flex items-center justify-center rounded-3xl p-4" style={{ background: 'color-mix(in srgb, var(--paper) 78%, transparent)' }}>
                  <div className="card p-5 text-center fade-in max-w-[280px]" role="alertdialog" aria-label="Out of fuel">
                    <p className="text-4xl" aria-hidden>
                      🚌💨
                    </p>
                    <p className="display text-xl mt-1">Out of fuel!</p>
                    <p className="text-sm muted mt-1">
                      {s.riders.filter((x) => x !== 2).length} rider{s.riders.filter((x) => x !== 2).length === 1 ? '' : 's'} not home yet.
                      {stalls > 1 ? ` Don’t worry, ${stalls} tap-taps ran dry on this route today.` : ''}
                    </p>
                    <button className="btn btn-cta w-full mt-3" onClick={retry} autoFocus>
                      Fill up and try again
                    </button>
                  </div>
                </div>
              )}
              {mode === 'sending' && (
                <div className="absolute inset-0 flex items-center justify-center rounded-3xl" style={{ background: 'color-mix(in srgb, var(--paper) 70%, transparent)' }}>
                  <p className="display text-xl">Everyone’s home!</p>
                </div>
              )}
            </div>
            <p className="min-h-[2.5rem] text-sm font-semibold text-center coach" key={msg} aria-live="polite">
              {msg ||
                (hist.length === 1
                  ? coached
                    ? `${story?.dispatch ?? ''} ${THEMES[p.theme === 'community' ? 'sun' : p.theme].blurb}`
                    : `${story?.dispatch ?? ''} Drag the tap-tap along the street, or tap the glowing street.`
                  : '')}
            </p>
            <div className="flex items-center justify-center gap-2 mt-auto">
              <button className="btn btn-ghost" onClick={undo} disabled={hist.length < 2 || mode !== 'play'} title="Moves the tap-tap back. Burned fuel stays burned.">
                ↶ Undo
              </button>
              <button className="btn btn-ghost" onClick={retry} disabled={hist.length < 2 || mode !== 'play'} title="Full tank, counts as a new try">
                ⟲ Restart
              </button>
            </div>
            <p className="text-[11px] text-center muted">Pick up riders · drop each at their stop · back to the GARAJ before the tank is empty. Undo moves you back, but burned fuel stays burned.</p>
          </>
        )}
      </div>
      <Toasts />
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
