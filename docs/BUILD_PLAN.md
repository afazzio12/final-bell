# Build Plan

Phases: Plan (this session) > Phase 1 Demo > Phase 2 Full game > Phase 3 Polish.

Effort is given in focused build sessions with Claude doing the coding and you play-testing between sessions. One session is roughly half a day of back-and-forth. A solo human developer would need about 3 to 4 times as long.

## Status

The original plan below is kept for reference. Where things stand now:

| Item | Status |
|---|---|
| Phase 1 demo (core rules, one AI level, match screen, rules page) | Done |
| Move cards and Market (planned for Phase 2) | Done |
| Vertical mat with a strike die per level, Super die | Done |
| Full roster of 8 wrestlers with traits and signatures | Done |
| Balance simulator (`npm run sim`, with a `tune` option) | Done |
| Version control | Done (local git) |
| Easy and hard AI, difficulty picker on the menu | Done |
| Two players on one device (pass and play with a hand-off screen) | Done |
| Saving: settings remembered, resume an interrupted match, match history (this device only) | Done |
| Installable app: icon, home-screen install, plays offline once opened (`npm run build` makes the `dist` folder to publish) | Done |
| Published to a web address for phones | Done: GitHub Pages at https://afazzio12.github.io/final-bell/ . Every push to `main` is tested, built and published automatically |
| Wrestler creator: mat, damage, trait, signatures, colour; Health set by a sparring test (up to 24 custom wrestlers) | Done |
| Backup file: save and load custom wrestlers and results | Done |
| Custom avatars (currently initials on a colour) | Phase 3 |
| Tutorial and tighter phone layout | To do |
| Phase 3 polish | Not started |

Rule changes made during play-testing, all recorded in GAME_RULES.md: dice stay locked on a move until it is used; no limit on dice placed per turn; blocking uses the Guards already showing instead of a roll.

## Tech choices (all phases)

| Choice | Why |
|---|---|
| TypeScript | Catches rules bugs early. Dice, cards and wrestlers are structured data that benefit from types |
| React + Vite | Mainstream, fast to build with, huge ecosystem. A turn-based board UI does not need a game engine |
| Rules engine as pure functions, separate from the UI | The same engine drives the screen, the AI and the balance simulator. Also makes undo, replays and saved matches cheap |
| Seeded random number generator | Reproducible matches for testing and bug reports |
| Vitest | Unit tests for every rule. Runs the simulator too |
| Plain CSS with variables, SVG for dice and avatars | Small, sharp at any size, easy to re-skin in Phase 3 |
| vite-plugin-pwa | Installable on phone and desktop, works offline |
| Local storage in the demo, IndexedDB from Phase 2 | No accounts or server. IndexedDB handles custom wrestlers and match history comfortably |
| Static hosting (GitHub Pages, Netlify or Cloudflare Pages, all free) | Installing on your phone needs an HTTPS address. A static host is the simplest way. No backend involved |

Not used: a game engine such as Phaser (overkill for cards and dice), a backend or database (not needed yet), a UI component library (the game needs its own look).

## Phase 1: Demo

**Goal:** one complete, fun match against the computer in a browser, on desktop and phone.

### Features

- 2 starter wrestlers: Tomas Havel (all-rounder) and Cole Brannigan (powerhouse)
- Full turn loop: roll, Dig Deep, place on ladder, cash in to attack or recover, block roll, knockout
- Power die unlock and loss
- Desperation defence (pulling ladder dice to block)
- One AI level (normal): a rule-of-thumb player that fills the ladder, cashes in when damage is likely to land, and rerolls only when healthy
- One responsive match screen: both mats, dice tray, Health, a short play-by-play log
- Rules reference screen
- Runs locally. Deployed to a static host if you want to try it on your phone

### What is simplified

| Simplified | Reason | Returns in |
|---|---|---|
| No move cards or Market | Biggest single chunk of rules and UI. The ladder loop is playable without it | Phase 2 (first item) |
| No wrestler traits | Keeps the two demo wrestlers easy to compare | Phase 2 |
| One AI level | Easy and hard need the full rules to be meaningful | Phase 2 |
| No pass and play | Needs hand-off screens. Engine already supports two humans | Phase 2 |
| No saving | A match is short enough to finish | Phase 2 |
| Not installable yet | PWA setup is quick but pointless before there is something to keep | Phase 2 |
| Dice change instantly, no animation | Visuals come last | Phase 3 |

### Build order

1. Project scaffold, engine types, seeded dice
2. Engine rules with tests: rolling, ladder, payoff, attack and block, Dig Deep, Power die
3. Normal AI
4. Match screen (desktop first, then phone layout)
5. Play-test, fix, first tuning pass on Health and tier values

**Effort:** 3 to 4 sessions.

**Done when:** you can play a full match against the computer on your phone without a rules error, and a match takes 8 to 15 minutes.

## Phase 2: Full game

### Features

1. **Move cards and Market**: card engine with effect templates, dice locking, health costs, signature discount, Scout the Market, 3-card hand limit
2. **Full roster**: all 8 starter wrestlers with traits and signatures
3. **Modes**: solo vs computer (easy, normal, hard) and two-player pass and play with a hand-off screen
4. **AI levels**
   - Easy (built): climbs when it can, but strikes from level 2 as soon as it can go no higher, ignores the Guards you are showing, never pays Health to reroll, never gives up mat dice to block
   - Normal: rule-of-thumb player from the demo, extended for cards
   - Hard (built): tries every line of play for its turn and keeps the one that leaves the best position (Health, mat progress, Guards left to block with, moves held). Weighs up a reroll by trying six sample rolls. It does not peek at dice that have not been rolled. Slowest decision measured: about half a second on this Mac
   - Measured with `npm run sim -- 8 levels`: Normal beats Easy 69% (1,680 matches), Hard beats Normal 67% (448), Hard beats Easy 80% (224)
5. **Wrestler creator**: name, simple avatar (body shape, colours, gear, hair from SVG parts), Health, ladder order, tier values, trait, 3 signatures from templates, all inside a points budget
6. **Saving**: custom wrestlers, settings, match history, resume an interrupted match. Export and import as a file for backup
7. **PWA**: installable, offline, app icon
8. **Balance testing**: a simulator that plays thousands of AI vs AI matches and reports win rates per pairing, first-player advantage, match length, and which cards are over or under bought
9. **Tutorial**: guided first match

### Balance targets

- Every starter pairing between 45% and 55% win rate at hard AI
- First player wins no more than 53%
- Median match 10 to 14 turns per player
- A maximum-budget custom wrestler wins no more than 55% against the starters

### Build order

1. Card engine and Market UI
2. Remaining 6 wrestlers, traits, signatures
3. Easy and hard AI
4. Simulator and first balance pass
5. Pass and play
6. Storage layer, then creator
7. PWA, tutorial
8. Second balance pass including created wrestlers

**Effort:** 10 to 14 sessions. The card engine (3) and the creator (3) are the two largest items. Balance work is open-ended, so it is capped at 2 sessions here.

**Risks**

| Risk | Mitigation |
|---|---|
| Card effects interact in unplanned ways | Effects built from a small set of templates, each with tests. No free-text card logic |
| Creator produces overpowered wrestlers | Points budget, validated by the simulator |
| Phone screen too crowded with two mats, Market and hand | Design phone layout first for this phase. Opponent mat collapses to a summary strip |
| Hard AI too slow on older phones | Playout count scales to a time limit and runs off the main thread |

## Phase 3: Polish

### Features

- Dice roll animation, hit and block effects, Health bar motion
- Arena themes (training gym, regional hall, stadium) as swappable skins
- Illustrated wrestler portraits and richer avatar parts
- Sound effects and crowd audio with a mute switch
- Match commentary lines in the play-by-play
- Career or ladder mode: a run of matches with a title to win
- Stats and achievements
- Accessibility pass: symbols readable without colour, large-text option, reduced motion
- Optional: pin and kick-out variant, 3+ player matches, online play (this last one would need a server)

### Tech

- CSS and SVG animation first, Framer Motion if sequencing gets complex. No canvas or 3D unless you want physical tumbling dice
- Themes as CSS variable sets plus an asset pack, so adding one never touches game logic
- Howler.js for audio

**Effort:** 6 to 10 sessions for animation, themes, sound and accessibility. Career mode adds about 3. Online play is a separate project.

## Summary

| Phase | Outcome | Sessions |
|---|---|---|
| 1 Demo | One playable match vs computer, 2 wrestlers, no cards | 3 to 4 |
| 2 Full game | Cards, 8 wrestlers, 3 AI levels, pass and play, creator, saving, PWA, balance | 10 to 14 |
| 3 Polish | Animation, themes, sound, extras | 6 to 10+ |
