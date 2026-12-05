// Guerra di Corsa's achievements: achievements.json (at the root) lists them; the openachievements
// library (vendor/openachievements) keeps the progress and reports it (to Wavedash, when the game
// runs there). This module only decides what to report, from the campaign's state and the
// battles the player fights: replays, the simulator and the tests earn nothing, and it never
// changes the game.

const SCENARIO = {
  'elba-1504': 'ELBA', 'preveza-1538': 'PREVESA', 'djerba-1560': 'GERBE', 'soccorso-1565': 'SOCCORSO',
  'lepanto-1571': 'LEPANTO', 'uskoks-1615': 'USCOCCHI', 'focchies-1649': 'FOCCHIE',
};

/** What a campaign state has earned so far: ids to unlock. */
export function earnedBy(G, st, rankIdx) {
  const out = [];
  const me = st.me;
  const has = (k) => st.log.some((l) => l.k === k);
  if (has('patente')) out.push('PATENTE');
  if (st.log.some((l) => l.k === 'sold' && st.me && l.port === 'livorno')) out.push('PORTO_FRANCO');
  if (has('ransomed')) out.push('RISCATTO');
  if (has('freed-rowers')) out.push('BANCHI_LIBERI');
  if (has('escort-done')) out.push('SCORTA');
  if (has('visita-found')) out.push('VISITA');
  // the market: a merchant's profit, a prize's cargo sold elsewhere, Livorno's free port
  if ((me.stats.trade_profit || 0) >= 2000) out.push('MERCANTE_DI_VENTURA');
  if (st.log.some((l) => l.k === 'sold-goods' && l.prize && l.elsewhere)) out.push('MERCI_DI_PREDA');
  if (st.log.some((l) => l.k === 'sold-goods' && l.port === 'livorno' && l.free)) out.push('LIVORNINA');
  if (has('redeemed')) out.push('RISCATTATO');
  // the share system (rules 2): the winter's lay-up, backers repaid, a fat share-out
  if (has('laid-up')) out.push('DISARMO');
  if (st.log.some((l) => l.k === 'backers-end' && l.put > 0 && l.took > l.put)) out.push('ARMATORI');
  if (st.log.some((l) => (l.k === 'sold' || l.k === 'ransomed' || l.k === 'sold-goods') && (l.part || 0) >= 25)) out.push('ALLA_PARTE');
  if (st.chance) out.push('CASO');
  if (rankIdx >= 2) out.push('GALEA');
  if (rankIdx >= 4) out.push('SQUADRA');
  void me;
  return out;
}

export function scenarioAchievement(id) { return SCENARIO[id] || null; }

export function trackAchievements(sink) {
  const done = new Set();
  const report = (fn) => {
    const oa = sink();
    if (!oa) return;
    try { fn(oa); } catch (e) { console.warn('achievements:', e); }
  };
  return {
    unlock(id) { if (id && !done.has(id)) { done.add(id); report((oa) => oa.unlock(id)); } },
    add(stat, n) { if (n) report((oa) => oa.add(stat, n)); },
    set(stat, v) { report((oa) => oa.set(stat, v)); },
  };
}
