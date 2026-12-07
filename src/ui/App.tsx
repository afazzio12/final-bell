import { useState } from 'react';
import type { Level } from '../engine/ai';
import type { Wrestler } from '../engine/types';
import { WRESTLERS } from '../engine/wrestlers';
import { Icon, SYMBOL_NAME } from './Dice';
import { Match } from './Match';

const LEVEL_INFO: { id: Level; label: string; note: string }[] = [
  { id: 'easy', label: 'Easy', note: 'Easy: attacks early and often, and ignores your Guards.' },
  { id: 'normal', label: 'Normal', note: 'Normal: builds up before striking and plays around your Guards.' },
  { id: 'hard', label: 'Hard', note: 'Hard: weighs up every option each turn, including when to reroll.' },
];

export function App() {
  const [pick, setPick] = useState<Wrestler>(WRESTLERS[0]);
  const [oppId, setOppId] = useState('random');
  /** the opponent for the match in progress, or null on the menu */
  const [cpu, setCpu] = useState<Wrestler | null>(null);
  const [level, setLevel] = useState<Level>('normal');
  const [twoP, setTwoP] = useState(false);
  const [rules, setRules] = useState(false);
  const others = WRESTLERS.filter((w) => w.id !== pick.id);
  const start = () => setCpu(others.find((w) => w.id === oppId) ?? others[Math.floor(Math.random() * others.length)]);

  return (
    <>
      {cpu ? (
        <Match you={pick} cpu={cpu} level={twoP ? null : level} onQuit={() => setCpu(null)} onRules={() => setRules(true)} />
      ) : (
        <main className="menu">
          <h1 className="title">Final Bell</h1>
          <p className="subtitle">Dice Wrestling</p>
          <div className="versus" role="group" aria-label="Players">
            Players
            <div className="segmented">
              <button type="button" className={`seg ${!twoP ? 'seg-on' : ''}`} aria-pressed={!twoP} onClick={() => setTwoP(false)}>
                1 vs computer
              </button>
              <button type="button" className={`seg ${twoP ? 'seg-on' : ''}`} aria-pressed={twoP} onClick={() => setTwoP(true)}>
                2 on this device
              </button>
            </div>
          </div>
          <h2>{twoP ? 'Player 1: choose your wrestler' : 'Choose your wrestler'}</h2>
          <div className="roster">
            {WRESTLERS.map((w) => (
              <button
                key={w.id}
                type="button"
                className={`card ${pick.id === w.id ? 'card-on' : ''}`}
                style={{ ['--w-color' as string]: w.color, ['--w-accent' as string]: w.accent }}
                aria-pressed={pick.id === w.id}
                onClick={() => setPick(w)}
              >
                <div className="card-head">
                  <div className="avatar" aria-hidden>
                    {w.name
                      .split(' ')
                      .map((x) => x[0])
                      .join('')}
                  </div>
                  <div>
                    <div className="panel-name">{w.name}</div>
                    <div className="panel-style">
                      {w.style} · {w.maxHealth} Health
                    </div>
                  </div>
                </div>
                <p>{w.blurb}</p>
                {w.trait && (
                  <p className="card-trait">
                    <strong>{w.trait.name}:</strong> {w.trait.text}
                  </p>
                )}
                <div className="card-mat">
                  {w.levels
                    .map((lv, i) => ({ lv, i }))
                    .reverse()
                    .map(({ lv, i }) => (
                      <div key={i} className="card-mat-row" aria-label={`Level ${i + 1}: climb with ${SYMBOL_NAME[lv.climb]}, strike with ${SYMBOL_NAME[lv.strike]} for ${lv.damage}`}>
                        <span className="mat-num">{i + 1}</span>
                        <span className="mini">
                          <Icon glyph={lv.climb} />
                        </span>
                        <span className={`mini die-${lv.strike}`}>
                          <Icon glyph={lv.strike} />
                        </span>
                        <span>{lv.damage} dmg</span>
                      </div>
                    ))}
                </div>
                <div className="card-tiers">
                  <span>Signatures: {w.signatures.map((c) => c.name).join(', ')}</span>
                </div>
              </button>
            ))}
          </div>
          <label className="versus">
            {twoP ? 'Player 2' : 'Opponent'}
            <select value={others.some((w) => w.id === oppId) ? oppId : 'random'} onChange={(e) => setOppId(e.target.value)}>
              <option value="random">Random</option>
              {others.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.style})
                </option>
              ))}
            </select>
          </label>
          {!twoP && (
          <div className="versus" role="group" aria-label="Difficulty">
            Difficulty
            <div className="segmented">
              {LEVEL_INFO.map((l) => (
                <button key={l.id} type="button" className={`seg ${level === l.id ? 'seg-on' : ''}`} aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>
          )}
          <p className="versus-note">
            {twoP ? 'Take turns on one device. The game tells you when to pass it.' : LEVEL_INFO.find((l) => l.id === level)!.note} A coin flip decides who
            goes first.
          </p>
          <div className="menu-actions">
            <button type="button" className="btn btn-primary btn-big" onClick={start}>
              Start match
            </button>
            <button type="button" className="btn btn-big" onClick={() => setRules(true)}>
              How to play
            </button>
          </div>
        </main>
      )}
      {rules && <Rules onClose={() => setRules(false)} />}
    </>
  );
}

function Rules({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="How to play" onClick={(e) => e.stopPropagation()}>
        <h2>How to play</h2>
        <p>
          <strong>Goal:</strong> knock your opponent down to 0 Health.
        </p>
        <h3>The dice</h3>
        <ul className="legend">
          {(['guard', 'strike', 'grapple', 'aerial', 'heat', 'wild'] as const).map((g) => (
            <li key={g}>
              <span className={`mini die-${g}`}>
                <Icon glyph={g} />
              </span>
              <span>
                <strong>{SYMBOL_NAME[g]}</strong>
                {g === 'guard' && ': two faces on every die. Each one left unspent blocks 1 damage.'}
                {g === 'heat' && ': climbs or strikes wherever a mat space shows it, usually the top level.'}
                {g === 'wild' && ': Super die only. Counts as any symbol.'}
                {(g === 'strike' || g === 'grapple' || g === 'aerial') && ': climbs or strikes on a matching mat space.'}
              </span>
            </li>
          ))}
        </ul>
        <h3>Your mat</h3>
        <p>
          Your mat has 5 levels, bottom to top. The <strong>left</strong> space of each level shows the die you need to climb to it. The{' '}
          <strong>right</strong> space shows the die that strikes from it, and how much damage it does.
        </p>
        <h3>Your turn</h3>
        <ol>
          <li>
            <strong>Roll</strong> all your free dice.
          </li>
          <li>
            <strong>Climb.</strong> Tap a glowing die to place it on the next level. Place as many as your roll allows. They stay there between turns.
          </li>
          <li>
            <strong>Strike.</strong> If you hold a die matching the strike space of any level you have reached, tap that space to attack.
            Your mat is then cleared. From level 3 you can clear the mat to recover Health instead.
          </li>
          <li>
            <strong>Dig Deep</strong> to reroll all unspent dice. It costs 1 Health, then 2, then 3 in the same turn.
          </li>
        </ol>
        <h3>Super die</h3>
        <p>Reach level 4 to unlock it. It has double faces and Wilds. You lose it when your mat drops below level 4.</p>
        <h3>Moves</h3>
        <p>
          Three moves are always on offer. Pay the dice shown to set one up. The move is ready from your next turn, and those dice stay locked on it until you use or
          discard it. Moves that cost Health are ready at once. Each move is used once. You can hold 3. Your own signature moves (★)
          cost you one die instead of two.
        </p>
        <h3>Defending</h3>
        <p>
          There is no block roll. When you are attacked, every Guard showing on your unspent free dice blocks 1 damage, so the dice you
          leave unspent at the end of your turn are your defence. Dice you spent this turn (shown faded) do not block. In an emergency
          you can pull dice off the top of your mat, or throw away a held move to get its dice back: any Guards on those dice count too.
          Tap a ready block move to use it.
        </p>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}
