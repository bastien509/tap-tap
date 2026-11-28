import { useMemo, useRef, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { ARROWS, hashString, isRoad, type PlayState, type Puzzle } from '../../shared/engine';
import { RIDER_COLORS, RIDER_SYMBOLS as SYMBOLS } from '../../shared/api';
import type { Place } from '../../shared/story';
const ROOFS = ['#0FA3B1', '#FF6B4A', '#F5C518', '#14A05A', '#2F6FED', '#E8578C', '#F28C28'];
const SKIN = ['#8D5524', '#6B3F1D', '#C68642', '#A0632F'];
const C = 100;

export type Pop = { id: number; cell: number; color: string };

type Props = {
  puzzle: Puzzle;
  state?: PlayState | undefined;
  trail?: number[] | undefined;
  dir?: number | undefined;
  heat?: Record<string, number> | null | undefined;
  myRoute?: number[] | null | undefined;
  pops?: Pop[] | undefined;
  shake?: number | undefined;
  hint?: number | null | undefined;
  onCell?: ((cell: number, dragging: boolean) => void) | undefined;
  className?: string | undefined;
  label?: string | undefined;
  editor?: boolean | undefined;
  places?: Place[] | undefined;
  /** Show the day's weather / festival layer. */
  weather?: boolean | undefined;
};

const cx = (p: Puzzle, c: number) => (c % p.w) * C + C / 2;
const cy = (p: Puzzle, c: number) => Math.floor(c / p.w) * C + C / 2;

function PersonShape({ color, sym, skin }: { color: string; sym: string; skin: string }) {
  return (
    <g>
      <ellipse cx={0} cy={22} rx={18} ry={6} fill="rgba(0,0,0,0.18)" />
      <rect x={-15} y={-6} width={30} height={28} rx={12} fill={color} stroke="#fff" strokeWidth={3} />
      <circle cx={0} cy={-16} r={11} fill={skin} stroke="#fff" strokeWidth={3} />
      <text x={0} y={14} textAnchor="middle" fontSize={15} fill="#fff" fontWeight={900}>
        {sym}
      </text>
    </g>
  );
}

function Bus({ riders, cap }: { riders: number[]; cap: number }) {
  // Top-down tap-tap: painted body, dark windshield at the front (up), roof rack with seats.
  const seatW = 52 / Math.max(cap, 1);
  return (
    <g>
      <rect x={-31} y={-40} width={62} height={84} rx={14} fill="rgba(0,0,0,0.22)" transform="translate(4 6)" />
      <rect x={-31} y={-42} width={62} height={84} rx={14} fill="#F5C518" stroke="#1b1b1f" strokeWidth={4} />
      <rect x={-31} y={-10} width={62} height={10} fill="#D21034" />
      <rect x={-31} y={0} width={62} height={8} fill="#00209F" />
      <rect x={-24} y={-38} width={48} height={16} rx={6} fill="#1b1b1f" />
      <rect x={-20} y={-35} width={16} height={6} rx={3} fill="#5fd3dc" opacity={0.8} />
      <circle cx={-24} cy={-44} r={5} fill="#fff7c2" stroke="#1b1b1f" strokeWidth={2} />
      <circle cx={24} cy={-44} r={5} fill="#fff7c2" stroke="#1b1b1f" strokeWidth={2} />
      <rect x={-28} y={12} width={56} height={26} rx={6} fill="#14A05A" stroke="#1b1b1f" strokeWidth={3} />
      {Array.from({ length: cap }, (_, i) => {
        const col = riders[i];
        const x = -26 + i * seatW + seatW / 2;
        return (
          <g key={i}>
            <circle cx={x} cy={25} r={Math.min(9, seatW / 2 - 2)} fill={col === undefined ? '#0d5c34' : RIDER_COLORS[col]} stroke="#fff" strokeWidth={col === undefined ? 0 : 2.5} />
          </g>
        );
      })}
    </g>
  );
}

export function Board({ puzzle: p, state, trail, dir = 0, heat, myRoute, pops, shake, hint, onCell, className, label, editor, places, weather }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ on: boolean; last: number }>({ on: false, last: -1 });
  const W = p.w * C, H = p.h * C;

  const cellAt = (e: RPointerEvent): number => {
    const svg = svgRef.current;
    if (!svg) return -1;
    const r = svg.getBoundingClientRect();
    // The viewBox has a 6-unit margin around the W x H city.
    const x = Math.floor((((e.clientX - r.left) / r.width) * (W + 12) - 6) / C);
    const y = Math.floor((((e.clientY - r.top) / r.height) * (H + 12) - 6) / C);
    if (x < 0 || y < 0 || x >= p.w || y >= p.h) return -1;
    return y * p.w + x;
  };

  const city = useMemo(() => {
    const out: ReactNode[] = [];
    for (let c = 0; c < p.grid.length; c++) {
      if (!isRoad(p.grid[c])) continue;
      const x = (c % p.w) * C, y = Math.floor(c / p.w) * C;
      out.push(<rect key={`r${c}`} x={x - 0.5} y={y - 0.5} width={C + 1} height={C + 1} fill="var(--road)" />);
      out.push(<circle key={`rd${c}`} cx={x + 50} cy={y + 50} r={3} fill="var(--road-paint)" opacity={0.7} />);
    }
    // Paint and features on top of the street layer.
    for (let c = 0; c < p.grid.length; c++) {
      const ch = p.grid[c]!;
      const x = (c % p.w) * C, y = Math.floor(c / p.w) * C;
      const h = hashString(`${p.key}:${c}`);
      if (ch === '~') {
        out.push(
          <g key={`m${c}`} aria-label="mud">
            <ellipse cx={x + 50} cy={y + 52} rx={32} ry={22} fill="var(--mud)" opacity={0.85} />
            <ellipse cx={x + 38} cy={y + 46} rx={10} ry={6} fill="#c79a66" opacity={0.6} />
            <circle cx={x + 68} cy={y + 64} r={5} fill="var(--mud)" />
            <text x={x + 50} y={y + 60} textAnchor="middle" fontSize={22} fontWeight={900} fill="#fff">
              ×2
            </text>
          </g>
        );
      } else if (ARROWS.includes(ch)) {
        const d = ARROWS.indexOf(ch);
        out.push(
          <g key={`a${c}`} transform={`translate(${x + 50} ${y + 50}) rotate(${d * 90})`}>
            <path d="M0 -30 L20 -6 L8 -6 L8 26 L-8 26 L-8 -6 L-20 -6 Z" fill="var(--road-paint)" stroke="var(--road-edge)" strokeWidth={3} strokeLinejoin="round" />
          </g>
        );
      } else if (ch === '#') {
        // Painted house with a corrugated tin roof (ridges run one way or the other).
        const roof = ROOFS[h % ROOFS.length]!;
        const vertical = (h >> 3) % 2 === 0;
        const ridges = [];
        for (let i = 1; i < 7; i++) {
          const o = 8 + i * 11;
          ridges.push(
            vertical ? (
              <line key={i} x1={x + o} y1={y + 12} x2={x + o} y2={y + 82} stroke="#000" strokeOpacity={0.14} strokeWidth={3} />
            ) : (
              <line key={i} x1={x + 12} y1={y + o} x2={x + 82} y2={y + o} stroke="#000" strokeOpacity={0.14} strokeWidth={3} />
            )
          );
        }
        out.push(
          <g key={`h${c}`}>
            <rect x={x + 13} y={y + 15} width={76} height={76} rx={9} fill="var(--block-shadow)" />
            <rect x={x + 9} y={y + 9} width={76} height={76} rx={9} fill={roof} />
            {ridges}
            <rect x={x + 9} y={y + 9} width={76} height={76} rx={9} fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={3} />
            {h % 4 === 0 && <rect x={x + 58} y={y + 20} width={16} height={12} rx={2} fill="#fff7c2" stroke="#1b1b1f" strokeOpacity={0.4} strokeWidth={2} />}
          </g>
        );
      } else if (ch === 'T') {
        out.push(
          <g key={`t${c}`}>
            <rect x={x + 8} y={y + 8} width={84} height={84} rx={16} fill="#5bbf6a" opacity={0.55} />
            {[
              [34, 36, 18],
              [64, 62, 22],
            ].map(([px, py, r], i) => (
              <g key={i} transform={`translate(${x + px!} ${y + py!})`}>
                {[0, 60, 120, 180, 240, 300].map((a) => (
                  <ellipse key={a} cx={0} cy={-r! / 2} rx={r! / 4} ry={r! / 2} fill="#14A05A" transform={`rotate(${a + (h % 40)})`} />
                ))}
                <circle r={4} fill="#7a4b1e" />
              </g>
            ))}
          </g>
        );
      } else if (ch === 'M') {
        const a = h % 2 === 0 ? '#D21034' : '#00209F';
        out.push(
          <g key={`s${c}`}>
            <rect x={x + 12} y={y + 14} width={78} height={78} rx={8} fill="var(--block-shadow)" />
            <rect x={x + 8} y={y + 8} width={78} height={78} rx={8} fill="#fff" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect key={i} x={x + 8 + i * 13} y={y + 8} width={6.5} height={78} fill={a} opacity={0.9} />
            ))}
            {[0, 1, 2].map((i) => (
              <circle key={i} cx={x + 26 + i * 20} cy={y + 76} r={6} fill={['#F5C518', '#FF6B4A', '#14A05A'][(h + i) % 3]} stroke="#fff" strokeWidth={2} />
            ))}
          </g>
        );
      }
    }
    return out;
  }, [p]);

  const ridersOnBoard = state ? state.riders.map((r, i) => (r === 1 ? p.riders[i]!.c : -1)).filter((c) => c >= 0) : [];
  const busCell = state?.pos ?? p.depot;
  const heatMax = heat ? Math.max(1, ...Object.values(heat)) : 1;

  return (
    <svg
      ref={svgRef}
      viewBox={`-6 -6 ${W + 12} ${H + 12}`}
      className={className}
      role="img"
      aria-label={label ?? 'City map'}
      style={{ touchAction: onCell ? 'none' : 'auto', display: 'block', width: '100%', height: '100%' }}
      onPointerDown={(e) => {
        if (!onCell) return;
        const c = cellAt(e);
        if (c < 0) return;
        (e.target as Element).releasePointerCapture?.(e.pointerId);
        drag.current = { on: true, last: c };
        onCell(c, false);
      }}
      onPointerMove={(e) => {
        if (!onCell || !drag.current.on || e.buttons === 0) return;
        const c = cellAt(e);
        if (c < 0 || c === drag.current.last) return;
        drag.current.last = c;
        onCell(c, true);
      }}
      onPointerUp={() => (drag.current.on = false)}
      onPointerLeave={() => (drag.current.on = false)}
    >
      <rect x={-6} y={-6} width={W + 12} height={H + 12} rx={26} fill="var(--paper-2)" />
      {city}

      {/* Garage */}
      <g transform={`translate(${cx(p, p.depot)} ${cy(p, p.depot)})`}>
        <rect x={-38} y={-38} width={76} height={76} rx={14} fill="none" stroke="var(--ink)" strokeWidth={4} strokeDasharray="10 7" />
        <text y={34} textAnchor="middle" fontSize={15} className="display" fill="var(--ink)">
          GARAJ
        </text>
      </g>

      {/* Heat map of everyone's routes */}
      {heat &&
        Object.entries(heat).map(([k, n]) => {
          const c = Number(k);
          const t = n / heatMax;
          return <rect key={`heat${k}`} x={(c % p.w) * C + 14} y={Math.floor(c / p.w) * C + 14} width={72} height={72} rx={16} fill="#FF6B4A" opacity={0.12 + t * 0.6} />;
        })}

      {/* Stops */}
      {p.stops.map((s, col) => (
        <g key={`stop${col}`} transform={`translate(${cx(p, s)} ${cy(p, s)})`} aria-label={`stop ${col}`}>
          <circle r={34} fill={RIDER_COLORS[col]} opacity={0.18} />
          <circle r={34} fill="none" stroke={RIDER_COLORS[col]} strokeWidth={5} strokeDasharray="8 6" />
          <rect x={-3} y={-6} width={6} height={30} rx={3} fill="var(--ink)" />
          <circle cy={-14} r={17} fill={RIDER_COLORS[col]} stroke="#fff" strokeWidth={4} />
          <text y={-8} textAnchor="middle" fontSize={17} fill="#fff" fontWeight={900}>
            {SYMBOLS[col]}
          </text>
          {places?.[col] && (
            <g transform="translate(0 30)">
              <rect x={-Math.min(46, places[col]!.sign.length * 5.6 + 8)} y={-9} width={Math.min(92, places[col]!.sign.length * 11.2 + 16)} height={18} rx={5} fill="#fff" stroke={RIDER_COLORS[col]} strokeWidth={2.5} />
              <text y={5} textAnchor="middle" fontSize={places[col]!.sign.length > 8 ? 10 : 12} className="display" fill="#1b1b1f">
                {places[col]!.sign}
              </text>
            </g>
          )}
        </g>
      ))}

      {/* Route trail */}
      {trail && trail.length > 1 && (
        <polyline
          points={trail.map((c) => `${cx(p, c)},${cy(p, c)}`).join(' ')}
          fill="none"
          stroke="var(--teal)"
          strokeWidth={9}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="2 16"
          opacity={0.85}
        />
      )}
      {myRoute && myRoute.length > 0 && (
        <polyline
          points={[p.depot, ...myRoute].map((c) => `${cx(p, c)},${cy(p, c)}`).join(' ')}
          fill="none"
          stroke="var(--blue)"
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.9}
        />
      )}

      {/* Waiting riders */}
      {p.riders.map((r, i) => {
        const st = state ? state.riders[i] : 0;
        if (st !== 0) return null;
        return (
          <g key={`rider${i}`} transform={`translate(${cx(p, r.at)} ${cy(p, r.at)})`}>
            <g className={editor ? undefined : 'rider-wait'} style={{ animationDelay: `${(i % 4) * 0.25}s` }}>
              <PersonShape color={RIDER_COLORS[r.c]!} sym={SYMBOLS[r.c]!} skin={SKIN[i % SKIN.length]!} />
            </g>
          </g>
        );
      })}

      {/* Hint ring */}
      {hint !== null && hint !== undefined && hint >= 0 && (
        <circle cx={cx(p, hint)} cy={cy(p, hint)} r={40} fill="none" stroke="var(--teal)" strokeWidth={6} strokeDasharray="6 8">
          <animate attributeName="r" values="34;44;34" dur="1.4s" repeatCount="indefinite" />
        </circle>
      )}

      {/* The tap-tap */}
      {!editor && (
        <g className="bus" style={{ transform: `translate(${cx(p, busCell)}px, ${cy(p, busCell)}px)` }}>
          <g key={shake} className={shake ? 'bus-shake' : undefined}>
            <g transform={`rotate(${dir * 90})`}>
              <Bus riders={ridersOnBoard} cap={p.cap} />
            </g>
          </g>
        </g>
      )}

      {weather && p.theme === 'thu' && (
        <g pointerEvents="none" aria-hidden opacity={0.35}>
          {Array.from({ length: 26 }, (_, i) => {
            const x = ((i * 137) % (W + 80)) - 40, y = ((i * 89) % H);
            return <line key={i} className="rain" x1={x} y1={y} x2={x - 14} y2={y + 34} stroke="#5fa8d3" strokeWidth={4} strokeLinecap="round" style={{ animationDelay: `${(i % 7) * 0.13}s` }} />;
          })}
        </g>
      )}
      {weather && (p.theme === 'fri' || p.theme === 'community') && (
        <g pointerEvents="none" aria-hidden>
          <path d={`M0 -2 Q ${W / 2} 26 ${W} -2`} fill="none" stroke="var(--ink)" strokeWidth={2} opacity={0.5} />
          {Array.from({ length: Math.floor(W / 40) }, (_, i) => {
            const x = 20 + i * 40, t = x / W, y = -2 + 4 * 28 * t * (1 - t) * 0.5 * 2 / 2;
            return <path key={i} d={`M${x - 11} ${y} L${x + 11} ${y} L${x} ${y + 22} Z`} fill={['#D21034', '#F5C518', '#00209F', '#14A05A', '#FF6B4A'][i % 5]} />;
          })}
        </g>
      )}
      {pops?.map((pp) => (
        <circle key={pp.id} className="pop" cx={cx(p, pp.cell)} cy={cy(p, pp.cell)} r={24} fill="none" stroke={pp.color} strokeWidth={8} />
      ))}
    </svg>
  );
}
