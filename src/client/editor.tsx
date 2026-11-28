import './index.css';

import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Board } from './components/Board';
import { Toasts } from './components/Toasts';
import { ARROWS, isRoad, validateMap, type Puzzle } from '../shared/engine';
import { RIDER_COLORS, RIDER_NAMES, RIDER_SYMBOLS as SYMBOLS, type EditorMapInput } from '../shared/api';
import { api } from './lib/api';
import { askLogin, go, toast } from './lib/platform';

type Tool = 'road' | 'house' | 'park' | 'market' | 'mud' | 'oneway' | 'garage' | 'stop' | 'rider' | 'erase';

const TOOLS: { id: Tool; label: string; icon: string }[] = [
  { id: 'road', label: 'Street', icon: '⬜' },
  { id: 'house', label: 'House', icon: '🏠' },
  { id: 'park', label: 'Palms', icon: '🌴' },
  { id: 'market', label: 'Stall', icon: '⛱️' },
  { id: 'mud', label: 'Mud', icon: '🟤' },
  { id: 'oneway', label: 'One way', icon: '➡️' },
  { id: 'garage', label: 'Garage', icon: '🅶' },
  { id: 'stop', label: 'Stop', icon: '🚏' },
  { id: 'rider', label: 'Rider', icon: '🧍' },
  { id: 'erase', label: 'Clear', icon: '🧽' },
];

type Draft = { w: number; h: number; grid: string[]; depot: number; cap: number; stops: (number | null)[]; riders: { at: number; c: number }[] };

const blank = (n: number): Draft => ({ w: n, h: n, grid: new Array<string>(n * n).fill('.'), depot: 0, cap: 2, stops: [null, null, null, null], riders: [] });

function toMap(d: Draft): EditorMapInput {
  // Keep only colours that have a stop, renumbered 0..k-1.
  const used = d.stops.map((s, c) => (s === null ? -1 : c)).filter((c) => c >= 0);
  const remap = new Map(used.map((c, i) => [c, i]));
  return {
    w: d.w,
    h: d.h,
    grid: d.grid.join(''),
    depot: d.depot,
    cap: d.cap,
    stops: used.map((c) => d.stops[c]!),
    riders: d.riders.filter((r) => remap.has(r.c)).map((r) => ({ at: r.at, c: remap.get(r.c)! })),
  };
}

export const Editor = () => {
  const [d, setD] = useState<Draft>(() => blank(6));
  const [tool, setTool] = useState<Tool>('house');
  const [color, setColor] = useState(0);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const map = useMemo(() => toMap(d), [d]);
  const check = useMemo(() => validateMap(map), [map]);
  const preview: Puzzle = { ...map, v: 1, key: 'editor', num: 0, theme: 'community', par: check.ok ? check.par : 0 };

  const occupied = (dr: Draft, c: number) => dr.depot === c || dr.stops.includes(c) || dr.riders.some((r) => r.at === c);

  const paint = (cell: number) => {
    setD((prev) => {
      const nd: Draft = { ...prev, grid: prev.grid.slice(), stops: prev.stops.slice(), riders: prev.riders.slice() };
      const clearItems = () => {
        nd.stops = nd.stops.map((s) => (s === cell ? null : s));
        nd.riders = nd.riders.filter((r) => r.at !== cell);
      };
      const ch = nd.grid[cell]!;
      switch (tool) {
        case 'road':
          nd.grid[cell] = '.';
          break;
        case 'house':
        case 'park':
        case 'market':
          if (cell === nd.depot) return prev;
          clearItems();
          nd.grid[cell] = tool === 'house' ? '#' : tool === 'park' ? 'T' : 'M';
          break;
        case 'mud':
          nd.grid[cell] = ch === '~' ? '.' : '~';
          break;
        case 'oneway': {
          if (cell === nd.depot) return prev;
          const i = ARROWS.indexOf(ch);
          nd.grid[cell] = i === 3 ? '.' : ARROWS[i + 1]!;
          clearItems();
          break;
        }
        case 'garage':
          if (!isRoad(ch) || ARROWS.includes(ch)) return prev;
          clearItems();
          nd.depot = cell;
          break;
        case 'stop':
          if (!isRoad(ch) || ARROWS.includes(ch) || cell === nd.depot) return prev;
          clearItems();
          nd.stops[color] = cell;
          break;
        case 'rider':
          if (!isRoad(ch) || ARROWS.includes(ch) || cell === nd.depot) return prev;
          if (occupied(nd, cell)) clearItems();
          else if (nd.riders.length >= 8) return prev;
          else nd.riders.push({ at: cell, c: color });
          break;
        case 'erase':
          clearItems();
          if (cell !== nd.depot) nd.grid[cell] = '.';
          break;
      }
      return nd;
    });
  };

  const resize = (n: number) => setD(blank(n));

  const submit = async () => {
    if (!check.ok) return toast(check.reason);
    setBusy(true);
    try {
      const res = await api.submitMap({ title, map });
      toast(res.message);
      if (res.postUrl) go(res.postUrl);
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Could not post your route.';
      if (/log in/i.test(m)) askLogin();
      else toast(m);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[460px] mx-auto px-4 pt-3 pb-6 flex flex-col gap-3">
        <header>
          <h1 className="display text-xl leading-none">
            ROUTE <span style={{ color: 'var(--red)' }}>BUILDER</span>
          </h1>
          <p className="text-xs font-bold muted mt-1">Paint the streets, place riders and stops. The best route of the week becomes Community Sunday.</p>
        </header>
        <div className="stripes h-1.5 rounded-full" />

        <div className="grid grid-cols-5 gap-1.5" role="toolbar" aria-label="Tools">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              className="flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-bold border-2"
              style={{ borderColor: tool === t.id ? 'var(--accent)' : 'var(--line)', background: tool === t.id ? 'var(--paper-2)' : 'var(--card)' }}
              aria-pressed={tool === t.id}
              onClick={() => setTool(t.id)}
            >
              <span className="text-lg leading-none">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>

        <div
          className="flex items-center gap-2 justify-center transition-opacity"
          style={{ opacity: tool === 'stop' || tool === 'rider' ? 1 : 0.35 }}
          role="radiogroup"
          aria-label="Colour for stops and riders"
        >
          {RIDER_COLORS.map((c, i) => (
            <button
              key={c}
              role="radio"
              aria-checked={color === i}
              aria-label={RIDER_NAMES[i]}
              className="w-10 h-10 rounded-full text-white font-black"
              style={{ background: c, outline: color === i ? '3px solid var(--ink)' : 'none', outlineOffset: 2 }}
              onClick={() => {
                setColor(i);
                if (tool !== 'stop' && tool !== 'rider') setTool('rider');
              }}
            >
              {SYMBOLS[i]}
            </button>
          ))}
        </div>

        <div className="w-full mx-auto" style={{ maxWidth: 380 }}>
          <Board puzzle={preview} onCell={(c) => paint(c)} editor label="Your route. Tap a cell to paint it." />
        </div>

        <div className="flex items-center justify-between gap-2 text-sm font-bold">
          <label className="flex items-center gap-2">
            Size
            <select className="rounded-lg border-2 px-2 py-1" style={{ borderColor: 'var(--line)', background: 'var(--card)' }} value={d.w} onChange={(e) => resize(Number(e.target.value))}>
              {[5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}×{n}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-2">
            Seats
            <button className="icon-btn" aria-label="Fewer seats" onClick={() => setD({ ...d, cap: Math.max(1, d.cap - 1) })}>
              −
            </button>
            <span className="w-4 text-center">{d.cap}</span>
            <button className="icon-btn" aria-label="More seats" onClick={() => setD({ ...d, cap: Math.min(4, d.cap + 1) })}>
              +
            </button>
          </div>
        </div>

        <div className="card p-3 text-sm font-semibold" aria-live="polite">
          {check.ok ? (
            <span>
              ✅ Solvable. Best route: <b>{check.par} moves</b>.
            </span>
          ) : (
            <span>🛠️ {check.reason}</span>
          )}
        </div>

        <input
          className="rounded-xl border-2 px-3 py-2.5 font-semibold"
          style={{ borderColor: 'var(--line)', background: 'var(--card)', color: 'var(--ink)' }}
          placeholder="Name your route (e.g. Rush hour on Rue Pavée)"
          maxLength={40}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button className="btn btn-cta" disabled={!check.ok || title.trim().length < 3 || busy} onClick={submit}>
          Post my route to the city
        </button>
        <p className="text-[11px] muted text-center">One route per player per day. Posts are made by the Tap-Tap app and credit you by name.</p>
      </div>
      <Toasts />
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Editor />
  </StrictMode>
);
