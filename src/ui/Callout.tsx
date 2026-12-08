import { useEffect, useRef } from 'react';
import type { Callout } from './callouts';

const FILL: Record<Callout['color'], { bg: string; ink: string }> = {
  attack: { bg: '#f2c230', ink: '#ff4d3d' },
  block: { bg: '#7fb2ff', ink: '#ffffff' },
  reroll: { bg: '#c79bff', ink: '#ffffff' },
  recover: { bg: '#3fbf7f', ink: '#ffffff' },
  signature: { bg: '#f2c230', ink: '#ffffff' },
  move: { bg: '#ff9440', ink: '#ffffff' },
  ko: { bg: '#ff4d3d', ink: '#f2c230' },
  super: { bg: '#3fd0c0', ink: '#ffffff' },
  loss: { bg: '#e5534b', ink: '#ffffff' },
};

const BURST =
  '110,6 126,40 156,16 154,54 196,44 170,74 212,92 172,104 198,138 156,128 158,170 126,142 110,180 94,142 62,170 64,128 22,138 48,104 8,92 50,74 24,44 66,54 64,16 94,40';
const SLAB = '10,54 210,36 214,136 6,150';

/** biggest lettering that fits `width` units for this many characters (the comic face is narrow) */
const fit = (text: string, width: number, max: number) => Math.max(13, Math.min(max, Math.floor(width / (text.length * 0.46))));

/** A comic-book panel that pops over a wrestler's board to say what just happened. Decoration only: the play-by-play says the same in words. */
export function CalloutView({ c, tilt }: { c: Callout; tilt: number }) {
  const ref = useRef<HTMLDivElement>(null);
  // bring the board into view if it is scrolled off screen, so the callout is not missed
  useEffect(() => {
    ref.current?.parentElement?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);
  const { bg, ink } = FILL[c.color];
  const burst = c.shape === 'burst';
  const points = burst ? BURST : SLAB;
  const room = burst ? 128 : 184;
  const words = burst && c.big.length > 9 && c.big.includes(' ') ? c.big.split(' ') : [c.big];
  const bigSize = Math.min(...words.map((w) => fit(w, room, c.sub ? (burst ? 44 : 38) : 64)));
  const subSize = c.sub ? fit(c.sub, room + 10, 18) : 0;
  const block = words.length * bigSize * 0.95 + (c.sub ? subSize + 6 : 0);
  let y = 95 - block / 2 + bigSize * 0.82 + (c.top ? 6 : 0);
  return (
    <div ref={ref} className={`callout ${c.stay ? 'callout-stay' : ''}`} aria-hidden>
      <svg viewBox="0 0 220 190" className="callout-art">
        <defs>
          <pattern id="callout-dots" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
            <circle cx="2" cy="2" r="1.5" fill="#10131c" opacity="0.22" />
          </pattern>
        </defs>
        <g transform={`rotate(${tilt} 110 95)`}>
          <polygon points={points} fill="#10131c" transform="translate(6,7)" />
          <polygon points={points} fill={bg} stroke="#10131c" strokeWidth="4" strokeLinejoin="round" />
          <polygon points={points} fill="url(#callout-dots)" />
          {c.top && (
            <text className="callout-sub" x="110" y={y - bigSize * 0.82 - 4} textAnchor="middle" fontSize="13">
              {c.top}
            </text>
          )}
          {words.map((w, i) => {
            const line = (
              <text key={i} className="callout-big" x="110" y={y} textAnchor="middle" fontSize={bigSize} fill={ink}>
                {w}
              </text>
            );
            y += bigSize * 0.95;
            return line;
          })}
          {c.sub && (
            <text className="callout-sub" x="110" y={y - bigSize * 0.95 + subSize + 8} textAnchor="middle" fontSize={subSize}>
              {c.sub}
            </text>
          )}
        </g>
      </svg>
    </div>
  );
}
