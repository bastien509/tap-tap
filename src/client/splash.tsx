import './index.css';

import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Board } from './components/Board';
import { fuelFor, THEMES } from '../shared/engine';
import { storyFor } from '../shared/story';
import type { StateResponse } from '../shared/api';
import { api } from './lib/api';
import { context, expand } from './lib/platform';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="h-full flex flex-col overflow-hidden select-none">
      <div className="stripes h-2 shrink-0" />
      <div className="flex-1 min-h-0 flex flex-col items-center px-4 pt-3 pb-4 gap-3 max-w-[480px] w-full mx-auto">{children}</div>
    </div>
  );
}

function EditorSplash() {
  return (
    <Shell>
      <h1 className="display text-3xl text-center leading-none mt-2">
        BUILD A <span style={{ color: 'var(--red)' }}>ROUTE</span>
      </h1>
      <p className="text-center font-semibold muted max-w-[320px]">
        Draw your own neighbourhood, place riders and stops, and post it. The most upvoted route of the week becomes <b>Community Sunday</b> for everyone.
      </p>
      <div className="flex-1 min-h-0 w-full flex items-center justify-center">
        <div className="text-7xl" aria-hidden>
          🛠️🚌
        </div>
      </div>
      <button className="btn btn-cta w-full max-w-[320px] text-lg" onClick={(e) => expand(e.nativeEvent, 'editor', 'Route builder')}>
        Open the builder
      </button>
    </Shell>
  );
}

export const Splash = () => {
  const [d, setD] = useState<StateResponse | null>(null);
  const [err, setErr] = useState(false);
  const isEditor = context().postData?.mode === 'editor' || new URLSearchParams(location.search).get('mode') === 'editor';

  useEffect(() => {
    if (isEditor) return;
    api.state().then(setD, () => setErr(true));
  }, [isEditor]);

  if (isEditor) return <EditorSplash />;

  if (!d) {
    return (
      <Shell>
        <h1 className="display text-4xl text-center leading-none mt-6">
          TAP-<span style={{ color: 'var(--red)' }}>TAP</span>
        </h1>
        <p className="font-semibold muted">{err ? 'The city is busy. Pull to refresh.' : 'Warming up the engine…'}</p>
      </Shell>
    );
  }

  const p = d.puzzle;
  const day = DAYS[new Date(`${p.key.startsWith('c-') ? d.todayKey : p.key}T12:00:00Z`).getUTCDay()];
  const themeName = p.theme === 'community' ? `“${p.title}” by u/${p.author}` : THEMES[p.theme].name;
  const done = d.me.result;
  const story = storyFor(p);

  return (
    <Shell>
      <div className="w-full flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="display text-3xl leading-none">
            TAP-<span style={{ color: 'var(--red)' }}>TAP</span>
            {p.theme !== 'community' && <span className="text-lg align-top ml-1 muted">#{p.num}</span>}
          </h1>
          <p className="text-sm font-bold mt-1 truncate">
            {p.theme === 'community' ? 'Community route' : day} · <span style={{ color: 'var(--accent)' }}>{themeName}</span>
          </p>
        </div>
        {d.me.streak > 0 && (
          <span className="chip shrink-0" title="Your streak">
            🔥 {d.me.streak}
          </span>
        )}
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center">
        <div className="h-full aspect-square max-w-full">
          <Board
            puzzle={p}
            places={story.places}
            weather
            heat={done ? d.stats.heat : null}
            myRoute={null}
            label={done ? 'Where every driver went today' : `Today's city: ${p.riders.length} riders, ${p.cap} seats, par ${p.par}`}
          />
        </div>
      </div>

      <div className="w-full flex items-center justify-center flex-wrap gap-x-2 text-xs font-bold muted">
        <span>🧍 {p.riders.length} riders</span>
        <span>·</span>
        <span>💺 {p.cap} seats</span>
        <span>·</span>
        <span>⛽ {fuelFor(p.par)}</span>
        <span>·</span>
        <span>🎯 par {p.par}</span>
      </div>
      <p className="w-full text-center text-sm font-bold -mt-1" style={{ color: 'var(--accent)' }}>
        {d.stats.plays > 0
          ? `🚌 ${d.stats.plays} drivers today · ${d.stats.perfectPct}% found par${d.stats.stalls ? ` · ⛽ ${d.stats.stalls} ran dry` : ''}`
          : 'Be the first driver on the road today!'}
      </p>

      <button className="btn btn-cta w-full max-w-[340px] text-lg shrink-0" onClick={(e) => expand(e.nativeEvent, 'game', `Tap-Tap #${p.num}`)}>
        {done ? `You: ${done.cost} moves ${'★'.repeat(done.stars)} · See the city` : d.isToday || p.theme === 'community' ? 'Start driving' : 'Drive this route'}
      </button>
    </Shell>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
