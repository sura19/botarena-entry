// BotArena app: five screens over one real duel engine (duel-engine.js).
// 1 Arena live duel · 2 Replay from seed · 3 Round-robin leaderboard ·
// 4 Compare bot versions · 5 Developer page (bot interface + JSON export/import).
// No network, no storage: every screen is computed from seeds by the engine.
import { runDuel, allDuelRows, START_CAPACITY } from './duel-engine.js';
import { BUILT_IN_BOTS, botById } from './bots.js';
import { roundRobinLeague, compareBotVersions } from './league-and-compare.js';
import { exportDuelLogJson, importDuelLogJson } from './duel-log-json.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('screen') || 'arena',
  arena: { xId: params.get('x') || 'taktik-v2', yId: params.get('y') || 'marge', seed: params.get('seed') || '42137', step: Number(params.get('step') || 0), playing: false, timer: null },
  replay: { xId: 'taktik-v2', yId: 'marge', seed: params.get('seed') || '42137', step: Number(params.get('rstep') || 41) },
  league: { baseSeed: 1000, count: 10, result: null },
  compare: { xId: 'taktik-v1', yId: 'taktik-v2', oppIds: ['sprint', 'marge', 'zufall-fix'], baseSeed: 2000, count: 12, result: null },
  dev: { exportText: '', importText: '', message: '', messageOk: true },
};
state.arena.duel = runDuel(botById(state.arena.xId), botById(state.arena.yId), state.arena.seed);
state.replay.duel = runDuel(botById(state.replay.xId), botById(state.replay.yId), state.replay.seed);

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const botOptions = (selected) =>
  BUILT_IN_BOTS.map((b) => `<option value="${b.id}"${b.id === selected ? ' selected' : ''}>${esc(b.name)}</option>`).join('');

// Everything a step-through screen needs at `step` revealed orders (0..60).
function duelView(duel, step) {
  const rows = allDuelRows(duel);
  const clamped = Math.max(0, Math.min(60, step));
  const current = clamped > 0 ? rows[clamped - 1] : null;
  const next = clamped < 60 ? rows[clamped] : null;
  const playing = current ? current.playing : 1;
  const seatOf = (botId) => (playing === 1 ? (botId === duel.botX.id ? 'A' : 'B') : botId === duel.botX.id ? 'B' : 'A');
  const totals = { [duel.botX.id]: 0, [duel.botY.id]: 0 };
  const playingScores = { 1: { [duel.botX.id]: 0, [duel.botY.id]: 0 }, 2: { [duel.botX.id]: 0, [duel.botY.id]: 0 } };
  for (let i = 0; i < clamped; i++) {
    if (rows[i].winnerBotId) {
      totals[rows[i].winnerBotId] += rows[i].points;
      playingScores[rows[i].playing][rows[i].winnerBotId] += rows[i].points;
    }
  }
  const capacityOf = (botId) => (current ? current.capacityAfter[seatOf(botId)] : START_CAPACITY);
  const bidOf = (botId) => (current ? current.bids.find((b) => b.botId === botId) : null);
  return { rows, step: clamped, current, next, playing, seatOf, totals, playingScores, capacityOf, bidOf, finished: clamped === 60 };
}

function bidHtml(bid) {
  if (!bid) return `<div class="bid pass">—</div><div class="bid-note">hidden bid</div>`;
  if (bid.bid === 'pass') return `<div class="bid pass">PASS</div><div class="bid-note">no bid this order</div>`;
  if (!bid.valid) return `<div class="bid invalid">${bid.bid}</div><div class="bid-note bad">invalid: ${esc(bid.problem.replaceAll('-', ' '))}</div>`;
  return `<div class="bid">${bid.bid}</div><div class="bid-note">hidden bid, revealed</div>`;
}

function botCardHtml(duel, view, bot, side) {
  const seat = view.seatOf(bot.id);
  const bid = view.bidOf(bot.id);
  const isWinner = view.current && view.current.winnerBotId === bot.id;
  const capacity = view.capacityOf(bot.id);
  const pips = Array.from({ length: START_CAPACITY }, (_, i) => `<span class="pip${i < capacity ? ' on' : ''}"></span>`).join('');
  return `<section class="bot-card ${side}${isWinner ? ' winner' : ''}">
    ${isWinner ? `<div class="winner-flag">★ wins order +${view.current.points} pts</div>` : ''}
    <div class="bot-head"><span class="bot-name">${esc(bot.name)}</span>
      <span class="seat-badge${seat === 'A' ? ' priority' : ''}">Seat ${seat}${seat === 'A' ? ' · tie priority' : ''}</span></div>
    <div class="score-row">
      <div><div class="score-label">Score · playing ${view.playing}</div><div class="score">${view.playingScores[view.playing][bot.id]}</div></div>
      <div class="bid-box"><div class="score-label">Bid</div>${bidHtml(bid)}</div>
    </div>
    <div class="capacity"><div class="capacity-label"><span>Capacity left</span><b>${capacity} / ${START_CAPACITY} units</b></div>
    <div class="pips">${pips}</div></div>
  </section>`;
}

function orderCardHtml(duel, view) {
  const row = view.current || view.next;
  const units = Array.from({ length: row.size }, () => '<span class="unit">▦</span>').join('');
  const reason = view.current
    ? `<span class="why">Why:</span> ${esc(view.current.reason)}`
    : `<span class="why">Ready:</span> press Play or Step — both bots bid hidden, then bids reveal. Seat A wins equal bids.`;
  return `<section class="order-card">
    <div class="order-title">Playing ${row.playing}/2 · Order <b>${row.orderIndex + 1}</b>/30</div>
    <div class="units">${units}</div>
    <div class="order-facts">
      <div class="fact"><div class="v">${row.size}</div><div class="k">units</div></div>
      <div class="fact"><div class="v">${row.ceiling}</div><div class="k">ceiling pts</div></div>
      <div class="fact"><div class="v">${row.cost}</div><div class="k">cost 3/unit</div></div>
    </div>
    <div class="reason">${reason}</div>
  </section>`;
}

function stageHtml(duel, view) {
  return `<div class="stage">
    ${botCardHtml(duel, view, botById(duel.botX.id), 'x')}
    ${orderCardHtml(duel, view)}
    ${botCardHtml(duel, view, botById(duel.botY.id), 'y')}
  </div>`;
}

function stripHtml(duel, view, action) {
  const rowHtml = (playing) => {
    const cells = view.rows
      .filter((r) => r.playing === playing)
      .map((r) => {
        const idx = (playing - 1) * 30 + r.orderIndex;
        const cls = idx < view.step ? (r.winnerBotId === duel.botX.id ? 'x' : r.winnerBotId === duel.botY.id ? 'y' : 'none') : '';
        const title = idx < view.step ? `Order ${r.orderIndex + 1}: ${r.size}u ceiling ${r.ceiling}, bids ${r.bids[0].bid}/${r.bids[1].bid}` : `Order ${r.orderIndex + 1}: ${r.size}u ceiling ${r.ceiling}`;
        return `<button class="cell ${cls}${idx === view.step - 1 ? ' current' : ''}" data-action="${action}" data-step="${idx + 1}" title="${esc(title)}">${r.orderIndex + 1}</button>`;
      })
      .join('');
    const seatNote = playing === 1 ? `${esc(duel.botX.name)} = Seat A` : `${esc(duel.botY.name)} = Seat A ⇄ swapped`;
    return `<div class="strip-row"><span class="strip-label">Playing ${playing} · ${seatNote}</span>${cells}</div>`;
  };
  return `<div class="strip">${rowHtml(1)}${rowHtml(2)}
    <div class="legend">
      <span><span class="sw" style="background:var(--amber)"></span>${esc(duel.botX.name)} won</span>
      <span><span class="sw" style="background:var(--cyan)"></span>${esc(duel.botY.name)} won</span>
      <span><span class="sw" style="background:#232c47"></span>nobody (no valid bid)</span>
      <span>click any order to jump there</span>
    </div></div>`;
}

function totalsHtml(duel, view) {
  const x = duel.botX;
  const y = duel.botY;
  let verdict;
  if (view.finished) {
    verdict = duel.winnerBotId
      ? `🏆 ${esc(botById(duel.winnerBotId).name)} wins the duel ${Math.max(view.totals[x.id], view.totals[y.id])}–${Math.min(view.totals[x.id], view.totals[y.id])}`
      : `🤝 Draw ${view.totals[x.id]}–${view.totals[y.id]}`;
  } else {
    verdict = `Playing ${view.playing}/2 · seats ${view.playing === 1 ? 'as chosen' : 'swapped'} · capacity reset 24`;
  }
  const card = (bot, side) => `<div class="total-card ${side}"><div>
      <div class="name">${esc(bot.name)}</div>
      <div class="sub">playing 1: ${view.playingScores[1][bot.id]} · playing 2: ${view.playingScores[2][bot.id]}</div></div>
    <div class="pts">${view.totals[bot.id]}</div></div>`;
  return `<div class="totals">${card(x, 'x')}<div class="verdict${view.finished ? ' done' : ''}">${verdict}</div>${card(y, 'y')}</div>`;
}

function duelControlsHtml(prefix, s, view) {
  return `<div class="controls">
    <label>Bot X<select id="${prefix}-x">${botOptions(s.xId)}</select></label>
    <label>Bot Y<select id="${prefix}-y">${botOptions(s.yId)}</select></label>
    <label>Seed<input class="seed-input" id="${prefix}-seed" type="text" value="${esc(s.seed)}"></label>
    <button class="btn primary" data-action="${prefix}-new">${prefix === 'arena' ? '▶ New duel' : '↻ Replay'}</button>
    <button class="btn" data-action="${prefix}-back" ${view.step === 0 ? 'disabled' : ''}>◀ Step</button>
    ${prefix === 'arena' ? `<button class="btn" data-action="arena-play">${s.playing ? '⏸ Pause' : '▶ Play'}</button>` : ''}
    <button class="btn" data-action="${prefix}-fwd" ${view.finished ? 'disabled' : ''}>Step ▶</button>
    <button class="btn" data-action="${prefix}-end">To end ⏩</button>
    <span class="progress">order <b>${view.step}</b> / 60</span>
  </div>`;
}

function renderArena() {
  const s = state.arena;
  const view = duelView(s.duel, s.step);
  app.innerHTML = duelControlsHtml('arena', s, view) + stageHtml(s.duel, view) + stripHtml(s.duel, view, 'arena-jump') + totalsHtml(s.duel, view);
}

function renderReplay() {
  const s = state.replay;
  const view = duelView(s.duel, s.step);
  const logRows = view.rows
    .map((r, i) => {
      const winner = r.winnerBotId ? esc(botById(r.winnerBotId).name) : 'nobody';
      return `<tr data-action="replay-jump" data-step="${i + 1}" class="${i === view.step - 1 ? 'current' : ''}">
        <td>${r.playing}.${r.orderIndex + 1}</td><td>${r.size}u</td><td>≤${r.ceiling}</td>
        <td>${esc(r.bids[0].botName)} ${r.bids[0].bid}</td><td>${esc(r.bids[1].botName)} ${r.bids[1].bid}</td>
        <td>${winner}${r.points ? ` +${r.points}` : ''}</td><td>${r.capacityAfter.A}/${r.capacityAfter.B}</td></tr>`;
    })
    .join('');
  app.innerHTML =
    duelControlsHtml('replay', s, view) +
    stageHtml(s.duel, view) +
    `<div class="replay-grid">
      <div class="panel" style="margin-top:0">
        <h2>Replay seed ${esc(s.duel.seed)} · log #${s.duel.logHash.slice(0, 8)}</h2>
        <p class="lead">Rebuilt from the seed alone — same seed + same bots = identical log and hash.
        Drag the slider or click any log row; the “Why” box explains every order.</p>
        <input type="range" id="replay-slider" min="0" max="60" value="${view.step}" aria-label="Replay position">
        ${totalsHtml(s.duel, view)}
      </div>
      <div class="log-table-wrap" id="log-wrap"><table class="log-table">
        <thead><tr><th>Order</th><th>Size</th><th>Ceil</th><th>Seat A bid</th><th>Seat B bid</th><th>Winner</th><th>Cap A/B</th></tr></thead>
        <tbody>${logRows}</tbody></table></div>
    </div>`;
  const wrap = document.getElementById('log-wrap');
  const currentRow = wrap.querySelector('tr.current');
  if (currentRow) wrap.scrollTop = Math.max(0, currentRow.offsetTop - 120);
}

function seedRange(base, count) {
  return Array.from({ length: count }, (_, i) => String(Number(base) + i));
}

function renderLeaderboard() {
  const s = state.league;
  if (!s.result) s.result = roundRobinLeague(BUILT_IN_BOTS, seedRange(s.baseSeed, s.count));
  const r = s.result;
  const rows = r.rows
    .map(
      (row, i) => `<tr class="${i === 0 ? 'champion' : ''}">
        <td><span class="rank">${i + 1}</span>&nbsp; <span class="bot-cell">${esc(row.bot.name)}</span></td>
        <td>${row.played}</td><td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td>
        <td><b>${row.points}</b></td><td>${row.avgScore.toFixed(1)}</td><td>${row.avgAgainst.toFixed(1)}</td></tr>`,
    )
    .join('');
  const matrixHead = BUILT_IN_BOTS.map((b) => `<th>vs ${esc(b.name)}</th>`).join('');
  const matrixRows = BUILT_IN_BOTS.map((a) => {
    const cells = BUILT_IN_BOTS.map((b) =>
      a.id === b.id ? '<td>—</td>' : `<td>${r.matrix[a.id][b.id].wins}-${r.matrix[a.id][b.id].draws}-${r.matrix[a.id][b.id].losses}</td>`,
    ).join('');
    return `<tr><td>${esc(a.name)}</td>${cells}</tr>`;
  }).join('');
  app.innerHTML = `<div class="controls">
      <label>First seed<input class="seed-input" id="league-seed" type="text" value="${s.baseSeed}"></label>
      <label>Seeds per pair<input class="seed-input" id="league-count" type="number" min="1" max="50" value="${s.count}"></label>
      <button class="btn primary" data-action="league-run">↻ Run round-robin</button>
      <span class="progress">${r.duelsPlayed} duels · seeds ${esc(r.seeds[0])}–${esc(r.seeds[r.seeds.length - 1])}</span>
    </div>
    <div class="panel">
      <h2>Round-robin leaderboard — all ${BUILT_IN_BOTS.length} built-in bots</h2>
      <p class="lead">Every pair duels on every seed; each duel plays both seat orders. League points: 3 per win, 1 per draw.</p>
      <table><thead><tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>Avg against</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <h3 class="section">Head-to-head (W-D-L from the row bot's side)</h3>
      <table class="matrix"><thead><tr><th>Bot</th>${matrixHead}</tr></thead><tbody>${matrixRows}</tbody></table>
    </div>`;
}

function renderCompare() {
  const s = state.compare;
  if (!s.result) {
    s.result = compareBotVersions(botById(s.xId), botById(s.yId), s.oppIds.map(botById), seedRange(s.baseSeed, s.count));
  }
  const r = s.result;
  const duelsEach = s.count * s.oppIds.length;
  const scoreDiff = r.totals.y.score - r.totals.x.score;
  const winDiff = r.totals.y.wins - r.totals.x.wins;
  const card = (version, agg, side) => `<section class="version-card ${side}">
      <div class="vname">${esc(version.name)}</div>
      <div class="vstats">duels <b>${agg.wins}W ${agg.draws}D ${agg.losses}L</b> of ${duelsEach}<br>
      own score <b>${agg.score}</b> (avg ${(agg.score / duelsEach).toFixed(1)}) ·
      opponents held to <b>${agg.opponentScore}</b></div></section>`;
  const oppRows = r.perOpponent
    .map(
      (row) => `<tr><td class="bot-cell">vs ${esc(row.opponent.name)}</td>
        <td>${row.x.wins}-${row.x.draws}-${row.x.losses}</td><td>${row.x.score}</td>
        <td>${row.y.wins}-${row.y.draws}-${row.y.losses}</td><td>${row.y.score}</td>
        <td class="${row.y.score - row.x.score >= 0 ? 'pos' : 'neg'}">${row.y.score - row.x.score >= 0 ? '+' : ''}${row.y.score - row.x.score}</td></tr>`,
    )
    .join('');
  const changedRows = r.changedOrders
    .slice(0, 4)
    .map(
      (c) => `<tr><td>vs ${esc(c.opponentName)}</td><td>seed ${esc(c.seed)} · P${c.playing} #${c.orderIndex + 1}</td>
        <td>${c.size}u ≤${c.ceiling}</td><td>${c.bidX} → ${c.bidY}</td>
        <td>${esc(c.winnerX)} → ${esc(c.winnerY)}</td>
        <td class="${c.delta >= 0 ? 'pos' : 'neg'}">${c.delta >= 0 ? '+' : ''}${c.delta} pts</td></tr>`,
    )
    .join('');
  const oppSelects = s.oppIds
    .map((id, i) => `<label>Opponent ${i + 1}<select id="compare-opp-${i}">${botOptions(id)}</select></label>`)
    .join('');
  app.innerHTML = `<div class="controls">
      <label>Version X<select id="compare-x">${botOptions(s.xId)}</select></label>
      <label>Version Y<select id="compare-y">${botOptions(s.yId)}</select></label>
      ${oppSelects}
      <label>First seed<input class="seed-input" id="compare-seed" type="text" value="${s.baseSeed}"></label>
      <label>Seeds<input class="seed-input" id="compare-count" type="number" min="1" max="50" value="${s.count}" style="width:80px"></label>
      <button class="btn primary" data-action="compare-run">↻ Compare</button>
    </div>
    <div class="compare-cards">${card(r.versionX, r.totals.x, 'x')}
      <div class="diff-card"><div><div class="big">${scoreDiff >= 0 ? '+' : ''}${scoreDiff} pts</div>
      <div class="small">${esc(r.versionY.name)} vs ${esc(r.versionX.name)}<br>${winDiff >= 0 ? '+' : ''}${winDiff} duel wins · same opponents &amp; seeds</div></div></div>
      ${card(r.versionY, r.totals.y, 'y')}</div>
    <div class="panel">
      <table><thead><tr><th>Opponent</th><th>${esc(r.versionX.name)} W-D-L</th><th>score</th><th>${esc(r.versionY.name)} W-D-L</th><th>score</th><th>Δ score</th></tr></thead>
      <tbody>${oppRows}</tbody></table>
      <h3 class="section">Orders where the result changed — ${r.changedOrders.length} of ${duelsEach * 60} (biggest swings first)</h3>
      <table class="changed"><thead><tr><th>Match</th><th>Seed · order</th><th>Order</th><th>Bid X → Y</th><th>Winner X → Y</th><th>Δ</th></tr></thead>
      <tbody>${changedRows}</tbody></table>
    </div>
    <div class="dev-strip"><span>🛠 <b>Developer:</b> <code>bidForOrder(state) → integer | 'pass'</code></span>
      <span>state: orderSize · ceiling · cost · capacityLeft · ordersLeft · seat · random01</span>
      <span class="spacer"></span>
      <button class="btn" data-action="goto-export">⬇ Export duel JSON</button>
      <button class="btn" data-action="goto-import">⬆ Import duel JSON</button></div>`;
}

const INTERFACE_CODE = `// A bot is a plain object. bidForOrder sees ONLY the visible state
// and returns one hidden integer bid, or 'pass'.
export const myBot = {
  id: 'my-bot',
  name: 'MyBot',
  blurb: 'What my strategy does, in one line.',
  bidForOrder(state) {
    // state = { orderIndex, ordersLeft, orderSize, ceiling,
    //           costPerUnit: 3, cost, capacityLeft,
    //           seat: 'A' | 'B', playing: 1 | 2, random01 }
    if (state.capacityLeft < state.orderSize) return 'pass';
    if (state.ceiling <= state.cost) return 'pass'; // no legal bid
    return state.cost + 2; // valid: cost < bid <= ceiling
  },
};
// Add myBot to BUILT_IN_BOTS in src/bots.js — Arena, Replay,
// Leaderboard and Compare all pick it up automatically.`;

function renderDeveloper() {
  const d = state.dev;
  const roster = BUILT_IN_BOTS.map(
    (b) => `<div class="roster-card"><div class="rname">${esc(b.name)}</div><p>${esc(b.blurb)}</p></div>`,
  ).join('');
  app.innerHTML = `<div class="dev-grid">
    <div class="panel" style="margin-top:0">
      <h2>Bot interface</h2>
      <p class="lead">A bot is a JavaScript function that receives the visible state of one order and returns a
      bid or pass. It never sees the rival's bid or capacity. <code>random01</code> is deterministic per
      seed + bot + order, so even a pseudo-random bot replays exactly.</p>
      <pre class="code">${esc(INTERFACE_CODE)}</pre>
      <h3 class="section">Built-in bots</h3>
      <div class="roster">${roster}</div>
    </div>
    <div>
      <div class="panel" style="margin-top:0">
        <h2>Export duel log (JSON)</h2>
        <p class="lead">Full log of the Arena duel (seed ${esc(state.arena.duel.seed)}, log #${state.arena.duel.logHash.slice(0, 8)}):
        orders, every bid, winner, reason, totals and hash.</p>
        <div class="btn-row">
          <button class="btn primary" data-action="export-fill">⬇ Export Arena duel</button>
          <button class="btn" data-action="export-copy">Copy JSON</button>
          <button class="btn" data-action="export-download">Download .json</button>
        </div>
        <textarea id="export-text" readonly placeholder="Exported duel-log JSON appears here…">${esc(d.exportText)}</textarea>
      </div>
      <div class="panel">
        <h2>Import duel log (JSON)</h2>
        <p class="lead">Paste an exported log (or choose the file). Import re-runs the duel from its seed and
        verifies the log hash before opening it in Replay — an edited log is rejected.</p>
        <textarea id="import-text" placeholder='{"format": "botarena-duel-log/v1", "seed": …}'>${esc(d.importText)}</textarea>
        <div class="btn-row">
          <button class="btn primary" data-action="import-run">⬆ Import &amp; open in Replay</button>
          <label class="btn" style="cursor:pointer">Choose file…<input type="file" id="import-file" accept=".json,application/json" hidden></label>
        </div>
        ${d.message ? `<p class="msg ${d.messageOk ? 'ok' : 'err'}">${esc(d.message)}</p>` : ''}
      </div>
    </div>
  </div>`;
}

function updateHeader() {
  const el = document.getElementById('seed-hash');
  if (state.screen === 'arena' || state.screen === 'replay') {
    const duel = state[state.screen].duel;
    el.innerHTML = `SEED ${esc(duel.seed)} · LOG <span class="hash">#${duel.logHash.slice(0, 8)}</span>`;
  } else if (state.screen === 'leaderboard') {
    el.innerHTML = `SEEDS ${state.league.baseSeed}–${Number(state.league.baseSeed) + state.league.count - 1}`;
  } else if (state.screen === 'compare') {
    el.innerHTML = `SEEDS ${state.compare.baseSeed}–${Number(state.compare.baseSeed) + state.compare.count - 1}`;
  } else {
    el.innerHTML = `SEED ${esc(state.arena.duel.seed)} · LOG <span class="hash">#${state.arena.duel.logHash.slice(0, 8)}</span>`;
  }
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.screen === state.screen));
}

function render() {
  updateHeader();
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard, compare: renderCompare, developer: renderDeveloper })[state.screen]();
}

function stopArenaTimer() {
  if (state.arena.timer) clearInterval(state.arena.timer);
  state.arena.timer = null;
  state.arena.playing = false;
}

function newDuel(prefix) {
  const s = state[prefix];
  s.xId = document.getElementById(`${prefix}-x`).value;
  s.yId = document.getElementById(`${prefix}-y`).value;
  s.seed = document.getElementById(`${prefix}-seed`).value.trim() || '1';
  s.duel = runDuel(botById(s.xId), botById(s.yId), s.seed);
  s.step = 0;
  if (prefix === 'arena') stopArenaTimer();
  render();
}

document.getElementById('tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('[data-screen]');
  if (!tab) return;
  if (tab.dataset.screen !== 'arena') stopArenaTimer();
  state.screen = tab.dataset.screen;
  render();
});

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  const arena = state.arena;
  const replay = state.replay;
  if (action === 'arena-new') newDuel('arena');
  else if (action === 'replay-new') { newDuel('replay'); replay.step = 0; render(); }
  else if (action === 'arena-back') { stopArenaTimer(); arena.step = Math.max(0, arena.step - 1); render(); }
  else if (action === 'arena-fwd') { stopArenaTimer(); arena.step = Math.min(60, arena.step + 1); render(); }
  else if (action === 'arena-end') { stopArenaTimer(); arena.step = 60; render(); }
  else if (action === 'arena-jump') { stopArenaTimer(); arena.step = Number(el.dataset.step); render(); }
  else if (action === 'arena-play') {
    if (arena.playing) { stopArenaTimer(); render(); }
    else {
      if (arena.step >= 60) arena.step = 0;
      arena.playing = true;
      arena.timer = setInterval(() => {
        arena.step = Math.min(60, arena.step + 1);
        if (arena.step >= 60) stopArenaTimer();
        render();
      }, 650);
      render();
    }
  }
  else if (action === 'replay-back') { replay.step = Math.max(0, replay.step - 1); render(); }
  else if (action === 'replay-fwd') { replay.step = Math.min(60, replay.step + 1); render(); }
  else if (action === 'replay-end') { replay.step = 60; render(); }
  else if (action === 'replay-jump') { replay.step = Number(el.dataset.step); render(); }
  else if (action === 'league-run') {
    state.league.baseSeed = document.getElementById('league-seed').value.trim() || '1000';
    state.league.count = Math.max(1, Math.min(50, Number(document.getElementById('league-count').value) || 10));
    state.league.result = null;
    render();
  }
  else if (action === 'compare-run') {
    const c = state.compare;
    c.xId = document.getElementById('compare-x').value;
    c.yId = document.getElementById('compare-y').value;
    c.oppIds = [0, 1, 2].map((i) => document.getElementById(`compare-opp-${i}`).value);
    c.baseSeed = document.getElementById('compare-seed').value.trim() || '2000';
    c.count = Math.max(1, Math.min(50, Number(document.getElementById('compare-count').value) || 12));
    c.result = null;
    render();
  }
  else if (action === 'goto-export' || action === 'goto-import') {
    state.screen = 'developer';
    if (action === 'goto-export') state.dev.exportText = exportDuelLogJson(state.arena.duel);
    render();
  }
  else if (action === 'export-fill') { state.dev.exportText = exportDuelLogJson(state.arena.duel); render(); }
  else if (action === 'export-copy') {
    if (!state.dev.exportText) state.dev.exportText = exportDuelLogJson(state.arena.duel);
    const ta = document.getElementById('export-text');
    ta.value = state.dev.exportText;
    ta.select();
    if (navigator.clipboard) navigator.clipboard.writeText(state.dev.exportText).catch(() => document.execCommand('copy'));
    else document.execCommand('copy');
    state.dev.message = 'Duel-log JSON copied.';
    state.dev.messageOk = true;
    render();
  }
  else if (action === 'export-download') {
    if (!state.dev.exportText) state.dev.exportText = exportDuelLogJson(state.arena.duel);
    const blob = new Blob([state.dev.exportText], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `botarena-duel-seed-${state.arena.duel.seed}-${state.arena.duel.logHash.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  else if (action === 'import-run') {
    state.dev.importText = document.getElementById('import-text').value;
    const result = importDuelLogJson(state.dev.importText, BUILT_IN_BOTS);
    if (result.ok) {
      state.replay.xId = result.duel.botX.id;
      state.replay.yId = result.duel.botY.id;
      state.replay.seed = result.duel.seed;
      state.replay.duel = result.duel;
      state.replay.step = 60;
      state.dev.message = `Imported and hash-verified (#${result.importedHash.slice(0, 8)}). Opened in Replay.`;
      state.dev.messageOk = true;
      state.screen = 'replay';
    } else {
      state.dev.message = result.error;
      state.dev.messageOk = false;
    }
    render();
  }
});

app.addEventListener('input', (e) => {
  if (e.target.id === 'replay-slider') {
    state.replay.step = Number(e.target.value);
    render();
    const slider = document.getElementById('replay-slider');
    if (slider) slider.focus();
  }
});

app.addEventListener('change', (e) => {
  if (e.target.id === 'import-file' && e.target.files[0]) {
    e.target.files[0].text().then((text) => {
      state.dev.importText = text;
      render();
    });
  }
});

render();
