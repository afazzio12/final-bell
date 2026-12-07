import { useEffect, useRef, useState } from 'react';
import { chooseAction, type Level } from '../engine/ai';
import { isBlockCard, needsDie } from '../engine/cards';
import {
  apply,
  canBuy,
  canDig,
  canHeal,
  canPlace,
  canScout,
  canStrike,
  costFor,
  digCost,
  HAND_LIMIT,
  newGame,
  nextClimb,
  spendable,
} from '../engine/game';
import type { Action, GameState, Wrestler } from '../engine/types';
import { Icon, SYMBOL_NAME } from './Dice';
import { Panel } from './Panel';

const YOU = 0;
const CPU = 1;

function freshGame(you: Wrestler, cpu: Wrestler): GameState {
  const seed = (Date.now() ^ Math.floor(Math.random() * 2 ** 31)) | 0;
  return newGame(you, cpu, seed, Math.random() < 0.5 ? 0 : 1);
}

function toggled(set: Set<number>, i: number): Set<number> {
  const next = new Set(set);
  if (next.has(i)) next.delete(i);
  else next.add(i);
  return next;
}

interface MatchProps {
  you: Wrestler;
  cpu: Wrestler;
  level: Level;
  onQuit: () => void;
  onRules: () => void;
}

export function Match({ you, cpu, level, onQuit, onRules }: MatchProps) {
  const [game, setGame] = useState<GameState>(() => freshGame(you, cpu));
  const [pull, setPull] = useState(0);
  const [useSel, setUseSel] = useState<Set<number>>(new Set());
  const [dumpSel, setDumpSel] = useState<Set<number>>(new Set());
  /** hand index of a move waiting for a die to be chosen */
  const [picking, setPicking] = useState<number | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const act = (a: Action) => setGame((g) => apply(g, a));

  const yourMove =
    game.phase !== 'over' &&
    ((game.active === YOU && game.phase !== 'defend') || (game.active === CPU && game.phase === 'defend'));
  const cpuMove = game.phase !== 'over' && !yourMove;

  // The computer takes one step at a time so each move can be followed.
  useEffect(() => {
    if (!cpuMove) return;
    const delay = game.phase === 'roll' ? 900 : game.phase === 'defend' ? 1000 : 750;
    const t = setTimeout(() => setGame((g) => apply(g, chooseAction(g, level))), delay);
    return () => clearTimeout(t);
  }, [game, cpuMove, level]);

  useEffect(() => {
    setPull(0);
    setUseSel(new Set());
    setDumpSel(new Set());
    setPicking(null);
  }, [game.phase, game.turn]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [game.log.length]);

  const me = game.players[YOU];
  const opp = game.players[CPU];
  const myTurn = game.active === YOU;
  const spending = myTurn && game.phase === 'spend';
  const defending = game.active === CPU && game.phase === 'defend';

  const strikeReady = spending && me.wrestler.levels.some((_, i) => canStrike(game, i));
  const healReady = spending && canHeal(game);

  let status: string;
  if (game.phase === 'over') {
    status = game.winner === YOU ? 'You win by knockout!' : `${opp.wrestler.name} wins by knockout.`;
  } else if (picking !== null) {
    status = `${me.hand[picking]?.card.name}: tap one of your unspent dice.`;
  } else if (defending) {
    const preview = apply(game, { type: 'block', pull, use: [...useSel], dump: [...dumpSel] }).lastBlock!;
    const ignored = game.pending!.weaken > 0 ? ` (${game.pending!.weaken} of your Guards are ignored)` : '';
    status = `${opp.wrestler.name} attacks for ${game.pending!.damage}. Your Guards block ${preview.blocked}${ignored}: you take ${preview.taken}.`;
  } else if (myTurn && game.phase === 'roll') {
    status = 'Your turn. Roll your dice.';
  } else if (spending) {
    const placeable = spendable(me).some((d) => canPlace(game, d.id));
    const need = nextClimb(me);
    const extra = strikeReady ? ' Or tap a glowing strike space to attack.' : healReady ? ' Or recover Health.' : '';
    if (placeable) status = `Tap a glowing die to climb your mat.${extra}`;
    else if (strikeReady) status = 'Tap a glowing strike space to attack, set up a move, or end your turn.';
    else if (need) status = `Level ${me.ladder.length + 1} needs ${SYMBOL_NAME[need]}. Dig Deep to reroll, set up a move, or end your turn.`;
    else status = 'Mat full. Roll the strike symbol for a level to attack from it.';
  } else if (game.phase === 'defend') {
    status = `You attack for ${game.pending!.damage}. ${opp.wrestler.name} is defending.`;
  } else {
    status = `${opp.wrestler.name} is taking a turn.`;
  }

  const cost = spending ? digCost(game) : 0;

  const useCard = (hand: number) => {
    if (needsDie(me.hand[hand].card)) setPicking(hand);
    else act({ type: 'use', hand });
  };

  return (
    <div className="match">
      <header className="topbar">
        <h1>Final Bell</h1>
        <span className="level-tag">{level[0].toUpperCase() + level.slice(1)} opponent</span>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ghost" onClick={onRules}>
            Rules
          </button>
          <button type="button" className="btn btn-ghost" onClick={onQuit}>
            Quit
          </button>
        </div>
      </header>

      <div className="board">
        <div className="mats">
          <Panel game={game} idx={CPU} you={false} />

          <section className="market" aria-label="Move market">
            <div className="market-head">
              <h2>Moves on offer</h2>
              <button type="button" className="btn btn-small" disabled={!spending || picking !== null || !canScout(game)} onClick={() => act({ type: 'scout' })}>
                Refresh (−1 Health)
              </button>
            </div>
            <div className="market-row">
              {game.market.map((c, slot) => {
                if (!c) return <div key={slot} className="mcard mcard-empty">Taken</div>;
                const ok = spending && picking === null && canBuy(game, slot);
                const dice = costFor(me, c);
                const sigOwner = c.owner ? game.players.find((p) => p.wrestler.id === c.owner)?.wrestler : undefined;
                const mine = c.owner === me.wrestler.id;
                return (
                  <button
                    key={c.uid}
                    type="button"
                    className={`mcard ${ok ? 'mcard-ok' : ''} ${c.owner ? 'mcard-sig' : ''}`}
                    style={sigOwner ? { ['--w-color' as string]: sigOwner.color } : undefined}
                    disabled={!ok}
                    onClick={() => act({ type: 'buy', slot })}
                  >
                    <span className="mcard-name">
                      {c.owner && <span className="sig">★</span>}
                      {c.name}
                    </span>
                    <span className="mcard-cost" aria-label={c.healthCost > 0 ? `Costs ${c.healthCost} Health` : `Costs ${dice.map((d) => SYMBOL_NAME[d]).join(' and ')}`}>
                      {c.healthCost > 0 ? (
                        <span className="hp-cost">−{c.healthCost} Health</span>
                      ) : (
                        dice.map((d, i) => (
                          <span key={i} className={`mini die-${d}`}>
                            <Icon glyph={d} />
                          </span>
                        ))
                      )}
                    </span>
                    <span className="mcard-text">{c.text}</span>
                    {sigOwner && <span className="mcard-owner">{mine ? 'Your signature: half price' : `${sigOwner.name}'s signature`}</span>}
                  </button>
                );
              })}
            </div>
            {spending && me.hand.length >= HAND_LIMIT && <p className="market-note">You hold 3 moves. Use or discard one to take another.</p>}
          </section>

          <Panel
            game={game}
            idx={YOU}
            you
            onPlace={(die) => act({ type: 'place', die })}
            onStrike={(level) => act({ type: 'strike', level })}
            onHeal={() => act({ type: 'heal' })}
            onUse={useCard}
            onDiscard={(hand) => act({ type: 'discard', hand })}
            picking={picking !== null}
            onPickDie={(die) => {
              if (picking === null) return;
              act({ type: 'use', hand: picking, die });
              setPicking(null);
            }}
            defence={
              defending
                ? {
                    use: useSel,
                    dump: dumpSel,
                    toggle: (i) =>
                      me.hand[i].ready && isBlockCard(me.hand[i].card) ? setUseSel(toggled(useSel, i)) : setDumpSel(toggled(dumpSel, i)),
                  }
                : undefined
            }
          />
        </div>

        <aside className="log" ref={logRef} aria-label="Play by play" aria-live="polite">
          {game.log.slice(-40).map((l, i) => (
            <p key={game.log.length - Math.min(40, game.log.length) + i} className={`log-${l.kind}`}>
              {l.text}
            </p>
          ))}
        </aside>
      </div>

      <footer className="actionbar">
        <p className={`status ${game.phase === 'over' ? 'status-end' : ''}`} role="status">
          {status}
        </p>
        <div className="actions">
          {game.phase === 'over' && (
            <>
              <button type="button" className="btn btn-primary" onClick={() => setGame(freshGame(you, cpu))}>
                Rematch
              </button>
              <button type="button" className="btn" onClick={onQuit}>
                Change wrestler
              </button>
            </>
          )}

          {myTurn && game.phase === 'roll' && (
            <button type="button" className="btn btn-primary" onClick={() => act({ type: 'roll' })}>
              Roll dice
            </button>
          )}

          {spending && picking !== null && (
            <button type="button" className="btn" onClick={() => setPicking(null)}>
              Cancel
            </button>
          )}

          {spending && picking === null && (
            <>
              <button type="button" className="btn" disabled={!canDig(game)} onClick={() => act({ type: 'dig' })}>
                Dig Deep ({cost === 0 ? 'free' : `−${cost} Health`})
              </button>
              <button type="button" className="btn btn-primary" onClick={() => act({ type: 'end' })}>
                End turn
              </button>
            </>
          )}

          {defending && (
            <>
              {me.ladder.length > 0 && (
                <div className="stepper" role="group" aria-label="Dice to pull off your mat">
                  <button type="button" className="btn" disabled={pull === 0} onClick={() => setPull(pull - 1)} aria-label="Pull one fewer">
                    −
                  </button>
                  <span>Pull {pull} off your mat</span>
                  <button
                    type="button"
                    className="btn"
                    disabled={pull >= me.ladder.length}
                    onClick={() => setPull(pull + 1)}
                    aria-label="Pull one more"
                  >
                    +
                  </button>
                </div>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => act({ type: 'block', pull, use: [...useSel], dump: [...dumpSel] })}
              >
                {me.ladder.length > 0 || me.hand.length > 0 ? 'Confirm block' : 'Take the hit'}
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
