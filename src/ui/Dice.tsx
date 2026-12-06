import type { Die, Face, Sym } from '../engine/types';

type Glyph = Sym | 'wild';

export const SYMBOL_NAME: Record<Glyph, string> = {
  guard: 'Guard',
  strike: 'Strike',
  grapple: 'Grapple',
  aerial: 'Aerial',
  heat: 'Heat',
  wild: 'Wild',
};

export function faceLabel(face: Face): string {
  if (face === 'wild') return 'Wild';
  if (face.endsWith('2')) return `Double ${SYMBOL_NAME[face.slice(0, -1) as Sym]}`;
  return SYMBOL_NAME[face as Sym];
}

function split(face: Face): { glyph: Glyph; double: boolean } {
  if (face === 'wild') return { glyph: 'wild', double: false };
  if (face.endsWith('2')) return { glyph: face.slice(0, -1) as Sym, double: true };
  return { glyph: face as Sym, double: false };
}

export function Icon({ glyph }: { glyph: Glyph }) {
  const common = { viewBox: '0 0 24 24', className: `icon icon-${glyph}`, 'aria-hidden': true } as const;
  switch (glyph) {
    case 'guard':
      return (
        <svg {...common}>
          <path d="M12 2 20 5v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="currentColor" />
        </svg>
      );
    case 'strike':
      return (
        <svg {...common}>
          <path
            d="M12 1l2.6 5.2 5.2-2-2 5.2L23 12l-5.2 2.6 2 5.2-5.2-2L12 23l-2.6-5.2-5.2 2 2-5.2L1 12l5.2-2.6-2-5.2 5.2 2z"
            fill="currentColor"
          />
        </svg>
      );
    case 'grapple':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="3">
          <circle cx="8.5" cy="12" r="5.5" />
          <circle cx="15.5" cy="12" r="5.5" />
        </svg>
      );
    case 'aerial':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12l8-8 8 8" />
          <path d="M4 20l8-8 8 8" />
        </svg>
      );
    case 'heat':
      return (
        <svg {...common}>
          <path
            d="M12.5 1.5c.6 4.2 6 6 6 12.2a6.5 6.5 0 0 1-13 0c0-2.9 1.7-4.6 2.9-6.2.4 2 1.3 3.1 2.5 3.3-.6-3.2-.2-6.4 1.6-9.3z"
            fill="currentColor"
          />
        </svg>
      );
    case 'wild':
      return (
        <svg {...common}>
          <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="currentColor" />
        </svg>
      );
  }
}

interface DieProps {
  die: Die;
  small?: boolean;
  glow?: boolean;
  dim?: boolean;
  onClick?: () => void;
}

export function DieView({ die, small, glow, dim, onClick }: DieProps) {
  const { glyph, double } = split(die.face);
  const cls = ['die', `die-${glyph}`, die.power && 'die-power', small && 'die-small', glow && 'die-glow', dim && 'die-dim']
    .filter(Boolean)
    .join(' ');
  const label = `${die.power ? 'Power die: ' : ''}${faceLabel(die.face)}`;
  const body = (
    <>
      <Icon glyph={glyph} />
      {double && <span className="die-x2">×2</span>}
      {!small && <span className="die-name">{SYMBOL_NAME[glyph]}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} aria-label={`${label}. Place on ladder`}>
      {body}
    </button>
  ) : (
    <div className={cls} role="img" aria-label={label}>
      {body}
    </div>
  );
}
