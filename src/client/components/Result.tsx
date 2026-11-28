import { useEffect, useState } from 'react';
import { Board } from './Board';
import { THEMES, THEME_ORDER, type Puzzle } from '../../shared/engine';
import type { StateResponse } from '../../shared/api';
import { api } from '../lib/api';
import { askLogin, toast } from '../lib/platform';

function useCountdown(): string {
  const calc = () => {
    const now = new Date();
    const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const s = Math.max(0, Math.floor((next - now.getTime()) / 1000));
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  };
  const [t, setT] = useState(calc);
  useEffect(() => {
    const id = setInterval(() => setT(calc()), 1000);
    return () => clearInterval(id);
  }, []);
  return t;
}

export function Histogram({ hist, par, mine }: { hist: Record<string, number>; par: number; mine: number | null }) {
  const entries = Object.entries(hist)
    .map(([k, v]) => [Number(k), v] as const)
    .sort((a, b) => a[0] - b[0]);
  if (!entries.length) return null;
  // Bucket: par, par+1, par+2, par+3, par+4..+7, par+8+
  const buckets = [
    { label: `${par}`, test: (c: number) => c <= par },
    { label: `${par + 1}`, test: (c: number) => c === par + 1 },
    { label: `${par + 2}`, test: (c: number) => c === par + 2 },
    { label: `${par + 3}`, test: (c: number) => c === par + 3 },
    { label: `${par + 4}–${par + 7}`, test: (c: number) => c >= par + 4 && c <= par + 7 },
    { label: `${par + 8}+`, test: (c: number) => c >= par + 8 },
  ].map((b) => ({ ...b, n: entries.filter(([c]) => b.test(c)).reduce((s, [, v]) => s + v, 0), me: mine !== null && b.test(mine) }));
  const max = Math.max(1, ...buckets.map((b) => b.n));
  return (
    <div className="flex items-end gap-1.5 h-24" aria-label="How many moves everyone needed">
      {buckets.map((b, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <span className="text-[11px] font-bold muted">{b.n || ''}</span>
          <div
            className="w-full rounded-md"
            style={{ height: `${Math.max(4, (b.n / max) * 56)}px`, background: b.me ? 'var(--red)' : i === 0 ? 'var(--green)' : 'var(--line)' }}
          />
          <span className="text-[11px] font-bold" style={{ color: b.me ? 'var(--red)' : 'var(--ink-soft)' }}>
            {b.label}
          </span>
        </div>
      ))}
    </div>
  );
}

const nextTheme = (todayKey: string) => {
  const d = new Date(`${todayKey}T12:00:00Z`);
  return THEMES[THEME_ORDER[(d.getUTCDay() + 1) % 7]!].name;
};

export function Result({ data, puzzle, onReplay, live }: { data: StateResponse; puzzle: Puzzle; onReplay: () => void; live: number }) {
  const r = data.me.result!;
  const [view, setView] = useState<'heat' | 'mine'>('heat');
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const countdown = useCountdown();
  const perfect = r.cost <= puzzle.par;
  const plays = Math.max(data.stats.plays, live);
  const heading = perfect ? 'Perfect route!' : r.stars === 2 ? 'Everyone’s home!' : 'Made it home!';

  const share = async () => {
    if (!data.me.loggedIn) return askLogin();
    setBusy(true);
    try {
      const res = await api.share();
      toast(res.message);
      setShared(true);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not share.');
    } finally {
      setBusy(false);
    }
  };
  const join = async () => {
    try {
      const res = await api.subscribe();
      toast(res.message);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not join.');
    }
  };

  return (
    <div className="fade-in flex flex-col gap-4 pb-6">
      <section className="card overflow-hidden">
        <div className="stripes h-2" />
        <div className="p-4 flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <h2 className="display text-2xl leading-tight">{heading}</h2>
            <p className="mt-1 font-bold">
              {r.cost} moves <span className="muted">· par {puzzle.par}</span>
            </p>
            <p className="text-sm muted mt-0.5">
              {data.stats.rank ? `#${data.stats.rank} of ${plays} drivers` : `${plays} drivers today`}
              {perfect && data.stats.perfectPct ? ` · only ${data.stats.perfectPct}% found par` : ''}
            </p>
            <p className="text-sm font-bold mt-1">{r.tries && r.tries > 1 ? `⛽ Made it on try ${r.tries}` : '⛽ First try!'}</p>
          </div>
          <div className="text-4xl leading-none tracking-tight" aria-label={`${r.stars} of 3 stars`}>
            {[1, 2, 3].map((i) => (
              <span key={i} style={{ color: i <= r.stars ? 'var(--yellow)' : 'var(--line)', textShadow: i <= r.stars ? '0 2px 0 #b88f00' : 'none' }}>
                ★
              </span>
            ))}
          </div>
        </div>
        <div className="px-4 pb-4 flex flex-wrap gap-2">
          {data.me.loggedIn ? (
            <>
              <span className="chip">🔥 {data.me.streak}-day streak</span>
              <span className="chip">🚌 {data.me.title}</span>
              <span className="chip">⭐ {data.me.perfect} perfect</span>
            </>
          ) : (
            <button className="chip" onClick={askLogin}>
              Log in to keep your streak
            </button>
          )}
        </div>
      </section>

      <section className="card p-3">
        <div className="flex items-center justify-between mb-2 px-1">
          <div className="flex gap-1" role="tablist">
            <button role="tab" aria-selected={view === 'heat'} className={`chip ${view === 'heat' ? '' : 'opacity-60'}`} onClick={() => setView('heat')}>
              City routes
            </button>
            <button role="tab" aria-selected={view === 'mine'} className={`chip ${view === 'mine' ? '' : 'opacity-60'}`} onClick={() => setView('mine')}>
              My route
            </button>
          </div>
          <span className="text-xs font-bold flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full" style={{ background: 'var(--green)' }} />
            {plays} finished
          </span>
        </div>
        <div className="mx-auto" style={{ maxWidth: 340 }}>
          <Board puzzle={puzzle} heat={view === 'heat' ? data.stats.heat : null} myRoute={view === 'mine' ? r.route : null} label={view === 'heat' ? 'Where every driver went today' : 'Your route'} />
        </div>
        <p className="text-xs muted text-center mt-2">{view === 'heat' ? 'Warmer streets = more drivers went there.' : 'Your route, start to finish.'}</p>
      </section>

      <section className="card p-4">
        <h3 className="display text-sm mb-3">How the city drove</h3>
        <Histogram hist={data.stats.hist} par={puzzle.par} mine={r.cost} />
        <div className="grid grid-cols-3 gap-2 mt-4 text-center">
          <div>
            <p className="display text-lg leading-none">{data.stats.avgCost || '–'}</p>
            <p className="text-[11px] muted font-bold mt-1">average moves</p>
          </div>
          <div>
            <p className="display text-lg leading-none">{data.stats.firstTryPct}%</p>
            <p className="text-[11px] muted font-bold mt-1">first try</p>
          </div>
          <div>
            <p className="display text-lg leading-none">{data.stats.stalls}</p>
            <p className="text-[11px] muted font-bold mt-1">ran out of fuel</p>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <button className="btn btn-cta" onClick={share} disabled={busy || shared}>
          {shared ? 'Shared ✓' : 'Share my result in the comments'}
        </button>
        <button className="btn btn-ghost" onClick={join}>
          Join the city for tomorrow’s route
        </button>
      </section>

      <section className="card p-4 text-center">
        <p className="text-xs muted font-bold uppercase tracking-wide">Next route in</p>
        <p className="display text-3xl mt-1">{countdown}</p>
        <p className="text-sm muted mt-1">Tomorrow: {nextTheme(data.todayKey)}</p>
      </section>

      {data.stats.top.length > 0 && (
        <section className="card p-4">
          <h3 className="display text-sm mb-2">Top drivers</h3>
          <ol className="flex flex-col gap-1.5">
            {data.stats.top.map((t, i) => (
              <li key={t.name} className="flex items-center gap-2 text-sm">
                <span className="w-5 text-right font-black muted">{i + 1}</span>
                {t.snoovatar ? <img src={t.snoovatar} alt="" className="w-6 h-6 rounded-full object-cover" /> : <span className="w-6 h-6 rounded-full inline-block" style={{ background: 'var(--paper-2)' }} />}
                <span className={`flex-1 truncate ${t.name === data.me.name ? 'font-black' : 'font-semibold'}`}>u/{t.name}</span>
                <span className="font-bold">{t.cost}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <button className="btn btn-soft self-center" onClick={onReplay}>
        Drive it again (practice)
      </button>
    </div>
  );
}
