# Final Bell: Dice Wrestling (working title)

Rules draft v0.4. Everything below is implemented: eight wrestlers with traits, move cards, and a computer opponent at three levels (easy, normal, hard), and two players sharing one device.

All numbers marked **(tune)** are starting values to be adjusted by simulation in Phase 2.

## How this relates to the reference game

The structure follows the dice-pool rules you attached: roll a pool, build a combo on your mat, block with a common defensive face, buy single-use moves from a shared market, win by knockout. Where your original concept conflicted with that structure (separate pin, submission and stamina systems), the reference structure wins, as you asked.

The content is original: the name, die faces, mat layouts, numbers, move cards, wrestlers and all rules wording. The reference summary does not include its die faces, health totals or card effects, so those are designed from scratch here. This is a game in the same genre, not a copy.

## Goal

Reduce your opponent's Health to 0 before they do the same to you.

## What each wrestler has

| Item | Detail |
|---|---|
| Health | 19 to 25 **(tune)** |
| Action dice | 6 |
| Super die | 1, locked at the start of the match |
| Mat | 5 levels stacked bottom to top. Each level has a climb space (left) and a strike space (right) |
| Recover space | One per mat, usable from level 3 |
| Move cards | 3 signature moves added to the shared deck |
| Trait | One small passive ability (six of the eight wrestlers have one) |

## The dice

**Action die (6 faces)**

| Face | Count | Use |
|---|---|---|
| Guard | 2 | Each one left unspent blocks 1 damage. Also a mat and card symbol |
| Strike | 1 | Mat and card symbol |
| Grapple | 1 | Mat and card symbol |
| Aerial | 1 | Mat and card symbol |
| Heat | 1 | Crowd energy. Mat and card symbol. Strikes from level 5 and pays for recovery |

**Super die (6 faces) (tune)**

Double Strike, Double Grapple, Double Aerial, Double Guard, Wild, Wild.

- A double face counts as two of that symbol for card costs and blocking, but fills only one mat level.
- Wild counts as any one symbol.

## Setup

1. Each player picks a wrestler.
2. Shuffle both wrestlers' move cards (20 total) into one face-down deck.
3. Turn 3 cards face up. This is the Market.
4. Set each Super die aside. Both players start with 6 Action dice.
5. Set Health to the wrestler's starting value.
6. Coin flip decides who goes first. The second player starts with 1 free Dig Deep (see below) to offset first-turn advantage **(tune)**.

## Turn structure

1. **Ready.** Moves you set up last turn are now ready. Their dice stay locked on them.
2. **Roll** all your free dice (dice not on your mat and not locked on a card).
3. **Spend** dice in any order: on your mat, on Market moves, or both. Use ready moves when their text allows.
4. **Refill** the Market to 3 cards. Play passes to the opponent.

Unspent dice are simply left over. They are free dice for blocking until your next turn.

### Dig Deep (reroll)

- After rolling, you may reroll **all** free dice. Never just some.
- The 1st reroll in a turn costs 1 Health, the 2nd costs 2, the 3rd costs 3, and so on.
- You cannot Dig Deep if the cost would take you to 0.

## The mat

Each level shows two symbols:

- **Left, the climb space:** the die you must place to reach that level.
- **Right, the strike space:** the die that attacks from that level, and the damage it does.

### Climbing

- Place a die on the lowest empty level if its face matches that level's climb symbol.
- There is no limit on how many dice you place in a turn: place as many as your roll allows.
- Dice stay on the mat between turns.
- Dice on the mat are **not** free dice. They cannot be rolled or used to block. A tall mat is powerful and exposed.

### Super die

- When you reach level 4, unlock your Super die. Roll it immediately and add it to this turn's pool.
- It stays in your pool on later turns as long as you hold level 4 or higher.
- If you drop below level 4, set it aside until you rebuild.

### Striking

1. Pick any level you have reached.
2. Spend one free die showing that level's strike symbol.
3. Attack for that level's damage.
4. Clear every die off your mat. They return to your pool next turn.

### Recovering

From level 3, you may instead spend a die showing the recover symbol (Heat for both demo wrestlers) to gain 3 Health and clear your mat. Recovery cannot raise Health above its starting value.

### Example mats

| Level | Havel: climb / strike / damage | Brannigan: climb / strike / damage |
|---|---|---|
| 5 | Strike / Heat / 9 | Grapple / Heat / 10 |
| 4 | Guard / Aerial / 6 | Guard / Strike / 7 |
| 3 | Aerial / Grapple / 4 | Strike / Grapple / 4 |
| 2 | Grapple / Strike / 2 | Grapple / Strike / 2 |
| 1 | Strike / Guard / 1 | Grapple / Guard / 1 |

## Attacking and defending

There is no block roll. You defend with the dice you already have.

1. The attacker states the damage.
2. Every Guard showing on the defender's unspent free dice blocks 1 damage (Double Guard blocks 2, Wild blocks 1). The dice are not rerolled and are not used up: the same Guards block every attack that turn.
3. Each unblocked point removes 1 Health.
4. At 0 Health the wrestler is knocked out and the match ends.

Dice you spent on your own turn (on a strike, cleared from your mat, or returned from a used move) do not block until you next roll. So the dice you leave unspent at the end of your turn are your defence, and both players can see them.

The player going second rolls their dice at the start of the match so they have something to block with on the first turn.

**Desperation defence:** the defender may pull dice off the top of their mat, or discard a held move to free the dice locked on it. Any Guards showing on those dice count towards the block. Those dice do not go back where they were. If this drops the mat below level 4, the Super die is set aside afterwards.

## Move cards

- Either wrestler may buy and use any move in the Market.
- Hold at most 3 moves. You may discard a held move at any time to make room.
- Every move is single use. Discard it after it resolves.
- There is no limit on moves per turn. Moves can be chained.
- If a card's text contradicts these rules, the card wins.

### Paying for moves

| Cost type | How it works |
|---|---|
| Dice cost | Place free dice matching the card's symbols on it. The move is ready from your next turn. The dice stay **locked** on it until you use or discard the move, then return to your pool (spent for that turn, or counted towards the block if used while defending) |
| Health cost | Pay the Health. The move is ready immediately |
| Your own signature | Pay only the highlighted symbol. Your opponent pays the full cost |

### Scout the Market

Pay 1 Health to discard all Market cards and deal 3 new ones. Useful for burying your opponent's signature.

### Shared moves in the demo (14)

| Move | Cost | Effect |
|---|---|---|
| Forearm Shot | Strike | Attack for 2 |
| Running Knee | Strike, Aerial | Attack for 3 |
| Snap Suplex | Grapple, Grapple | Attack for 4 |
| All In | 2 Health | Attack for 3 |
| Heavy Hands | Strike | Your next attack this turn deals +2 |
| Feint | Aerial | Your next attack this turn ignores 2 of the defender's Guards |
| Leg Sweep | Grapple | Knock the top die off your opponent's mat |
| Catch Your Breath | Guard, Guard | Recover 3 Health |
| Reset | Guard | Reroll all your unspent dice at no Health cost |
| Read the Opening | Heat | Turn one of your unspent dice Wild |
| Flying Elbow | Aerial, Aerial | Attack for 4 |
| Grit | 1 Health | Turn one of your unspent dice Wild |
| Brace | Guard | When you block: add 2 Guards |
| Reversal | Grapple, Guard | When you block: afterwards the attacker loses 2 Health |

### Signature moves in the demo

The owner pays only the first symbol.

| Wrestler | Move | Cost | Effect |
|---|---|---|---|
| Havel | Textbook Suplex | Grapple, Strike | Attack for 5 |
| Havel | Ring General | Guard, Heat | Recover 2 Health, then reroll all unspent dice for free |
| Havel | Clean Break | Aerial, Guard | When you block: add 3 Guards |
| Brannigan | Freight Train | Strike, Grapple | Attack for 6 |
| Brannigan | Iron Grip | Grapple, Heat | Knock the top 2 dice off your opponent's mat |
| Brannigan | Big Finish | Strike, Heat | Your next attack this turn deals +3 |

Attacks from moves do not clear your mat. A die freed by discarding a move on your own turn counts as spent for that turn.

## Wrestlers

A wrestler is defined by five things. The creator edits exactly these.

1. **Health** (18 to 22)
2. **Mat** (the climb symbol, strike symbol and damage for each of the 5 levels)
3. **Recover space** (symbol and amount)
4. **Trait** (one passive from a fixed list)
5. **Signatures** (3 moves built from effect templates)

### Creator budget

Custom wrestlers are kept fair by a **sparring test** rather than a fixed points budget. In the creator you choose the name, style and colour, each level's climb symbol, strike symbol and damage (level 1: 1 to 2, level 2: 2 to 3, level 3: 3 to 5, level 4: 5 to 7, level 5: 8 to 10), recovery of 2 or 3, one trait or none, and three different signature effects with your own names and dice costs. Guard is allowed as a climb symbol at any level but as a strike symbol only at level 1. You do not choose Health. When you save, the game plays the build against the eight starters in 960 simulated matches and sets Health (14 to 30) where it wins about half. A build that still wins too often at 14 Health is refused. While you edit, the screen shows an estimate. A points formula alone was tried first and was not accurate enough: about a third of random builds landed outside a 42 to 58 win rate. With the sparring test, 18 random builds checked with an independent 1,200 matches each all won between 46.5% and 55.9%.

### Starter roster (original characters, grounded sporting tone)

All eight are built. Each also brings 3 signature moves to the shared deck.

| Wrestler | Style | Health | Strike damage, levels 1 to 5 | Trait |
|---|---|---|---|---|
| Tomas Havel | All-rounder | 19 | 1, 2, 4, 6, 9 | None. The most varied mat |
| Cole Brannigan | Powerhouse | 19 | 1, 2, 4, 7, 10 | None. The heaviest top level |
| Dez Okoro | High flyer | 23 | 2, 3, 4, 7, 10 | Hang Time: unlocks the Super die at level 3 |
| Ruth Calloway | Brawler | 25 | 2, 3, 5, 7, 9 | Heavy Leather: mat strikes always deal at least 1 |
| Ines Vidal | Submission specialist | 23 | 1, 2, 4, 5, 8 | Wear Them Down: mat strikes knock the top die off the opponent's mat |
| Mika Sorensen | Technician | 23 | 1, 2, 3, 5, 8 | Ring IQ: starts with a free Dig Deep |
| Jun Arakaki | Striker | 22 | 1, 3, 5, 7, 10 | Pinpoint: mat strikes ignore 1 Guard |
| Priya Nair | Counter wrestler | 21 | 1, 2, 3, 5, 8 | Make Them Miss: a clean block costs the attacker 1 Health |

Each wrestler's full mat (climb and strike symbols) and signature moves are shown on the wrestler select screen and defined in `src/engine/wrestlers.ts`.

Health differs because mats differ in difficulty: Guard appears twice on every die, so mats that climb or strike with Guard fill faster and are given lower damage or Health.

## Winning

The opponent reaches 0 Health. Two-player matches only for now.

## How the original concept items map

| You asked for | Where it lives |
|---|---|
| Move selection | Choosing how to split dice between the mat, Market and held moves |
| Dice for success and damage | The roll decides what you can afford. The block roll decides damage taken |
| Health and stamina | Health. Dig Deep spends Health as stamina |
| Momentum or finisher meter | The mat and Super die |
| Signature and finisher moves | Signature cards, and level 5 as each wrestler's finisher |
| Pins, submissions, kick-outs | Not core, because the reference ends by knockout. Offered as an optional variant in OPEN_QUESTIONS.md |
| Turn order | Alternating turns, coin flip to start |

## Target match length

10 to 15 minutes. Across all 28 pairings of the eight wrestlers (computer vs computer, 500 matches each), every wrestler wins between 48.7% and 51.5% overall, no single pairing is worse than 42 to 58, the first player wins 48.5%, and the median match is 11.5 turns per player. With no limit on dice placed per turn, a level 5 strike can land on a player's first turn.
