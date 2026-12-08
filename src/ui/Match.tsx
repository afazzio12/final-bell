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
  blockDice,
  guardOdds,
  HAND_LIMIT,
  newGame,
  nextClimb,
  spendable,
} from '../engine/game';
import type { Action, GameState, Wrestler } from '../engine/types';
import { Icon, SYMBOL_NAME } from './Dice';
import { calloutsFor, type Callouts } from './callouts';
import { Panel } from './Panel';
import { addResult, saveMatch } from './storage';

/** how long a callout is on screen, matching its CSS animation */
const CALLOUT_MS = 1500;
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
  /** the computer's level, or null for two players sharing the device */
  level: Level | null;
  /** a saved match to carry on with */
  resume?: GameState;
  onQuit: () => void;
  onRules: () => void;
}

export function Match({ you, cpu, level, resume, onQuit, onRules }: MatchProps) {
  const [game, setGame] = useState<GameState>(() => resume ?? freshGame(you, cpu));
  const [pull, setPull] = useState(0);
  const [useSel, setUseSel] = useState<Set<number>>(new Set());
  const [dumpSel, setDumpSel] = useState<Set<number>>(new Set());
  /** hand index of a move waiting for a die to be chosen */
  const [picking, setPicking] = useState<number | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const twoP = level === null;
  /** two players: who has confirmed they are holding the device */
  const [holder, setHolder] = useState<number | null>(null);

  /** a reroll that has just happened: that wrestler's dice tumble */
  const [reroll, setReroll] = useState<{ who: number; paid: boolean; key: number } | null>(null);
  /** comic callouts over the boards for the action that has just happened */
  const [callouts, setCallouts] = useState<{ c: Callouts; key: number } | null>(null);
  useEffect(() => {
    if (!reroll) return;
    const t = setTimeout(() => setReroll(null), 2200);
    return () => clearTimeout(t);
  }, [reroll]);
  useEffect(() => {
    if (!callouts) return;
    // the knockout stays; everything else clears once its animation has played
    const t = setTimeout(() => {
      const stay = Object.fromEntries(Object.entries(callouts.c).filter(([, c]) => c.stay)) as Callouts;
      setCallouts(Object.keys(stay).length ? (Object.keys(stay).length === Object.keys(callouts.c).length ? callouts : { c: stay, key: callouts.key }) : null);
    }, CALLOUT_MS);
    return () => clearTimeout(t);
  }, [callouts]);

  const act = (a: Action) => {
    const next = apply(game, a);
    const p = game.players[game.active];
    const key = Date.now();
    if (a.type === 'dig') setReroll({ who: game.active, paid: digCost(game) > 0, key });
    else if (a.type === 'use' && p.hand[a.hand]?.card.effects.some((e) => e.kind === 'reroll')) setReroll({ who: game.active, paid: false, key });
    // the defender's dice tumble for the block roll
    else if (a.type === 'block' && (next.lastBlock?.dice ?? 0) > 0) setReroll({ who: 1 - game.active, paid: false, key });
    const c = calloutsFor(game, a, next);
    if (Object.keys(c).length > 0) setCallouts({ c, key });
    setGame(next);
  };

  /** the player who has to decide something right now: the defender while an attack is pending */
  const deciding = game.phase === 'defend' ? 1 - game.active : game.active;
  /** the player at the controls: always you against the computer, whoever is deciding with two players */
  const seat = (twoP ? deciding : YOU) as 0 | 1;
  const other = (1 - seat) as 0 | 1;
  const cpuMove = !twoP && game.phase !== 'over' && deciding === CPU;
  const names = twoP ? ['Player 1', 'Player 2'] : ['You', 'Computer'];

  // Two players: a defender with nothing to choose blocks straight away, so the device is not passed for nothing.
  const defender = game.players[1 - game.active];
  const autoBlock = twoP && game.phase === 'defend' && defender.ladder.length === 0 && defender.hand.length === 0;
  useEffect(() => {
    if (!autoBlock) return;
    const t = setTimeout(() => act({ type: 'block', pull: 0 }), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoBlock, game]);
  const handOff = twoP && game.phase !== 'over' && !autoBlock && holder !== deciding;

  // The computer takes one step at a time so each move can be followed.
  useEffect(() => {
    if (!cpuMove) return;
    // after a reroll, hold a little longer so the new dice can be read
    const delay = reroll ? 1900 : callouts ? CALLOUT_MS + 100 : game.phase === 'roll' ? 900 : game.phase === 'defend' ? 1000 : 750;
    const t = setTimeout(() => act(chooseAction(game, level ?? 'normal')), delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, cpuMove, level]);

  // Keep the match so it can be picked up after closing the app. A finished match goes into the history instead.
  useEffect(() => {
    if (game.phase !== 'over') {
      saveMatch({ game, level, savedAt: Date.now() });
      return;
    }
    saveMatch(null);
    const w = game.winner!;
    addResult({
      id: game.seed,
      at: Date.now(),
      level,
      names: [game.players[0].wrestler.name, game.players[1].wrestler.name],
      winner: w,
      left: game.players[w].health,
      turns: Math.ceil(game.turn / 2),
    });
  }, [game, level]);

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

  const me = game.players[autoBlock ? game.active : seat];
  const opp = game.players[autoBlock ? 1 - game.active : other];
  const myIdx = (autoBlock ? game.active : seat) as 0 | 1;
  const oppIdx = (1 - myIdx) as 0 | 1;
  const myTurn = game.active === myIdx && !handOff;
  const spending = myTurn && game.phase === 'spend';
  const defending = game.active !== myIdx && game.phase === 'defend' && !handOff;

  const strikeReady = spending && me.wrestler.levels.some((_, i) => canStrike(game, i));
  const healReady = spending && canHeal(game);

  let status: string;
  if (game.phase === 'over') {
    status = !twoP && game.winner === YOU ? 'You win by knockout!' : `${game.players[game.winner!].wrestler.name}${twoP ? ` (${names[game.winner!]})` : ''} wins by knockout${twoP ? '!' : '.'}`;
  } else if (handOff) {
    status = `Pass the device to ${names[deciding]}.`;
  } else if (picking !== null) {
    status = `${me.hand[picking]?.card.name}: tap one of your unspent dice.`;
  } else if (defending) {
    // never look at the roll to come: show the odds for the dice that would be rolled
    const dice = blockDice(me, pull, [...dumpSel]);
    const n = dice.normal + dice.power;
    const bonus = [...useSel].reduce((g, i) => g + me.hand[i].card.effects.reduce((x, e) => x + (e.kind === 'guard' ? e.n : 0), 0), 0);
    const { damage, weaken, min } = game.pending!;
    let clean = 0;
    let avg = 0;
    guardOdds(dice.normal, dice.power).forEach((p, g) => {
      const taken = Math.min(damage, Math.max(min, damage - Math.max(0, g - weaken) - bonus));
      avg += p * (damage - taken);
      if (taken <= min) clean += p;
    });
    const ignored = weaken > 0 ? ` ${weaken} of your Guards will be ignored.` : '';
    const extra = bonus > 0 ? ` Your move adds ${bonus}.` : '';
    const chance = clean >= 0.01 ? ` ${Math.round(clean * 100)}% chance to ${min > 0 ? `take only ${min}` : 'block it all'}.` : '';
    status =
      n === 0 && bonus === 0
        ? `${opp.wrestler.name} attacks for ${damage}. You have no dice to roll: pull some off your mat, or take the hit.`
        : `${opp.wrestler.name} attacks for ${damage}. You roll ${n} ${n === 1 ? 'die' : 'dice'}: each Guard blocks 1, about ${avg.toFixed(1)} on average.${extra}${ignored}${chance}`;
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


  // Phones show one board at a time. The view follows whoever is acting, once any callout has been read.
  const target = (game.phase === 'over' ? 1 - game.winner! : autoBlock ? game.active : deciding) as 0 | 1;
  const busy = !!callouts && Object.values(callouts.c).some((c) => !c.stay);
  const [view, setView] = useState<0 | 1>(target);
  const followed = useRef(target);
  useEffect(() => {
    if (followed.current === target || busy) return;
    followed.current = target;
    setView(target);
  }, [target, busy]);

  const useCard = (hand: number) => {
    if (needsDie(me.hand[hand].card)) setPicking(hand);
    else act({ type: 'use', hand });
  };

  return (
    <div className="match">
      <header className="topbar">
        <h1>Final Bell</h1>
        <span className="level-tag">{level ? `${level[0].toUpperCase() + level.slice(1)} opponent` : 'Two players'}</span>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ghost" onClick={onRules}>
            Rules
          </button>
          <button type="button" className="btn btn-ghost" onClick={onQuit}>
            Quit
          </button>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Boards">
        {([0, 1] as const).map((i) => {
          const p = game.players[i];
          const acting = game.phase !== 'over' && deciding === i;
          // dice they would roll if attacked right now
          const block = blockDice(p);
          return (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={view === i}
              className={`tab ${view === i ? 'tab-on' : ''} ${acting ? 'tab-acting' : ''}`}
              style={{ ['--w-color' as string]: p.wrestler.color }}
              onClick={() => setView(i)}
            >
              <span className="tab-name">
                {p.wrestler.name} <span className="tag">{names[i]}</span>
              </span>
              <span className="tab-stats">
                <span className={`tab-hp ${p.health / p.wrestler.maxHealth <= 0.3 ? 'low' : ''}`}>
                  <strong>{p.health}</strong>/{p.wrestler.maxHealth}
                </span>
                <span>Level {p.ladder.length}</span>
                <span>Hits {p.ladder.length > 0 ? p.wrestler.levels[p.ladder.length - 1].damage + p.boost : '–'}</span>
                <span>Blocks {block.normal + block.power}</span>
                <span>Moves {p.hand.length}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="board">
        <div className="mats" data-view={view === myIdx ? 'me' : 'opp'}>
          <Panel game={game} idx={oppIdx} you={false} label={names[oppIdx]} reroll={reroll?.who === oppIdx ? reroll : undefined} callout={callouts?.c[oppIdx] ? { c: callouts.c[oppIdx]!, key: callouts.key } : undefined} />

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
            idx={myIdx}
            you={!handOff && !autoBlock}
            label={names[myIdx]}
            reroll={reroll?.who === myIdx ? reroll : undefined}
            callout={callouts?.c[myIdx] ? { c: callouts.c[myIdx]!, key: callouts.key } : undefined}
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

      {handOff && (
        <div className="modal-back">
          <div className="modal handoff" role="dialog" aria-modal="true" aria-label="Pass the device">
            <p className="handoff-who">{names[deciding]}</p>
            <h2>{game.players[deciding].wrestler.name}</h2>
            {game.phase === 'defend' ? (
              <p>
                {game.players[game.active].wrestler.name} attacks you for <strong>{game.pending!.damage}</strong>. Choose how to block.
              </p>
            ) : (
              <p>It is your turn.</p>
            )}
            {game.lastBlock && game.phase !== 'defend' && (
              <p className="handoff-last">
                Last attack: {game.players[game.lastBlock.defender].wrestler.name} blocked {game.lastBlock.blocked} and took {game.lastBlock.taken}.
              </p>
            )}
            <button type="button" className="btn btn-primary btn-big" onClick={() => setHolder(deciding)}>
              I have the device
            </button>
          </div>
        </div>
      )}

      <footer className="actionbar">
        <p className={`status ${game.phase === 'over' ? 'status-end' : ''}`} role="status">
          {status}
        </p>
        <div className="actions">
          {game.phase === 'over' && (
            <>
              <button type="button" className="btn btn-primary" onClick={() => {
                setHolder(null);
                setCallouts(null);
                setGame(freshGame(you, cpu));
              }}>
                Rematch
              </button>
              <button type="button" className="btn" onClick={onQuit}>
                {twoP ? 'Change wrestlers' : 'Change wrestler'}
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
                  <span>
                    Pull {pull} off your mat{pull > 0 ? ` (+${pull} ${pull === 1 ? 'die' : 'dice'} to roll)` : ''}
                  </span>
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
                {(() => {
                  const d = blockDice(me, pull, [...dumpSel]);
                  return d.normal + d.power > 0 ? 'Roll to block' : 'Take the hit';
                })()}
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
