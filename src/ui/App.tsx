import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { initials } from './initials';
import type { Level } from '../engine/ai';
import type { Wrestler } from '../engine/types';
import { WRESTLERS } from '../engine/wrestlers';
import { Icon, SYMBOL_NAME } from './Dice';
import { blankBuild, toWrestler, type Build } from '../engine/creator';
import { Creator } from './Creator';
import { Match } from './Match';
import {
  clearHistory,
  CUSTOM_MAX,
  exportData,
  importData,
  loadCustoms,
  loadHistory,
  loadMatch,
  loadSettings,
  saveCustoms,
  saveMatch,
  saveSettings,
  type Result,
  type SavedMatch,
} from './storage';

const LEVEL_INFO: { id: Level; label: string; note: string }[] = [
  { id: 'easy', label: 'Easy', note: 'Easy: attacks early and often, and never gives up mat dice to block.' },
  { id: 'normal', label: 'Normal', note: 'Normal: builds up before striking and keeps dice back to block with.' },
  { id: 'hard', label: 'Hard', note: 'Hard: weighs up every option each turn, including when to reroll.' },
];

export function App() {
  const [saved] = useState(loadSettings);
  const [customs, setCustoms] = useState<Build[]>(loadCustoms);
  const roster = useMemo(() => [...WRESTLERS, ...customs.map(toWrestler)], [customs]);
  const [pickId, setPickId] = useState(saved.pick ?? WRESTLERS[0].id);
  const pick = roster.find((w) => w.id === pickId) ?? WRESTLERS[0];
  const setPick = (w: Wrestler) => setPickId(w.id);
  /** whether the picked wrestler's stats are open under the grid */
  const [showStats, setShowStats] = useState(false);
  /** the build open in the creator, or null */
  const [draft, setDraft] = useState<Build | null>(null);
  const pickedBuild = customs.find((c) => c.id === pick.id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => setConfirmDelete(false), [pickId]);
  const updateCustoms = (next: Build[]) => {
    setCustoms(next);
    saveCustoms(next);
  };
  const [oppId, setOppId] = useState(saved.opp ?? 'random');
  /** the opponent for the match in progress, or null on the menu */
  const [cpu, setCpu] = useState<Wrestler | null>(null);
  const [level, setLevel] = useState<Level>(LEVEL_INFO.some((l) => l.id === saved.level) ? saved.level! : 'normal');
  const [twoP, setTwoP] = useState(saved.twoP === true);
  const [rules, setRules] = useState(false);
  /** a saved match being carried on with */
  const [resume, setResume] = useState<SavedMatch | null>(null);
  const [history, setHistory] = useState(false);
  // read fresh each time the menu shows, so a match just left or finished is picked up
  const waiting = cpu ? null : loadMatch();
  const results = cpu ? [] : loadHistory();
  const [, refresh] = useState(0);

  useEffect(() => saveSettings({ pick: pick.id, opp: oppId, level, twoP }), [pick, oppId, level, twoP]);

  const others = roster.filter((w) => w.id !== pick.id);
  const start = () => {
    setResume(null);
    setCpu(others.find((w) => w.id === oppId) ?? others[Math.floor(Math.random() * others.length)]);
  };
  const carryOn = () => {
    if (!waiting) return;
    setResume(waiting);
    setCpu(waiting.game.players[1].wrestler);
  };
  const vsCpu = results.filter((r) => r.level !== null);
  const won = vsCpu.filter((r) => r.winner === 0).length;

  return (
    <>
      {draft ? (
        <Creator
          initial={draft}
          editing={customs.some((c) => c.id === draft.id)}
          onCancel={() => setDraft(null)}
          onSave={(b) => {
            updateCustoms(customs.some((c) => c.id === b.id) ? customs.map((c) => (c.id === b.id ? b : c)) : [...customs, b]);
            setPickId(b.id);
            setDraft(null);
          }}
        />
      ) : cpu ? (
        <Match
          key={resume ? `resume-${resume.game.seed}` : 'new'}
          you={resume ? resume.game.players[0].wrestler : pick}
          cpu={cpu}
          level={resume ? resume.level : twoP ? null : level}
          resume={resume?.game}
          onQuit={() => setCpu(null)} onRules={() => setRules(true)} />
      ) : (
        <main className="menu">
          <h1 className="title">Final Bell</h1>
          <p className="subtitle">Dice Wrestling</p>
          {waiting && (
            <div className="resume">
              <div>
                <strong>Match in progress</strong>
                <span>
                  {waiting.game.players[0].wrestler.name} {waiting.game.players[0].health} v {waiting.game.players[1].health} {waiting.game.players[1].wrestler.name}
                  {' · '}
                  {waiting.level ? `${waiting.level} opponent` : 'two players'}
                </span>
              </div>
              <button type="button" className="btn btn-primary" onClick={carryOn}>
                Resume
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  saveMatch(null);
                  refresh((n) => n + 1);
                }}
              >
                Discard
              </button>
            </div>
          )}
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
          <div className="squares">
            {roster.map((w) => {
              const on = pick.id === w.id;
              return (
                <Fragment key={w.id}>
                <button
                  type="button"
                  className={`square ${on ? 'square-on' : ''}`}
                  style={{ ['--w-color' as string]: w.color, ['--w-accent' as string]: w.accent }}
                  aria-pressed={on}
                  aria-expanded={on && showStats}
                  onClick={() => {
                    // tap to pick and see the stats; tap the same one again to close them
                    setShowStats(on ? !showStats : true);
                    setPick(w);
                  }}
                >
                  <span className="avatar" aria-hidden>
                    {initials(w.name)}
                  </span>
                  <span className="square-name">{w.name}</span>
                </button>
                {on && showStats && (
            <div className="card card-on stats" style={{ ['--w-color' as string]: pick.color, ['--w-accent' as string]: pick.accent }}>
              <div className="card-head">
                <div className="avatar" aria-hidden>
                  {initials(pick.name)}
                </div>
                <div>
                  <div className="panel-name">{pick.name}</div>
                  <div className="panel-style">
                    {pick.style} · {pick.maxHealth} Health
                  </div>
                </div>
              </div>
              <p>{pick.blurb}</p>
              {pick.trait && (
                <p className="card-trait">
                  <strong>{pick.trait.name}:</strong> {pick.trait.text}
                </p>
              )}
              <div className="card-mat">
                {pick.levels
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
                <span>Signatures: {pick.signatures.map((c) => c.name).join(', ')}</span>
              </div>
            </div>
                )}
                </Fragment>
              );
            })}
          </div>
          {!showStats && (
            <p className="picked-line">
              <strong>{pick.name}</strong> · {pick.style} · {pick.maxHealth} Health. Tap again to see stats.
            </p>
          )}
          <div className="menu-actions custom-actions">
            {customs.length < CUSTOM_MAX && (
              <button type="button" className="btn" onClick={() => setDraft(blankBuild(`custom-${Date.now().toString(36)}`))}>
                + Create a wrestler
              </button>
            )}
            {pickedBuild && (
              <>
                <button type="button" className="btn" onClick={() => setDraft(pickedBuild)}>
                  Edit {pick.name}
                </button>
                {confirmDelete ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => {
                      updateCustoms(customs.filter((c) => c.id !== pickedBuild.id));
                      setPickId(WRESTLERS[0].id);
                    }}
                  >
                    Yes, delete {pick.name}
                  </button>
                ) : (
                  <button type="button" className="btn" onClick={() => setConfirmDelete(true)}>
                    Delete
                  </button>
                )}
              </>
            )}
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
            <button type="button" className="btn btn-big" onClick={() => setHistory(true)}>
              History and backup
            </button>
          </div>
          {vsCpu.length > 0 && (
            <p className="versus-note">
              Your record against the computer: {won} won, {vsCpu.length - won} lost.
            </p>
          )}
        </main>
      )}
      {rules && <Rules onClose={() => setRules(false)} />}
      {history && (
        <History
          results={results}
          onClose={() => setHistory(false)}
          onClear={() => {
            clearHistory();
            refresh((n) => n + 1);
          }}
          onImported={() => {
            setCustoms(loadCustoms());
            refresh((n) => n + 1);
          }}
        />
      )}
    </>
  );
}

function History({ results, onClose, onClear, onImported }: { results: Result[]; onClose: () => void; onClear: () => void; onImported: () => void }) {
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'final-bell-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    setNote('Backup file saved to your downloads.');
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    const got = importData(await file.text());
    setNote(got ? `Added ${got.wrestlers} custom ${got.wrestlers === 1 ? 'wrestler' : 'wrestlers'} and ${got.results} ${got.results === 1 ? 'result' : 'results'}.` : 'That file is not a Final Bell backup.');
    if (got) onImported();
  };
  const levels: (Level | null)[] = ['easy', 'normal', 'hard', null];
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Match history and backup" onClick={(e) => e.stopPropagation()}>
        <h2>Match history</h2>
        {results.length === 0 ? (
          <p>No finished matches yet. Results are saved on this device only.</p>
        ) : (
          <>
            <table className="history">
              <thead>
                <tr>
                  <th>Against</th>
                  <th>Played</th>
                  <th>Player 1 won</th>
                </tr>
              </thead>
              <tbody>
                {levels.map((lv) => {
                  const rs = results.filter((r) => r.level === lv);
                  if (rs.length === 0) return null;
                  return (
                    <tr key={lv ?? 'two'}>
                      <td>{lv ? `Computer (${lv})` : 'Second player'}</td>
                      <td>{rs.length}</td>
                      <td>{rs.filter((r) => r.winner === 0).length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <h3>Recent matches</h3>
            <ul className="history-list">
              {results.slice(0, 30).map((r) => (
                <li key={r.id}>
                  <span className="history-date">{new Date(r.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                  <span>
                    <strong>{r.names[r.winner]}</strong> beat {r.names[1 - r.winner]} with {r.left} Health left, {r.turns} turns
                    <span className="history-mode"> · {r.level ? `${r.winner === 0 ? 'won' : 'lost'} v ${r.level} computer` : 'two players'}</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <h3>Backup</h3>
        <p className="creator-note">
          Your custom wrestlers and results live on this device only. Save them to a file to keep a copy or move them to another device.
        </p>
        <div className="menu-actions">
          <button type="button" className="btn" onClick={download}>
            Save backup file
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            Load backup file
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void upload(e.target.files?.[0])} />
        </div>
        {note && (
          <p className="creator-note" role="status">
            {note}
          </p>
        )}
        <div className="menu-actions history-foot">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Close
          </button>
          {results.length > 0 &&
            (sure ? (
              <button type="button" className="btn btn-danger" onClick={() => { onClear(); setSure(false); }}>
                Yes, delete all results
              </button>
            ) : (
              <button type="button" className="btn" onClick={() => setSure(true)}>
                Clear history
              </button>
            ))}
        </div>
      </div>
    </div>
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
          When you are attacked, you roll your unspent free dice and every Guard that comes up blocks 1 damage (a Double Guard blocks 2,
          a Wild blocks 1). So the dice you leave unspent at the end of your turn are your defence: about one die in three rolls a Guard.
          Dice you spent this turn (shown faded) are not rolled. Before you roll, you can pull dice off the top of your mat, or throw away
          a held move to get its dice back: they join the roll, but they do not go back afterwards. Tap a ready block move to use it.
        </p>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}
