# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/sura19/botarena-entry/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/sura19/botarena-entry/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies duel over sealed-bid delivery orders. A developer watches the
duel live, replays it order by order from its seed, checks the round-robin leaderboard, and
compares two versions of a bot on identical opponents and seeds.

## The duel rules

- A duel is exactly **30 delivery orders**; each needs **1–5 capacity units** and pays at most
  a **ceiling of 8–28 points**.
- Each bot starts a playing with **24 capacity units**. Cost is **3 points per unit**.
- On every order both bots see the order size, the ceiling and their own remaining capacity;
  each submits one **hidden integer bid, or passes**.
- A bid is valid only **above cost**, **at or below the ceiling**, with **enough capacity**.
  An order with no valid bid goes to nobody.
- The **lowest valid bid wins**; equal bids go to the fixed seat priority: **Seat A**
  (shown on every screen). The winner spends the capacity and earns **bid − cost**.
- The same 30 orders are played **twice with the seats swapped**, capacity reset to 24 each
  playing. The higher total score wins the duel; equal totals draw.
- **Deterministic:** the same seed and the same two bots always produce the identical duel
  log. The seed and a short log hash (`SEED 42137 · LOG #…`) are shown big on the Arena and
  Replay screens.

## Open the app

No build step, no network requests, no external fonts or scripts. Serve `game/` with any
static HTTP server and open it in desktop Chrome:

```sh
node serve.ts            # serves game/ on http://localhost:8080
# or: python3 -m http.server -d game 8080
```

Then open <http://localhost:8080>. (ES modules need HTTP; double-clicking `index.html`
will not load them in Chrome.)

## Screens

1. **Arena — live duel:** pick Bot X, Bot Y and a seed; play, pause, step forward/back order
   by order. Both revealed bids, the winner, capacity left (24 pips) and running score are
   always visible; click any order in the strip to jump there.
2. **Replay from seed:** reopen any finished duel from its seed, step through all 60 orders
   (slider, buttons, or the clickable log), with a "Why" explanation per order — lowest bid,
   pass, invalid bid, or Seat A tie priority.
3. **Leaderboard:** round-robin of all built-in bots — every pair, both seat orders (each
   duel plays both), over a chosen seed range. W/D/L, league points (3/1), average score
   and average against, plus a head-to-head matrix.
4. **Compare versions:** bot version X vs Y against the same three opponents on the same
   seeds — score difference, duel W/D/L, and the list of orders where the result changed
   (bid X → Y, winner X → Y, points delta), biggest swings first.
5. **Developer:** the bot interface, the built-in roster, and JSON export/import of a full
   duel log. Import re-runs the duel from its seed and verifies the log hash before opening
   it in Replay, so an edited log is rejected.

## Bot interface

A bot is a plain JavaScript object. `bidForOrder(state)` receives only what a bot may see
and returns one hidden integer bid, or `'pass'`:

```js
export const myBot = {
  id: 'my-bot',
  name: 'MyBot',
  blurb: 'What my strategy does, in one line.',
  bidForOrder(state) {
    // state = { orderIndex, ordersLeft, orderSize, ceiling,
    //           costPerUnit: 3, cost, capacityLeft,
    //           seat: 'A' | 'B', playing: 1 | 2, random01 }
    if (state.capacityLeft < state.orderSize) return 'pass';
    if (state.ceiling <= state.cost) return 'pass'; // no legal bid exists
    return state.cost + 2; // valid: cost < bid <= ceiling
  },
};
```

`random01` is a deterministic value in [0, 1) for this seed + bot + order, so even a
pseudo-random bot replays exactly. A bid at/below cost, above the ceiling, non-integer, or
without capacity is invalid and cannot win.

**Add a bot:** append one object like the above to `BUILT_IN_BOTS` in `game/src/bots.js`.
Arena, Replay, Leaderboard and Compare pick it up automatically — no other wiring.

Built-in bots (all deterministic):

- **Sprint** — bids low (cost + 30% of headroom) on everything it can carry; volume first.
- **Marge** — margin first: cost + 70% of the headroom to the ceiling.
- **Taktik v1** — margin per unit follows capacity scarcity vs orders left.
- **Taktik v2** — v1 plus: passes thin orders while capacity is scarce, shades bids down on
  rich ceilings, spends leftover capacity late. (Compare screen: v2 vs v1.)
- **Zufall-fix** — seeded pseudo-random share of the headroom, occasional pass.

## Duel-log JSON

Export (Developer screen) writes `botarena-duel-log/v1`: seed, seat priority, both bots,
the 30 orders, every bid/winner/reason of both playings, totals, winner and `logHash`.
Import accepts that format, re-runs the duel from the seed with the named built-in bots,
and only opens the replay if the recomputed hash matches the log's hash.

## Layout

- `game/index.html` — page shell (header, rules strip, screen tabs)
- `game/src/duel-engine.js` — orders from seed, bid validation, duel runner, log hash
- `game/src/bots.js` — the bot interface and the five built-in bots
- `game/src/league-and-compare.js` — round-robin leaderboard, version comparison
- `game/src/duel-log-json.js` — duel-log JSON export/import with hash verification
- `game/src/app.js`, `game/src/styles.css` — the five screens
- `main.ts` — entry program (Node 22, stdlib only): copies `game/` + `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via the vendored
  `vendor/makefun-game.ts` (make.fun's library, byte-identical to the kit).
- `serve.ts` — tiny static server for local play.

MIT licensed; see `LICENSE`. No real money, tokens, wallets, sign-in, tracking, or network
requests anywhere in the app.
