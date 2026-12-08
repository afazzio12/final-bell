import { isBlockCard } from '../engine/cards';
import { canHeal, canPlace, canStrike, canUse, guardsShowing, poolDice } from '../engine/game';
import type { GameState } from '../engine/types';
import { CalloutView } from './Callout';
import type { Callout } from './callouts';
import { DieView, Icon, SYMBOL_NAME } from './Dice';

export interface DefenceChoice {
  use: Set<number>;
  dump: Set<number>;
  toggle: (hand: number) => void;
}

interface PanelProps {
  game: GameState;
  idx: 0 | 1;
  you: boolean;
  /** who controls this wrestler, shown next to the name */
  label: string;
  onPlace?: (dieId: number) => void;
  onStrike?: (level: number) => void;
  onHeal?: () => void;
  onUse?: (hand: number) => void;
  onDiscard?: (hand: number) => void;
  /** set while choosing a die for a move */
  picking?: boolean;
  onPickDie?: (dieId: number) => void;
  /** a reroll this player has just made: the dice tumble and paid Health flashes */
  reroll?: { paid: boolean; key: number };
  /** a comic callout to show over this board */
  callout?: { c: Callout; key: number };
  /** set while this player is choosing how to defend */
  defence?: DefenceChoice;
}

export function Panel({ game, idx, you, label, onPlace, onStrike, onHeal, onUse, onDiscard, picking, onPickDie, defence, reroll, callout }: PanelProps) {
  const p = game.players[idx];
  const w = p.wrestler;
  const active = game.active === idx && game.phase !== 'over';
  const interactive = you && active && game.phase === 'spend';
  const pct = Math.max(0, (p.health / w.maxHealth) * 100);
  const pool = poolDice(p);
  const power = p.dice.find((d) => d.power)!;
  const hideFaces = !p.rolled || (game.phase === 'roll' && active);
  const healOk = interactive && !picking && canHeal(game);
  const top = w.levels.length;

  return (
    <section
      className={`panel ${active ? 'panel-active' : ''}`}
      style={{ ['--w-color' as string]: w.color, ['--w-accent' as string]: w.accent }}
      aria-label={`${w.name} (${label})`}
    >
      {callout && <CalloutView key={callout.key} c={callout.c} tilt={idx === 0 ? -6 : 5} />}
      <header className="panel-head">
        <div className="avatar" aria-hidden>
          {w.name
            .split(' ')
            .map((x) => x[0])
            .join('')}
        </div>
        <div className="panel-id">
          <div className="panel-name">
            {w.name} <span className="tag">{label}</span>
          </div>
          <div className="panel-style">{w.style}</div>
        </div>
        <div key={reroll?.paid ? reroll.key : 'hp'} className={`health-num ${reroll?.paid ? 'health-paid' : ''}`} aria-label={`Health ${p.health} of ${w.maxHealth}`}>
          <strong>{p.health}</strong>
          <span>/{w.maxHealth}</span>
        </div>
      </header>
      <div className="health-bar" aria-hidden>
        <div className={`health-fill ${pct <= 30 ? 'low' : ''}`} style={{ width: `${pct}%` }} />
      </div>

      {w.trait && (
        <p className="trait">
          <strong>{w.trait.name}:</strong> {w.trait.text}
        </p>
      )}

      <div className="panel-body">
        {/* ---- the mat: levels stacked bottom to top ---- */}
        <div className="mat" aria-label="Mat">
          <div className="mat-head">
            <span>Level</span>
            <span>Strike</span>
          </div>
          {w.levels
            .map((lv, i) => ({ lv, i }))
            .reverse()
            .map(({ lv, i }) => {
              const dieId = p.ladder[i];
              const filled = dieId !== undefined;
              const next = i === p.ladder.length;
              const strikeOk = interactive && !picking && canStrike(game, i);
              const superZone = i + 1 >= w.powerRung;
              return (
                <div key={i} className={`mat-row ${filled ? 'mat-row-on' : ''} ${superZone ? 'mat-row-super' : ''}`}>
                  <span className="mat-num">{i + 1}</span>
                  <div
                    className={`cell ${filled ? 'cell-filled' : ''} ${next ? 'cell-next' : ''}`}
                    aria-label={`Level ${i + 1} needs ${SYMBOL_NAME[lv.climb]}${filled ? ', filled' : ''}`}
                  >
                    {filled ? <DieView die={p.dice[dieId]} small /> : <Icon glyph={lv.climb} />}
                  </div>
                  {strikeOk && onStrike ? (
                    <button
                      type="button"
                      className={`cell cell-strike cell-go die-${lv.strike}`}
                      onClick={() => onStrike(i)}
                      aria-label={`Strike from level ${i + 1} for ${lv.damage + p.boost} with a ${SYMBOL_NAME[lv.strike]} die`}
                    >
                      <Icon glyph={lv.strike} />
                    </button>
                  ) : (
                    <div className={`cell cell-strike ${filled ? 'cell-armed' : ''}`} aria-label={`Strike with ${SYMBOL_NAME[lv.strike]}`}>
                      <Icon glyph={lv.strike} />
                    </div>
                  )}
                  <span className="mat-dmg">
                    <strong>{lv.damage}</strong> dmg
                  </span>
                  {i + 1 === top && <span className="super-tag">Super die</span>}
                </div>
              );
            })}
          {healOk && onHeal ? (
            <button type="button" className="heal heal-go" onClick={onHeal}>
              <Icon glyph={w.heal.sym} /> Recover +{w.heal.amount}
            </button>
          ) : (
            <div className={`heal ${p.ladder.length >= w.heal.level ? 'heal-armed' : ''}`}>
              <Icon glyph={w.heal.sym} /> Level {w.heal.level}+: +{w.heal.amount} Health
            </div>
          )}
        </div>

        {/* ---- dice and held moves ---- */}
        <div className="side">
          <div className="side-label">
            Dice
            {!hideFaces && <span className="chip chip-guard">Guards: {guardsShowing(p)}</span>}
            {p.freeDigs > 0 && <span className="chip">1 free Dig Deep</span>}
            {p.boost > 0 && <span className="chip chip-hot">Next attack +{p.boost}</span>}
            {p.weaken > 0 && <span className="chip chip-hot">Ignores {p.weaken} Guards</span>}
          </div>
          <div key={reroll ? `tray-${reroll.key}` : 'tray'} className={`tray ${reroll ? 'tray-reroll' : ''}`} aria-label="Free dice">
            {pool.length === 0 && <span className="tray-empty">No free dice</span>}
            {pool.map((d) => {
              if (hideFaces) return <div key={d.id} className={`die die-blank ${d.power ? 'die-power' : ''}`} aria-label="Unrolled die" />;
              const spent = d.used;
              const pickable = interactive && picking && !d.used;
              const placeable = interactive && !picking && canPlace(game, d.id);
              return (
                <DieView
                  key={d.id}
                  die={d}
                  glow={placeable || pickable}
                  dim={spent}
                  onClick={pickable && onPickDie ? () => onPickDie(d.id) : placeable && onPlace ? () => onPlace(d.id) : undefined}
                />
              );
            })}
            {power.loc === 'aside' && (
              <div className="die die-power die-locked" aria-label={`Super die, unlocks at level ${w.powerRung}`}>
                <span className="die-name">Super</span>
                <span className="die-name">Lv {w.powerRung}</span>
              </div>
            )}
          </div>

          <div className="side-label">Moves ({p.hand.length}/3)</div>
          <div className="hand">
            {p.hand.length === 0 && <span className="tray-empty">None held</span>}
            {p.hand.map((h, i) => {
              const block = isBlockCard(h.card);
              const usable = interactive && !picking && canUse(game, i);
              const selUse = defence?.use.has(i);
              const selDump = defence?.dump.has(i);
              const canToggle = !!defence && ((h.ready && block) || h.dice.length > 0);
              const holding = h.dice.length > 0 ? ` · holds ${h.dice.length} ${h.dice.length === 1 ? 'die' : 'dice'}` : '';
              const state = (!h.ready ? 'Ready next turn' : block ? 'Ready: on block' : 'Ready') + holding;
              return (
                <div key={h.card.uid} className={`held ${h.ready ? 'held-ready' : ''} ${selUse || selDump ? 'held-sel' : ''}`}>
                  <button
                    type="button"
                    className="held-main"
                    disabled={!(usable || canToggle)}
                    onClick={() => (canToggle ? defence!.toggle(i) : onUse?.(i))}
                  >
                    <span className="held-name">
                      {h.card.owner && <span className="sig">★</span>}
                      {h.card.name}
                    </span>
                    <span className="held-text">{h.card.text}</span>
                    <span className="held-state">
                      {selUse ? 'Using on this block' : selDump ? 'Throwing away for its dice' : usable ? 'Tap to use' : state}
                    </span>
                  </button>
                  {interactive && !picking && onDiscard && (
                    <button type="button" className="held-x" onClick={() => onDiscard(i)} aria-label={`Discard ${h.card.name}`}>
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
