// Duel-log JSON export and import for the developer page.
// exportDuelLogJson(duel) -> a self-contained JSON string: seed, bots, the 30
// orders, every bid/winner/reason of both playings, totals and the log hash.
// importDuelLogJson(text, bots) -> parses and validates that shape, then RE-RUNS
// the duel from its seed and checks the hash, so an imported log is proven to be
// the duel it claims to be before the replay screen opens it.
import { runDuel, ORDERS_PER_DUEL } from './duel-engine.js';

export const DUEL_LOG_FORMAT = 'botarena-duel-log/v1';

export function exportDuelLogJson(duel) {
  return JSON.stringify(
    {
      format: DUEL_LOG_FORMAT,
      seed: duel.seed,
      seatPriority: duel.seatPriority,
      botX: duel.botX,
      botY: duel.botY,
      orders: duel.orders,
      playings: duel.playings,
      totals: duel.totals,
      winnerBotId: duel.winnerBotId,
      logHash: duel.logHash,
    },
    null,
    2,
  );
}

export function importDuelLogJson(text, bots) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That is not valid JSON.' };
  }
  if (!data || data.format !== DUEL_LOG_FORMAT) {
    return { ok: false, error: `Expected a ${DUEL_LOG_FORMAT} log (use Export on a duel first).` };
  }
  if (!Array.isArray(data.orders) || data.orders.length !== ORDERS_PER_DUEL) {
    return { ok: false, error: `A duel log holds exactly ${ORDERS_PER_DUEL} orders.` };
  }
  const botX = bots.find((b) => b.id === data.botX?.id);
  const botY = bots.find((b) => b.id === data.botY?.id);
  if (!botX || !botY) {
    return { ok: false, error: 'The log names a bot this app does not ship; add it to BUILT_IN_BOTS first.' };
  }
  const rerun = runDuel(botX, botY, data.seed);
  if (rerun.logHash !== data.logHash) {
    return {
      ok: false,
      error: `Hash mismatch: log says ${data.logHash}, re-running seed ${data.seed} gives ${rerun.logHash}. The log was edited or the bots changed.`,
    };
  }
  return { ok: true, duel: rerun, importedHash: data.logHash };
}
