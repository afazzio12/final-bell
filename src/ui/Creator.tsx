import { useEffect, useRef, useState } from 'react';
import {
  CLIMB_SYMBOLS,
  costLines,
  COST,
  DAMAGE_RANGE,
  HEAL_RANGE,
  HEALTH_RANGE,
  healthFor,
  isTested,
  NAME_MAX,
  PALETTE,
  problems,
  rawHealth,
  sparring,
  SIGNATURE_TEMPLATES,
  STRIKE_SYMBOLS,
  TOO_STRONG,
  TRAITS,
  withTest,
  type Build,
} from '../engine/creator';
import type { Sym } from '../engine/types';
import { Icon, SYMBOL_NAME } from './Dice';

function SymbolPicker({ value, options, label, onChange }: { value: Sym; options: Sym[]; label: string; onChange: (s: Sym) => void }) {
  return (
    <div className="sym-picker" role="group" aria-label={label}>
      {options.map((s) => (
        <button
          key={s}
          type="button"
          className={`mini sym-opt die-${s} ${value === s ? 'sym-on' : ''}`}
          aria-pressed={value === s}
          aria-label={SYMBOL_NAME[s]}
          title={SYMBOL_NAME[s]}
          onClick={() => onChange(s)}
        >
          <Icon glyph={s} />
        </button>
      ))}
    </div>
  );
}

function Stepper({ value, range, label, onChange }: { value: number; range: [number, number]; label: string; onChange: (n: number) => void }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="btn" disabled={value <= range[0]} onClick={() => onChange(value - 1)} aria-label={`Lower ${label}`}>
        −
      </button>
      <span>{value}</span>
      <button type="button" className="btn" disabled={value >= range[1]} onClick={() => onChange(value + 1)} aria-label={`Raise ${label}`}>
        +
      </button>
    </div>
  );
}

interface CreatorProps {
  initial: Build;
  /** true when changing a wrestler that is already saved */
  editing: boolean;
  onSave: (b: Build) => void;
  onCancel: () => void;
}

export function Creator({ initial, editing, onSave, onCancel }: CreatorProps) {
  const [b, setB] = useState<Build>(initial);
  const [tried, setTried] = useState(false);
  /** progress of the sparring test from 0 to 1, or null when it is not running */
  const [testing, setTesting] = useState<number | null>(null);
  const [tooStrong, setTooStrong] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Sparring test: simulated matches in short bursts, so the screen can show progress.
  const test = (build: Build) => {
    const run = sparring(build);
    setTesting(0);
    const burst = () => {
      const until = performance.now() + 40;
      let step = run.next();
      while (!step.done && performance.now() < until) step = run.next();
      if (!step.done) {
        setTesting(step.value);
        timer.current = window.setTimeout(burst, 0);
        return;
      }
      setTesting(null);
      if (step.value < TOO_STRONG) setTooStrong(true);
      else onSave(withTest(build, step.value));
    };
    timer.current = window.setTimeout(burst, 30);
  };
  const set = (patch: Partial<Build>) => {
    setTooStrong(false);
    setB({ ...b, ...patch });
  };
  const at = <T,>(xs: T[], i: number, v: T) => xs.map((x, j) => (j === i ? v : x));
  const issues = problems(b);
  const health = healthFor(b);
  const tested = isTested(b);
  const spare = rawHealth(b) - HEALTH_RANGE[1];
  const p = PALETTE[b.color] ?? PALETTE[0];

  return (
    <main className="menu creator" style={{ ['--w-color' as string]: p.color, ['--w-accent' as string]: p.accent }}>
      <h1 className="title">{editing ? 'Edit wrestler' : 'Create a wrestler'}</h1>
      <p className="subtitle">
        Build any mat you like. Stronger choices cost Health, and a sparring test sets the final number so your wrestler is a fair match for the starters.
      </p>

      <section className="creator-box">
        <h2>Who they are</h2>
        <label className="field">
          Name
          <input value={b.name} maxLength={NAME_MAX} placeholder="Ring name" onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label className="field">
          Style
          <input value={b.style} maxLength={NAME_MAX} placeholder="For example: Brawler" onChange={(e) => set({ style: e.target.value })} />
        </label>
        <div className="field">
          Colour
          <div className="swatches" role="group" aria-label="Colour">
            {PALETTE.map((c, i) => (
              <button
                key={c.color}
                type="button"
                className={`swatch ${b.color === i ? 'swatch-on' : ''}`}
                style={{ background: c.color }}
                aria-pressed={b.color === i}
                aria-label={c.name}
                title={c.name}
                onClick={() => set({ color: i })}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="creator-box">
        <h2>The mat</h2>
        <p className="creator-note">
          For each level pick the die that climbs to it, the die that strikes from it, and the damage. Level 1 always strikes with Guard.
        </p>
        <div className="mat-edit">
          {[4, 3, 2, 1, 0].map((i) => (
            <div key={i} className="mat-edit-row">
              <span className="mat-edit-num">Level {i + 1}</span>
              <div className="mat-edit-part">
                <span className="mat-edit-label">Climb</span>
                <SymbolPicker value={b.climb[i]} options={CLIMB_SYMBOLS} label={`Level ${i + 1} climb symbol`} onChange={(s) => set({ climb: at(b.climb, i, s) })} />
              </div>
              <div className="mat-edit-part">
                <span className="mat-edit-label">Strike</span>
                {i === 0 ? (
                  <div className="sym-picker">
                    <span className="mini sym-opt sym-on die-guard" title="Guard">
                      <Icon glyph="guard" />
                    </span>
                  </div>
                ) : (
                  <SymbolPicker value={b.strike[i]} options={STRIKE_SYMBOLS} label={`Level ${i + 1} strike symbol`} onChange={(s) => set({ strike: at(b.strike, i, s) })} />
                )}
              </div>
              <div className="mat-edit-part">
                <span className="mat-edit-label">Damage</span>
                <Stepper value={b.damage[i]} range={DAMAGE_RANGE[i]} label={`level ${i + 1} damage`} onChange={(n) => set({ damage: at(b.damage, i, n) })} />
              </div>
            </div>
          ))}
        </div>
        <div className="field field-row">
          <span>
            Recovery: from level 3, spend a Heat die to clear the mat and recover
          </span>
          <Stepper value={b.healAmount} range={HEAL_RANGE} label="recovery" onChange={(n) => set({ healAmount: n })} />
        </div>
      </section>

      <section className="creator-box">
        <h2>Trait</h2>
        <div className="trait-list" role="radiogroup" aria-label="Trait">
          <button type="button" role="radio" aria-checked={b.trait === null} className={`trait-opt ${b.trait === null ? 'trait-on' : ''}`} onClick={() => set({ trait: null })}>
            <strong>No trait</strong>
            <span>Keeps the Health for the mat.</span>
          </button>
          {TRAITS.map((t) => (
            <button key={t.kind} type="button" role="radio" aria-checked={b.trait === t.kind} className={`trait-opt ${b.trait === t.kind ? 'trait-on' : ''}`} onClick={() => set({ trait: t.kind })}>
              <strong>
                {t.name} <em>about −{Math.max(1, Math.round(COST.trait[t.kind]))} Health</em>
              </strong>
              <span>{t.text}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="creator-box">
        <h2>Signature moves</h2>
        <p className="creator-note">
          Three moves that go into the deck when this wrestler is in a match. Your wrestler pays only the first die; an opponent who takes one pays both.
        </p>
        {b.signatures.map((s, i) => {
          const patch = (x: Partial<typeof s>) => set({ signatures: at(b.signatures, i, { ...s, ...x }) });
          return (
            <div key={i} className="sig-edit">
              <label className="field">
                Name
                <input value={s.name} maxLength={NAME_MAX} onChange={(e) => patch({ name: e.target.value })} />
              </label>
              <label className="field">
                Effect
                <select value={s.template} onChange={(e) => patch({ template: e.target.value })}>
                  {SIGNATURE_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id} disabled={b.signatures.some((o, j) => j !== i && o.template === t.id)}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="field">
                Costs
                <div className="sig-cost">
                  <SymbolPicker value={s.cost[0]} options={CLIMB_SYMBOLS} label={`Signature ${i + 1} first die`} onChange={(c) => patch({ cost: [c, s.cost[1]] })} />
                  <span className="creator-note">and</span>
                  <SymbolPicker value={s.cost[1]} options={CLIMB_SYMBOLS} label={`Signature ${i + 1} second die`} onChange={(c) => patch({ cost: [s.cost[0], c] })} />
                </div>
              </div>
            </div>
          );
        })}
      </section>

      <section className="creator-box creator-sum" aria-live="polite">
        <div className="creator-health">
          <span>Health</span>
          <strong>{tested ? health : `about ${health}`}</strong>
          {!tested && <span className="creator-note">The sparring test sets the final number when you save.</span>}
        </div>
        <details>
          <summary>What is costing Health (estimates)</summary>
          <ul className="cost-lines">
          <li>
            <span>Every wrestler starts from</span>
            <span>{COST.base}</span>
          </li>
          {costLines(b).map((l) => (
            <li key={l.label}>
              <span>{l.label}</span>
              <span>−{Math.round(l.cost * 10) / 10}</span>
            </li>
          ))}
        </ul>
        </details>
        {spare >= 1 && (
          <p className="creator-note">
            Health stops at {HEALTH_RANGE[1]}. This build has about {Math.floor(spare)} to spare: raise some damage or add a trait.
          </p>
        )}
        {tooStrong && (
          <p className="creator-issues" role="alert">
            Too strong: even at {HEALTH_RANGE[0]} Health, the lowest allowed, this build wins too often. Lower some damage, drop the trait, or use fewer Guard climbs.
          </p>
        )}
        {testing !== null && (
          <div className="spar" role="status">
            <span>Sparring test: {Math.round(testing * 100)}%</span>
            <div className="health-bar">
              <div className="health-fill" style={{ width: `${testing * 100}%` }} />
            </div>
          </div>
        )}
        {tried && issues.length > 0 && (
          <ul className="creator-issues">
            {issues.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        <div className="menu-actions">
          <button
            type="button"
            className="btn btn-primary btn-big"
            disabled={testing !== null}
            onClick={() => {
              const clean = { ...b, name: b.name.trim(), style: b.style.trim() };
              if (issues.length > 0) setTried(true);
              else if (tested) onSave(clean);
              else test(clean);
            }}
          >
            {tested ? 'Save wrestler' : 'Test and save'}
          </button>
          <button type="button" className="btn btn-big" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </section>
    </main>
  );
}
