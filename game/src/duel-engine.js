// BotArena duel engine: sealed-bid delivery orders, exactly the sponsor's rules.
// 30 orders (1-5 units, ceiling 8-28) · each bot starts a playing with 24 capacity ·
// a bid is valid only above cost (3/unit), at or below the ceiling, with capacity to
// cover it · lowest valid bid wins, equal bids go to Seat A (fixed seat priority) ·
// the winner spends the capacity and earns bid minus cost · the same 30 orders are
// played twice with the seats swapped, capacity reset to 24 · higher total wins.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'A'; // fixed: Seat A wins equal bids, shown on every screen

// Deterministic 32-bit hash of any seed text, so a seed typed in the UI always
// rebuilds the identical order sequence and the identical duel log.
export function seedToUint32(seed) {
  const text = String(seed);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Small fast PRNG (mulberry32): same seed, same stream, in every browser and Node.
export function mulberry32(seedUint) {
  let a = seedUint >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 delivery orders a seed stands for: size 1-5 units, ceiling 8-28 points.
// Most ceilings sit near the order's cost (headroom -2..+10, so thin orders can be
// unbiddable and capacity choices matter); about one order in eight is a rich
// 24-28 point ceiling worth fighting over. Tuned by simulation over 300 seeds so
// all five built-in bots win some duels and Taktik v2 genuinely beats v1.
export function ordersFromSeed(seed) {
  const rng = mulberry32(seedToUint32('botarena-orders:' + seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    let ceiling;
    if (rng() < 0.12) ceiling = 24 + Math.floor(rng() * 5); // rich order, 24-28
    else ceiling = Math.min(28, Math.max(8, size * COST_PER_UNIT + Math.floor(rng() * 13) - 2));
    orders.push({ index: i, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

// A per-bot, per-order deterministic random in [0,1): Zufall-fix uses it, and it is
// part of the visible state the engine hands a bot (see bots.js for the interface).
export function botRandom01(seed, botId, orderIndex) {
  const rng = mulberry32(seedToUint32(`botarena-rng:${seed}:${botId}:${orderIndex}`));
  return rng();
}

// Why a bid counts or not. Returns { valid, problem } where problem is one of
// 'pass' | 'not-integer' | 'at-or-below-cost' | 'above-ceiling' | 'no-capacity'.
export function validateBid(bid, order, capacityLeft) {
  if (bid === 'pass' || bid === null || bid === undefined) return { valid: false, problem: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, problem: 'not-integer' };
  if (bid <= order.cost) return { valid: false, problem: 'at-or-below-cost' };
  if (bid > order.ceiling) return { valid: false, problem: 'above-ceiling' };
  if (capacityLeft < order.size) return { valid: false, problem: 'no-capacity' };
  return { valid: true, problem: null };
}

function visibleState(seed, bot, order, capacityLeft, seat, playing) {
  return {
    orderIndex: order.index,
    ordersLeft: ORDERS_PER_DUEL - order.index, // including this order
    orderSize: order.size,
    ceiling: order.ceiling,
    costPerUnit: COST_PER_UNIT,
    cost: order.cost,
    capacityLeft,
    seat,
    playing,
    random01: botRandom01(seed, bot.id, order.index),
  };
}

function bidProblemText(problem, order) {
  switch (problem) {
    case 'pass': return 'passed';
    case 'not-integer': return 'bid was not a whole number';
    case 'at-or-below-cost': return `bid not above cost ${order.cost}`;
    case 'above-ceiling': return `bid above ceiling ${order.ceiling}`;
    case 'no-capacity': return 'not enough capacity left';
    default: return problem;
  }
}

// One playing of the 30 orders: seatBotA sits in Seat A (priority), seatBotB in B.
export function playOrdersOnce(seed, orders, seatBotA, seatBotB, playing) {
  const seats = [
    { seat: 'A', bot: seatBotA, capacityLeft: START_CAPACITY, score: 0 },
    { seat: 'B', bot: seatBotB, capacityLeft: START_CAPACITY, score: 0 },
  ];
  const rows = [];
  for (const order of orders) {
    const bids = seats.map((s) => {
      const raw = s.bot.bidForOrder(visibleState(seed, s.bot, order, s.capacityLeft, s.seat, playing));
      const check = validateBid(raw, order, s.capacityLeft);
      return { seat: s.seat, botId: s.bot.id, botName: s.bot.name, bid: raw ?? 'pass', valid: check.valid, problem: check.problem };
    });
    const valid = bids.filter((b) => b.valid);
    let winnerSeat = null;
    let reason;
    if (valid.length === 0) {
      reason = `No valid bid (${bids.map((b) => `${b.botName} ${bidProblemText(b.problem, order)}`).join('; ')}) — order goes to nobody.`;
    } else if (valid.length === 1) {
      winnerSeat = valid[0].seat;
      const loser = bids.find((b) => !b.valid);
      reason = `${valid[0].botName} wins unopposed: ${loser.botName} ${bidProblemText(loser.problem, order)}.`;
    } else if (bids[0].bid === bids[1].bid) {
      winnerSeat = SEAT_PRIORITY;
      reason = `Equal bids of ${bids[0].bid} — fixed seat priority gives the order to Seat ${SEAT_PRIORITY} (${bids[0].botName}).`;
    } else {
      winnerSeat = bids[0].bid < bids[1].bid ? 'A' : 'B';
      const w = bids[winnerSeat === 'A' ? 0 : 1];
      const l = bids[winnerSeat === 'A' ? 1 : 0];
      reason = `${w.botName} bids ${w.bid}, under ${l.botName}'s ${l.bid} — lowest valid bid wins.`;
    }
    let points = 0;
    if (winnerSeat) {
      const winner = seats[winnerSeat === 'A' ? 0 : 1];
      const winningBid = bids[winnerSeat === 'A' ? 0 : 1].bid;
      points = winningBid - order.cost;
      winner.capacityLeft -= order.size;
      winner.score += points;
      reason += ` Earns ${winningBid} − cost ${order.cost} = ${points} pts, capacity −${order.size}.`;
    }
    rows.push({
      playing,
      orderIndex: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      bids,
      winnerSeat,
      winnerBotId: winnerSeat ? seats[winnerSeat === 'A' ? 0 : 1].bot.id : null,
      points,
      reason,
      capacityAfter: { A: seats[0].capacityLeft, B: seats[1].capacityLeft },
      scoreAfter: { A: seats[0].score, B: seats[1].score },
    });
  }
  return {
    playing,
    seatA: { botId: seatBotA.id, botName: seatBotA.name, score: seats[0].score, capacityLeft: seats[0].capacityLeft },
    seatB: { botId: seatBotB.id, botName: seatBotB.name, score: seats[1].score, capacityLeft: seats[1].capacityLeft },
    rows,
  };
}

// A full duel: the seed's 30 orders played twice, seats swapped, capacity reset.
// Totals add both playings; the higher total wins, equal totals draw.
export function runDuel(botX, botY, seed) {
  const orders = ordersFromSeed(seed);
  const first = playOrdersOnce(seed, orders, botX, botY, 1);
  const second = playOrdersOnce(seed, orders, botY, botX, 2);
  const totalX = first.seatA.score + second.seatB.score;
  const totalY = first.seatB.score + second.seatA.score;
  const duel = {
    seed: String(seed),
    botX: { id: botX.id, name: botX.name },
    botY: { id: botY.id, name: botY.name },
    seatPriority: SEAT_PRIORITY,
    orders,
    playings: [first, second],
    totals: { [botX.id]: totalX, [botY.id]: totalY },
    winnerBotId: totalX === totalY ? null : totalX > totalY ? botX.id : botY.id,
  };
  duel.logHash = duelLogHash(duel);
  return duel;
}

// Short stable hash of the whole duel log (orders, bids, winners, scores).
// Same seed + same bots => same hash; any changed bid changes it.
export function duelLogHash(duel) {
  const canonical = JSON.stringify({
    seed: duel.seed,
    x: duel.botX.id,
    y: duel.botY.id,
    orders: duel.orders.map((o) => [o.size, o.ceiling]),
    rows: duel.playings.flatMap((p) =>
      p.rows.map((r) => [r.playing, r.orderIndex, r.bids[0].bid, r.bids[1].bid, r.winnerSeat, r.points]),
    ),
    totals: duel.totals,
  });
  let h1 = 0xdeadbeef ^ seedToUint32(canonical.length);
  let h2 = 0x41c6ce57 ^ seedToUint32(canonical.length);
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

// Flat list of all 60 order rows (playing 1 then playing 2), for step-through UIs.
export function allDuelRows(duel) {
  return [...duel.playings[0].rows, ...duel.playings[1].rows];
}
