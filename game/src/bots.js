// THE BOT INTERFACE — a BotArena bot is a plain object:
//   { id: 'my-bot', name: 'MyBot', blurb: 'one line', bidForOrder(state) { ... } }
// bidForOrder(state) receives ONLY what a bot may see on an order and returns one
// hidden integer bid, or 'pass'. state = { orderIndex, ordersLeft, orderSize,
// ceiling, costPerUnit (3), cost, capacityLeft, seat ('A'|'B'), playing (1|2),
// random01 } where random01 is a deterministic [0,1) value for this bot and order
// (same seed + same bot + same order => same value, so duels replay exactly).
// A bid counts only if cost < bid <= ceiling and capacityLeft >= orderSize;
// the lowest valid bid wins, equal bids go to Seat A. Add a bot by adding one
// object like these to BUILT_IN_BOTS below — every screen picks it up.
export function clampBid(bid, state) {
  if (state.capacityLeft < state.orderSize) return 'pass';
  if (state.ceiling <= state.cost) return 'pass';
  return Math.max(state.cost + 1, Math.min(state.ceiling, Math.round(bid)));
}

// Sprint: bids low on everything it can carry — cost plus 30% of the headroom.
// Wins volume early, then runs out of capacity while rivals take the late orders.
export const sprintBot = {
  id: 'sprint',
  name: 'Sprint',
  blurb: 'Bids low (cost + 30% of headroom) on every order it can carry — volume over margin.',
  bidForOrder(state) {
    const headroom = state.ceiling - state.cost;
    return clampBid(state.cost + Math.max(1, Math.round(headroom * 0.3)), state);
  },
};

// Marge: bids for margin — asks 70% of the headroom above cost, every time.
// Earns well when it wins, but Sprint and friends undercut it often.
export const margeBot = {
  id: 'marge',
  name: 'Marge',
  blurb: 'Margin first: bids cost + 70% of the headroom to the ceiling.',
  bidForOrder(state) {
    const headroom = state.ceiling - state.cost;
    return clampBid(state.cost + Math.max(1, Math.round(headroom * 0.7)), state);
  },
};

// Taktik v1: adapts its margin per unit to how scarce its capacity is. Plenty of
// capacity for the orders left => bid low; capacity tight => demand more per unit.
export const taktikV1Bot = {
  id: 'taktik-v1',
  name: 'Taktik v1',
  blurb: 'Margin per unit follows capacity scarcity: low bids while capacity is plentiful, higher as it tightens.',
  bidForOrder(state) {
    if (state.capacityLeft < state.orderSize || state.ceiling <= state.cost) return 'pass';
    const capacityPerOrder = state.capacityLeft / state.ordersLeft;
    const marginPerUnit = capacityPerOrder > 1.2 ? 0.6 : capacityPerOrder > 0.7 ? 1.2 : 2.0;
    return clampBid(state.cost + Math.max(1, Math.round(state.orderSize * marginPerUnit)), state);
  },
};

// Taktik v2: v1's scarcity sense, plus two upgrades — it passes on thin orders
// while capacity is scarce (saving units for richer ceilings) and shades its bid
// down on rich orders so a margin-hungry rival cannot steal them cheaply.
export const taktikV2Bot = {
  id: 'taktik-v2',
  name: 'Taktik v2',
  blurb: 'v1 + passes thin orders while capacity is scarce, shades bids down on rich ceilings.',
  bidForOrder(state) {
    if (state.capacityLeft < state.orderSize || state.ceiling <= state.cost) return 'pass';
    const headroom = state.ceiling - state.cost;
    const headroomPerUnit = headroom / state.orderSize;
    const capacityPerOrder = state.capacityLeft / state.ordersLeft;
    const scarce = capacityPerOrder < 0.8;
    const late = state.ordersLeft <= 6;
    if (scarce && !late && headroomPerUnit < 1.2) return 'pass';
    let marginPerUnit = capacityPerOrder > 1.2 ? 0.7 : capacityPerOrder > 0.7 ? 1.2 : 2.0;
    if (headroomPerUnit >= 3) marginPerUnit = Math.min(marginPerUnit, 1.6);
    if (late && state.capacityLeft >= state.orderSize * 2) marginPerUnit = Math.min(marginPerUnit, 0.9);
    return clampBid(state.cost + Math.max(1, Math.round(state.orderSize * marginPerUnit)), state);
  },
};

// Zufall-fix: seeded pseudo-random bids — a fixed fraction of the headroom drawn
// from state.random01, with an occasional pass. Deterministic: same seed, same bids.
export const zufallFixBot = {
  id: 'zufall-fix',
  name: 'Zufall-fix',
  blurb: 'Seeded pseudo-random: bids a fixed-random share of the headroom, sometimes passes.',
  bidForOrder(state) {
    if (state.capacityLeft < state.orderSize || state.ceiling <= state.cost) return 'pass';
    if (state.random01 < 0.12) return 'pass';
    const headroom = state.ceiling - state.cost;
    return clampBid(state.cost + 1 + Math.floor(state.random01 * headroom), state);
  },
};

export const BUILT_IN_BOTS = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallFixBot];

export function botById(id) {
  return BUILT_IN_BOTS.find((b) => b.id === id) ?? BUILT_IN_BOTS[0];
}
