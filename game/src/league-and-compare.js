// Leaderboard + version comparison, both driven by the real duel engine.
// roundRobinLeague: every pair of built-in bots duels on each seed (a duel already
// plays both seat orders), league points 3 per win / 1 per draw, average score.
// compareBotVersions: version X and Y face the SAME opponents on the SAME seeds;
// the result lists every order whose winner or points changed between versions.
import { runDuel } from './duel-engine.js';

export function roundRobinLeague(bots, seeds) {
  const table = new Map(
    bots.map((b) => [b.id, { bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0 }]),
  );
  const matrix = {}; // matrix[aId][bId] = { wins, draws, losses } from a's side
  for (const a of bots) {
    matrix[a.id] = {};
    for (const b of bots) if (a.id !== b.id) matrix[a.id][b.id] = { wins: 0, draws: 0, losses: 0 };
  }
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const a = bots[i];
      const b = bots[j];
      for (const seed of seeds) {
        const duel = runDuel(a, b, seed);
        const ra = table.get(a.id);
        const rb = table.get(b.id);
        ra.played++;
        rb.played++;
        ra.scoreFor += duel.totals[a.id];
        ra.scoreAgainst += duel.totals[b.id];
        rb.scoreFor += duel.totals[b.id];
        rb.scoreAgainst += duel.totals[a.id];
        if (duel.winnerBotId === a.id) {
          ra.wins++; rb.losses++; ra.points += 3;
          matrix[a.id][b.id].wins++; matrix[b.id][a.id].losses++;
        } else if (duel.winnerBotId === b.id) {
          rb.wins++; ra.losses++; rb.points += 3;
          matrix[b.id][a.id].wins++; matrix[a.id][b.id].losses++;
        } else {
          ra.draws++; rb.draws++; ra.points += 1; rb.points += 1;
          matrix[a.id][b.id].draws++; matrix[b.id][a.id].draws++;
        }
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avgScore: r.played ? r.scoreFor / r.played : 0, avgAgainst: r.played ? r.scoreAgainst / r.played : 0 }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore);
  return { rows, matrix, seeds: [...seeds], duelsPlayed: rows.reduce((s, r) => s + r.played, 0) / 2 };
}

function changedOrdersBetween(duelX, duelY, versionX, versionY, opponent) {
  const changed = [];
  for (let p = 0; p < 2; p++) {
    for (let i = 0; i < duelX.playings[p].rows.length; i++) {
      const rx = duelX.playings[p].rows[i];
      const ry = duelY.playings[p].rows[i];
      const xWon = rx.winnerBotId === versionX.id;
      const yWon = ry.winnerBotId === versionY.id;
      const xPoints = xWon ? rx.points : 0;
      const yPoints = yWon ? ry.points : 0;
      if (xWon === yWon && xPoints === yPoints) continue;
      const bidOf = (row, id) => row.bids.find((b) => b.botId === id).bid;
      changed.push({
        opponentName: opponent.name,
        seed: duelX.seed,
        playing: p + 1,
        orderIndex: i,
        size: rx.size,
        ceiling: rx.ceiling,
        bidX: bidOf(rx, versionX.id),
        bidY: bidOf(ry, versionY.id),
        winnerX: rx.winnerBotId === versionX.id ? versionX.name : rx.winnerBotId === opponent.id ? opponent.name : 'nobody',
        winnerY: ry.winnerBotId === versionY.id ? versionY.name : ry.winnerBotId === opponent.id ? opponent.name : 'nobody',
        pointsX: xPoints,
        pointsY: yPoints,
        delta: yPoints - xPoints,
      });
    }
  }
  return changed;
}

export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const perOpponent = [];
  const changedOrders = [];
  const totals = {
    x: { wins: 0, draws: 0, losses: 0, score: 0, opponentScore: 0 },
    y: { wins: 0, draws: 0, losses: 0, score: 0, opponentScore: 0 },
  };
  for (const opponent of opponents) {
    const row = {
      opponent,
      x: { wins: 0, draws: 0, losses: 0, score: 0, opponentScore: 0 },
      y: { wins: 0, draws: 0, losses: 0, score: 0, opponentScore: 0 },
    };
    for (const seed of seeds) {
      const duelX = runDuel(versionX, opponent, seed);
      const duelY = runDuel(versionY, opponent, seed);
      for (const [side, duel, version] of [['x', duelX, versionX], ['y', duelY, versionY]]) {
        const agg = row[side];
        agg.score += duel.totals[version.id];
        agg.opponentScore += duel.totals[opponent.id];
        if (duel.winnerBotId === version.id) agg.wins++;
        else if (duel.winnerBotId === opponent.id) agg.losses++;
        else agg.draws++;
      }
      changedOrders.push(...changedOrdersBetween(duelX, duelY, versionX, versionY, opponent));
    }
    for (const side of ['x', 'y']) {
      for (const key of ['wins', 'draws', 'losses', 'score', 'opponentScore']) totals[side][key] += row[side][key];
    }
    perOpponent.push(row);
  }
  // Biggest swings first; among equals, orders where the bid itself changed
  // (a same-bid flip comes from the capacity path earlier orders took).
  changedOrders.sort(
    (a, b) => Math.abs(b.delta) - Math.abs(a.delta) || Number(b.bidX !== b.bidY) - Number(a.bidX !== a.bidY),
  );
  return { versionX, versionY, opponents, seeds: [...seeds], perOpponent, totals, changedOrders };
}
