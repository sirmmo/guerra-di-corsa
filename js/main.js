// Guerra di Corsa in the browser: the title, a captain's career (harbours, the chart, days at sea,
// ships sighted, decisions of history), and the battles fought from the poop deck. The rules are
// in src/ (the same modules the tests and the simulator run); this file is the page: it loads the
// game folder, shows the state and turns the player's choices into commands. A career is saved as
// its options and its log of commands, and replayed on load: the same seed and the same commands
// give the same game.
import { loadGame, CHART_FILES, dateOfDay } from '../src/load.js';
import * as C from '../src/campaign.js';
import * as MK from '../src/market.js';
import { goodIcon, quayCargo } from './goods.js';
import { newBattle, runBattle, TPS } from '../src/battle.js';
import { fingerprint } from '../vendor/shared/fingerprint.js';
import { View } from './view.js';
import { BattleScene } from './battle3d.js';
import { buildPort } from './port3d.js';
import { loadKit } from './kit.js';
import { flagDataUrl, flagOf, flagMesh } from './flags.js';
import * as S from './sound.js';
import { trackAchievements, earnedBy, scenarioAchievement } from './achievements.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* */ } },
};
const SAVE = 'guerra-di-corsa-save-v1';
const phone = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 560;

let G = null;
let view = null;
let lang = store.get('guerra-di-corsa-lang') || 'it';
let game = null;          // { opts, log, st }
let mode = 'title';       // title | sea | port | chart | battle
let battle = null;        // the BattleScene being fought
let battleCtx = null;     // { kind: 'campaign' | 'scenario', id }
let chartReady = false;
let portGroup = null;
let lastFrame = performance.now();
let ach = null;
let achText = null;
let panelTab = 'market';
const mkt = { g: null, q: 10 };   // the market tab: the good chosen, the quantity
const keys = new Set();
const scopeState = { on: false, target: null, since: 0, shown: null };

// ------------------------------------------------------------------------------ words

function t(key, args = {}) {
  const table = G?.texts[lang] || {};
  const base = G?.texts.it || {};
  let v = key in table ? table[key] : key in base ? base[key] : key;
  if (Array.isArray(v)) v = v[0];
  return String(v).replace(/\{(\w+)\}/g, (m, k) => (args[k] === undefined ? m : String(args[k])));
}
const tx = (o, field) => (o ? o[`${field}_${lang}`] ?? o[`${field}_it`] ?? o[`${field}_en`] ?? '' : '');
const portName = (i) => { const p = G.world.ports[i]; return p.period || p[`name_${lang}`]; };
const powerName = (id) => tx(G.world.powers[id], 'name') || id;
const shipName = (type) => tx(G.ships[type], 'name') || type;
const flagImg = (power) => `<img class="flagpic" alt="" src="${flagDataUrl(flagOf(G, power))}">`;
const fmt = (n) => Math.round(n).toLocaleString(lang === 'it' ? 'it-IT' : 'en-GB');
const MONTHS = { it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
const dateText = (st) => { const d = dateOfDay(st.year, st.day); return `${d.day} ${MONTHS[lang][d.month - 1]} ${d.year}`; };

function applyWords() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  $('#b-lang').textContent = t('ui.lang');
  $('#b-sound').textContent = S.soundOn() ? '♪' : '♪̸';
  const oa = window.openachievements;
  if (oa?.opts) { oa.opts.unlockedText = t('ui.ach_unlocked'); oa.opts.listTitle = t('ui.achievements'); }
}
window.achText = (v) => (lang === 'it' && achText ? achText[v.id] || null : null);

function toast(msg, ms = 2600) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => { el.hidden = true; }, ms);
}

function dialog(html, opts = {}) {
  const d = $('#dlg');
  $('#dlg-body').innerHTML = html;
  d.className = opts.wide ? 'wide' : '';
  if (!d.open) d.showModal();
  return d;
}
function closeDialog() { const d = $('#dlg'); if (d.open) d.close(); }

// ------------------------------------------------------------------------------ boot

async function boot() {
  window.WavedashHook?.progress(0.05);
  const bar = $('#loadbar');
  const read = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.text(); };
  // the rules and the world, and Kenney's models (the game draws in code alone if they fail)
  const models = loadKit('models/kenney/', (k) => { bar.style.width = `${40 + k * 45}%`; });
  G = await loadGame(read);
  bar.style.width = '40%';
  window.WavedashHook?.progress(0.4);
  await models;
  window.WavedashHook?.progress(0.85);
  try { achText = await (await fetch('achievements-it.json')).json(); } catch { achText = null; }
  ach = trackAchievements(() => window.openachievements);
  view = new View($('#scene'), { G, phone, preserve: /shots/.test(location.search) });
  bar.style.width = '90%';
  applyWords();
  bindTitle();
  bindInput();
  bindBattleHud();
  titleScene();
  $('#loading').hidden = true;
  window.WavedashHook?.ready();
  requestAnimationFrame(loop);
  window.__corsa = hook();
}

function loop(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  try { frame(dt); } catch (e) { console.error(e); }
  requestAnimationFrame(loop);
}

function frame(dt) {
  if (mode === 'battle' && battle) {
    driveHelm(dt);
    battle.update(dt);
    battleHud();
  } else if (mode === 'sea') {
    seaDrift(dt);
  }
  walk(dt);
  scope(dt);
  if (mode !== 'chart') view.frame(dt);
  labels3d();
}

// ------------------------------------------------------------------------------ the title

function titleScene() {
  mode = 'title';
  view.clearShips();
  removePort();
  view.setWeather({ windFrom: 300, force: 3, sea: 1.2, hour: 17.6, fog: 0, cloud: 0.35 });
  const fleet = [['lanterna', 'venezia', 0, 0, 0.1], ['galea', 'venezia', -70, -20, 0.1], ['galea', 'venezia', 70, -25, 0.1], ['galeotta', 'algiers', 300, 600, 3.2], ['nave', 'ragusa', -500, 900, 1.2]];
  fleet.forEach(([type, power, x, y, h], i) => { view.addShip(`t${i}`, type, power); view.place(`t${i}`, x, y, h, { cadence: 2, sails: true }); });
  view.follow = null;
  view.setMode('orbit');
  Object.assign(view.orbit, { cx: 0, cz: -10, r: 62, h: 7, a: 2.5, speed: 0.02, look: 6 });
  showOnly('title');
  $('#b-continue').hidden = !store.get(SAVE);
}

function showOnly(which) {
  $('#title').hidden = which !== 'title';
  $('#top').hidden = !['sea', 'port', 'chart'].includes(which);
  $('#panel').hidden = !['sea', 'port', 'chart'].includes(which);
  $('#bhud').hidden = which !== 'battle';
  $('#chart').hidden = which !== 'chart';
}

function bindTitle() {
  $('#b-new').onclick = newGameDialog;
  $('#b-continue').onclick = continueGame;
  $('#b-scen').onclick = scenarioDialog;
  $('#b-history').onclick = historyDialog;
  $('#b-how').onclick = howDialog;
  $('#b-about').onclick = aboutDialog;
  $('#b-ach').onclick = () => window.openachievements?.showList?.();
  $('#b-lang').onclick = () => { lang = lang === 'it' ? 'en' : 'it'; store.set('guerra-di-corsa-lang', lang); applyWords(); if (game) refresh(); };
  $('#b-sound').onclick = () => { S.setSound(!S.soundOn()); applyWords(); };
  $('#v-deck').onclick = () => { if (game?.st.me.at === null) enterSea(); else toast(t('ui.in_port')); };
  $('#v-chart').onclick = () => enterChart();
  $('#v-port').onclick = () => { if (game?.st.me.at !== null) enterPort(); else toast(t('ui.at_sea')); };
  $('#v-log').onclick = logDialog;
  $('#v-menu').onclick = menuDialog;
  $('#dlg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b) onAct(b.dataset.act, b.dataset);
  });
  $('#panel').addEventListener('click', (e) => {
    if (e.target.closest('input')) return;
    const b = e.target.closest('[data-act]');
    if (b) onAct(b.dataset.act, b.dataset);
  });
  $('#panel').addEventListener('input', (e) => {
    if (e.target.id !== 'mk-qty' || !game || game.st.me.at === null) return;
    mkt.q = Math.max(1, Math.floor(Number(e.target.value) || 1));
    const pv = $('#mk-preview');
    if (pv && mkt.g) pv.innerHTML = tradePreview(game.st.me.at, mkt.g, mkt.q);
  });
}

function newGameDialog() {
  const sel = { year: G.starts[3].year, patron: null, chance: false };
  const draw = () => {
    const start = G.starts.find((s) => s.year === sel.year);
    if (!start.patrons.includes(sel.patron)) sel.patron = start.patrons[0];
    const cards = G.starts.map((s) => `<button class="card ${s.year === sel.year ? 'on' : ''}" data-act="ng-year" data-year="${s.year}"><b>${s.year}</b> · ${esc(t(`start.${s.year}.title`))}</button>`).join('');
    const pats = start.patrons.map((p) => `<button class="card ${p === sel.patron ? 'on' : ''}" data-act="ng-patron" data-p="${p}">${flagImg(p)}${esc(powerName(p))}</button>`).join('')
      + `<button class="card ${sel.patron === null ? 'on' : ''}" data-act="ng-patron" data-p="">${esc(t('ui.no_patron'))}</button>`;
    dialog(`<h2>${esc(t('ui.new_game'))}</h2>
      <h3>${esc(t('ui.start_year'))}</h3><div class="cards">${cards}</div>
      <p><i>${esc(t(`start.${sel.year}.text`))}</i></p>
      <h3>${esc(t('ui.patron'))}</h3><div class="cards">${pats}</div>
      <p><label><input type="checkbox" id="ng-chance" ${sel.chance ? 'checked' : ''}> ${esc(t('ui.chance'))}</label><br><span class="muted">${esc(t('ui.chance_note'))}</span></p>
      <div class="opts"><button class="primary" data-act="ng-go">${esc(t('ui.begin'))}</button><button data-act="close">${esc(t('ui.back'))}</button></div>`, { wide: true });
    $('#ng-chance').onchange = (e) => { sel.chance = e.target.checked; };
  };
  newGameDialog.sel = sel;
  newGameDialog.draw = draw;
  draw();
}

function startCareer(opts) {
  // a new career is played under the current articles; the save records them
  opts = { rules: C.RULES, ...opts };
  const st = C.newGame(G, opts);
  game = { opts, log: [], st };
  save();
  if (opts.chance) ach.unlock('CASO');
  closeDialog();
  afterCommand();
}

function continueGame() {
  const raw = store.get(SAVE);
  if (!raw) return;
  try {
    // a save from before the share system keeps the economy it was played under (rules 1)
    const { opts, log } = C.loadSave(JSON.parse(raw));
    const st = C.replay(G, opts, log);
    game = { opts, log, st };
    afterCommand();
  } catch (e) {
    console.error(e);
    toast(String(e.message || e));
  }
}

function save() { if (game) store.set(SAVE, JSON.stringify({ opts: game.opts, log: game.log })); }

/** Runs a command on the career: on an error nothing changes (the state is restored). */
function run(cmd, quiet = false) {
  const st = game.st;
  const before = JSON.stringify(st);
  try {
    C.apply(G, st, cmd);
  } catch (e) {
    game.st = JSON.parse(before);
    if (!quiet) toast(explain(e.message));
    return false;
  }
  game.log.push(cmd);
  save();
  afterCommand();
  return true;
}

function explain(msg) {
  const it = {
    'not enough ducats': 'Non bastano i ducati.', 'only in harbour': 'Solo in porto.', 'no arsenal here': 'Qui non c\'è un arsenale.',
    'your rank does not allow that ship': 'Il tuo grado non te lo consente.', 'your rank allows no more ships': 'Il tuo grado non ti consente altre navi.',
    'they do not trust you enough': 'Non si fidano abbastanza di te.', 'ask in one of its harbours': 'Chiedila in uno dei suoi porti.',
    'this harbour will not buy that prize': 'Qui non comprano questa preda.', 'the owners cannot reach you here': 'Qui i proprietari non possono raggiungerti.',
    'not in these years': 'Non in questi anni.', 'you would have no ship': 'Resteresti senza nave.',
    'no room in the hold': 'Non c\'è posto nella stiva.', 'not sold here': 'Qui non si vende.', 'nobody buys that here': 'Qui nessuno lo compra.',
    'none in the hold': 'Non ne hai nella stiva.', 'how many?': 'Quanti?', 'no market here': 'Qui non c\'è mercato.',
    'the merchants will not deal with you': 'I mercanti non trattano con te.', 'the export of war goods is forbidden here': 'Qui è vietato esportare merci da guerra.',
    'goods found in a search are sold as they are': 'Le merci trovate in una visita si vendono come sono.', 'sell the cargo first: it would not fit': 'Prima vendi il carico: non ci starebbe.',
    'a decision waits': 'Prima bisogna decidere.', 'a ship is in sight': 'C\'è una vela in vista.', 'already at sea': 'Siamo già in mare.',
  };
  if (lang === 'it') {
    if (it[msg]) return it[msg];
    if (/is closed to you/.test(msg)) return 'Quel porto ti è chiuso.';
  }
  return msg;
}

function afterCommand() {
  const st = game.st;
  // achievements from the state
  for (const id of earnedBy(G, st, C.rankOf(G, st))) ach.unlock(id);
  ach.set('best_renown', Math.round(st.me.renown));
  if (st.over) return overDialog();
  if (st.decision) return decisionDialog();
  if (st.encounter && !st.battle) { enterSea(); return encounterDialog(); }
  if (st.battle) return;
  if (st.me.at !== null) { if (mode !== 'port' && mode !== 'chart') enterPort(); else refresh(); }
  else if (mode !== 'sea') enterSea();
  else refresh();
}

// ------------------------------------------------------------------------------ top bar and panels

function refresh() {
  if (!game) return;
  const st = game.st;
  const me = st.me;
  $('#tb-date').textContent = dateText(st);
  $('#tb-place').textContent = me.at !== null ? portName(me.at) : `${t('ui.at_sea')} → ${portName(me.voyage.path[me.voyage.path.length - 1])}`;
  $('#tb-money').textContent = `${fmt(me.ducats)} d.`;
  $('#tb-morale').textContent = `${t('ui.morale')} ${Math.round(me.morale)}`;
  $('#tb-rank').textContent = t(`rank.${G.ranks[C.rankOf(G, st)].id}`);
  for (const [id, m] of [['#v-deck', 'sea'], ['#v-chart', 'chart'], ['#v-port', 'port']]) $(id).classList.toggle('on', mode === m);
  $('#panel').innerHTML = mode === 'port' ? portPanel() : mode === 'chart' ? chartPanel() : seaPanel();
  if (mode === 'chart') drawChart();
}

function fleetTable() {
  const me = game.st.me;
  return `<table>${me.fleet.map((s) => {
    const d = G.ships[s.type];
    return `<tr><td>${esc(s.name || shipName(s.type))}</td><td class="n">${Math.round((100 * s.hull) / d.hull)}%</td><td class="n" title="${esc(t('ui.sailors'))}/${esc(t('ui.soldiers'))}/${esc(t('ui.rowers'))}">${s.sailors}/${s.soldiers}/${s.rowers}</td></tr>`;
  }).join('')}</table>`;
}

function statusBlock() {
  const st = game.st;
  const me = st.me;
  const men = C.men(st);
  const pat = me.patron ? `${flagImg(me.patron)}${esc(powerName(me.patron))}` : `<i>${esc(t('ui.none'))}</i>`;
  const pris = C.prisonersCount(st);
  return `<p>${esc(t('ui.patente'))}: ${pat}<br>
    ${esc(t('ui.renown'))} ${Math.round(me.renown)} · ${esc(t(`rank.${G.ranks[C.rankOf(G, st)].id}`))}<br>
    ${esc(t('ui.food'))}: ${Math.floor(me.food / Math.max(1, men))} ${lang === 'it' ? 'giorni' : 'days'} · ${esc(t('ui.water'))}: ${me.water}
    ${pris ? `<br>${esc(t('ui.prisoners'))}: ${pris}` : ''}${me.prizes.length ? `<br>${esc(t('ui.prizes'))}: ${me.prizes.length}` : ''}
    ${me.wagesOwed ? `<br><b>${esc(t('port.pay', { n: me.wagesOwed }))}</b>` : ''}
    ${me.laidUp ? `<br><b>${esc(t('acc.laid_up_line'))}</b>` : ''}${me.backers ? `<br>${esc(t('acc.backers_line', { c: Math.round(me.backers.cover * 100), s: Math.round(me.backers.share * 100) }))}` : ''}${me.service ? `<br>${esc(t('acc.service_line', { p: powerName(me.service.power) }))}` : ''}</p>`;
}

function seaPanel() {
  const st = game.st;
  const me = st.me;
  if (me.at !== null) return portPanel();
  const v = me.voyage;
  const dest = v.path[v.path.length - 1];
  let left = 0;
  for (let k = v.leg; k < v.path.length - 1; k++) left += legKm(v.path[k], v.path[k + 1]);
  left -= v.km;
  const sea = G.world.seas[C.seaOf(G, st)];
  return `<h2>${esc(t('ui.at_sea'))}</h2><p class="period">${esc(tx(sea, 'name'))} · → ${esc(portName(dest))}, ${Math.round(left)} km</p>
    ${statusBlock()}
    <div class="act"><button class="primary" data-act="adv1">${esc(t('ui.advance_day'))}</button><button data-act="advN">${esc(t('ui.advance_until'))}</button></div>
    ${C.prisonersCount(st) ? `<div class="act"><button data-act="release">${esc(t('port.release', { n: C.prisonersCount(st) }))}</button></div>` : ''}
    <h3>${esc(t('ui.fleet'))}</h3>${fleetTable()}
    <p class="muted">${esc(phone ? t('ui.phone_hint') : t('ui.deck_hint'))}</p>`;
}

function legKm(a, b) { return G.world.legs[G.world.legKey[a < b ? `${a}-${b}` : `${b}-${a}`]].km; }

function portPanel() {
  const st = game.st;
  const me = st.me;
  const i = me.at;
  const p = G.world.ports[i];
  const info = G.portInfo[i];
  const owner = C.ownerOf(G, st, i);
  const tabs = ['market', 'arsenal', 'tavern', 'palace', 'accounts'].map((k) => `<button class="${panelTab === k ? 'on' : ''}" data-act="tab" data-tab="${k}">${esc(t(`port.${k}`))}</button>`).join('');
  let body = '';
  if (panelTab === 'market') {
    const days = 20;
    const cost = Math.round(Math.max(0, C.men(st) * days - me.food) * G.params.ration);
    body += `<div class="act"><button data-act="provision" data-days="${days}">${esc(t('port.provisions', { n: days, c: cost }))}</button></div>`;
    body += holdBlock(i);
    body += marketBlock(i);
    if (me.prizes.length) {
      body += `<h3>${esc(t('ui.prizes'))}</h3><table>`;
      for (const pr of me.prizes) {
        const s = C.prizeSale(G, st, pr);
        const what = pr.goods ? (lang === 'it' ? 'merci' : 'goods') : shipName(pr.type);
        const cargo = Object.entries(pr.cargo || {}).filter(([, v]) => v > 0);
        body += `<tr><td>${flagImg(pr.power)}${esc(what)} <span class="tag ${pr.law}">${esc(t(`ui.${pr.law}`))}</span>${cargo.length ? `<br><span class="muted">${cargo.map(([k, v]) => `${esc(goodName(k))} ${v} t`).join(', ')}</span>` : ''}</td><td class="n">${fmt(s.gross)}</td></tr>
          <tr><td colspan="2"><div class="act">${s.ok ? `<button data-act="sell" data-id="${pr.id}">${esc(t('port.sell'))} (${fmt(s.net)} · ${esc(t('acc.yours', { n: fmt(C.shareOut(G, st, s.net, pr.bk).mine) }))})</button>` : `<span class="muted">${esc(t('port.cannot_sell'))}</span>`}
          ${cargo.length ? `<button data-act="unload" data-id="${pr.id}">${esc(t('mk.unload'))}</button>` : ''}
          ${pr.goods ? '' : `<button data-act="ransom" data-id="${pr.id}">${esc(t('port.ransom'))}</button><button data-act="keep" data-id="${pr.id}">${esc(t('port.keep'))}</button>`}</div></td></tr>`;
      }
      body += '</table>';
    }
    body += `<p class="muted">${isFreeHere() ? esc(t('ui.free_port')) + ' · ' : ''}${info.market ? esc(t('ui.market')) : ''}</p>`;
  } else if (panelTab === 'arsenal') {
    const rc = C.repairCost(G, st);
    body += `<div class="act"><button data-act="repair" ${rc ? '' : 'disabled'}>${esc(t('port.repair', { c: rc }))}</button></div>`;
    if (info.arsenal) {
      const rank = G.ranks[C.rankOf(G, st)];
      body += `<h3>${esc(t('port.buy'))}</h3><table>${rank.types.map((ty) => `<tr><td>${esc(shipName(ty))}</td><td class="n">${fmt(G.ships[ty].price * (me.patron === owner ? 1 : 1.25))}</td><td><button class="small" data-act="buy" data-type="${ty}">${esc(t('port.buy'))}</button></td></tr>`).join('')}</table>`;
    } else body += `<p class="muted">${lang === 'it' ? 'Nessun arsenale: solo riparazioni di fortuna.' : 'No arsenal: makeshift repairs only.'}</p>`;
    body += `<h3>${esc(t('ui.fleet'))}</h3>${fleetTable()}`;
    if (me.fleet.length > 1) body += `<div class="act">${me.fleet.slice(1).map((s) => `<button class="small" data-act="sellship" data-id="${s.id}">${esc(t('port.sell'))} ${esc(shipName(s.type))}</button>`).join('')}</div>
      <div class="act">${me.fleet.slice(1).map((s) => `<button class="small" data-act="flag" data-id="${s.id}">${esc(t('acc.flag', { s: s.name || shipName(s.type) }))}</button>`).join('')}</div>
      <p class="muted">${esc(t('acc.flag_hint'))}</p>`;
  } else if (panelTab === 'tavern') {
    const gaps = C.crewGaps(G, st);
    const cost = (gaps.sailors + gaps.soldiers + gaps.rowers) * G.params.hire_cost;
    body += `<table><tr><td>${esc(t('ui.sailors'))}</td><td class="n">+${gaps.sailors}</td></tr><tr><td>${esc(t('ui.soldiers'))}</td><td class="n">+${gaps.soldiers}</td></tr><tr><td>${esc(t('ui.rowers'))}</td><td class="n">+${gaps.rowers}</td></tr></table>
      <div class="act"><button data-act="hireall" ${cost ? '' : 'disabled'}>${esc(t('port.hire_all', { c: cost }))}</button></div>
      <p class="muted">${lang === 'it' ? 'Ai banchi siedono buonavoglia: rematori liberi, con salario e morale. Il gioco non compra né vende persone.' : 'At the benches sit buonavoglia: free rowers, with wages and morale. The game does not buy or sell people.'}</p>`;
    if (me.wagesOwed) body += `<div class="act"><button data-act="pay">${esc(t('port.pay', { n: me.wagesOwed }))}</button></div>`;
  } else if (panelTab === 'accounts') {
    body += accountsBlock();
  } else {
    const pw = G.world.powers[owner];
    body += `<p>${esc(t('port.owner'))}: ${flagImg(owner)}${esc(powerName(owner))}</p>`;
    if (C.rules2(st) && me.patron && owner === me.patron && G.world.powers[me.patron].stipend) {
      const sp = G.world.powers[me.patron];
      body += `<h3>${esc(t('acc.service'))}</h3><p class="muted">${esc(t('acc.service_text', { p: Math.round(sp.stipend * 100), d: G.params.service_sea_days }))}${sp.stipend_odds ? ' ' + esc(t('acc.service_late')) : ''}</p>`;
      if (me.service) body += `<p>${esc(t('acc.service_line', { p: powerName(me.service.power) }))}</p>`;
      else body += `<div class="act"><button data-act="serve" ${me.laidUp || me.backers ? 'disabled' : ''}>${esc(t('acc.serve'))}</button></div>`;
    }
    if (pw?.patente && me.patron !== owner) body += `<div class="act"><button data-act="patente" data-p="${owner}">${esc(t('port.ask_patente'))}</button></div>`;
    if (me.patron) body += `<div class="act"><button data-act="resign">${esc(t('port.resign'))}</button></div>`;
    if (C.prisonersCount(st)) body += `<div class="act"><button data-act="release">${esc(t('port.release', { n: C.prisonersCount(st) }))}</button></div>`;
    body += `<h3>${esc(t('ui.rep'))}</h3><table>${Object.entries(me.rep).filter(([k, v]) => v !== 0 || G.world.powers[k].patente).sort((a, b) => b[1] - a[1]).slice(0, 14)
      .map(([k, v]) => `<tr><td>${flagImg(k)}${esc(powerName(k))}</td><td class="n">${Math.round(v)}</td><td><span class="meter ${v < 0 ? 'rep-neg' : ''}"><b style="width:${Math.min(100, Math.abs(v))}%"></b></span></td></tr>`).join('')}</table>`;
  }
  return `<h2>${esc(portName(i))}</h2><p class="period">${esc(p[`name_${lang}`])}${p.wikidata ? ` · <a href="https://www.wikidata.org/wiki/${p.wikidata}" target="_blank" rel="noopener">${p.wikidata}</a>` : ''}</p>
    ${statusBlock()}${seasonBlock()}<div class="tabs">${tabs}</div>${body}
    <div class="act"><button class="primary" data-act="tochart">${esc(t('ui.sail_to'))}</button><button data-act="wait">${esc(t('ui.wait'))}</button></div>`;
}

function isFreeHere() { return C.isFree(G, game.st, game.st.me.at); }

// ------------------------------------------------------------------------------ the season and the accounts

/** The date `n` days before the state's (for dateText). */
const daysAgo = (st, n) => { const x = st.year * 365 + st.day - n; return { year: Math.floor(x / 365), day: x % 365 }; };
const winterNow = (st) => { const m = C.today(st).month; return m >= 11 || m <= 3; };

/** In harbour: lay up for the winter, or fit out (alone or with backers); backers mid-season. */
function seasonBlock() {
  const st = game.st;
  const me = st.me;
  if (!C.rules2(st) || !me.fleet.length) return '';
  const T = C.backersTerms(G, st);
  const here = C.backersHere(G, st);
  const backersBtn = (act, extra = '') => (here ? `<button data-act="${act}" ${extra}>${esc(t('acc.with_backers', { c: Math.round(T.cover * 100), s: Math.round(T.share * 100) }))}</button>` : '');
  if (me.laidUp) {
    const gaps = C.crewGaps(G, st);
    const n = gaps.sailors + gaps.soldiers + gaps.rowers;
    const cost = n * G.params.hire_cost;
    return `<div class="season laid"><b>${esc(t('acc.laid_up', { d: dateText(daysAgo(st, st.days - me.laidUp.since)) }))}</b>
      <p class="muted">${esc(t(winterNow(st) ? 'acc.laid_up_winter' : 'acc.laid_up_spring', { n, c: fmt(cost) }))}</p>
      <div class="act"><button class="${winterNow(st) ? '' : 'primary'}" data-act="fitout">${esc(t('acc.fit_alone', { c: fmt(cost) }))}</button>${backersBtn('fitout-backers')}</div>
      ${here ? `<p class="muted">${esc(t('acc.backers_text', { c: Math.round(T.cover * 100), s: Math.round(T.share * 100), m: T.months }))}</p>` : `<p class="muted">${esc(t('acc.no_backers'))}</p>`}</div>`;
  }
  let h = '';
  if (winterNow(st)) {
    const rowers = me.fleet.reduce((a, s) => a + s.rowers, 0);
    // a month armed in harbour against laid up: the rowers' wages, the crews' victuals, four fifths of the upkeep
    const upkeep = me.fleet.reduce((a, s) => a + G.ships[s.type].price * (G.ships[s.type].class === 'galley' ? G.params.upkeep_galley : G.params.upkeep_ship), 0);
    const save = Math.round(rowers * G.params.wage_rower_parte + me.fleet.reduce((a, s) => a + s.sailors + s.soldiers + s.rowers, 0) * G.params.ration * 30 + upkeep * 0.8);
    h += `<div class="season winter"><b>${esc(t('acc.winter'))}</b><p class="muted">${esc(t('acc.winter_text', { c: fmt(save) }))}</p>
      <div class="act"><button class="primary" data-act="layup">${esc(t('acc.lay_up'))}</button></div></div>`;
  } else if (!me.backers && !me.service && here) {
    h += `<div class="season"><div class="act">${backersBtn('backers')}</div><p class="muted">${esc(t('acc.backers_text', { c: Math.round(T.cover * 100), s: Math.round(T.share * 100), m: T.months }))}</p></div>`;
  }
  return h;
}

const ACC_IN = ['prizes', 'ransoms', 'prize_goods', 'goods_sold', 'advances_back', 'backers_paid', 'stipend', 'escort', 'ships_sold', 'arrears_void'];
const ACC_OUT = ['wages', 'victuals_port', 'provisions', 'hire', 'repairs', 'upkeep', 'ships_bought', 'goods_bought', 'captivity', 'events'];
const ACC_MEMO = ['memo_court', 'memo_crew', 'memo_backers', 'memo_ships_lost', 'memo_advances_lost'];

/** The ledger: this year's books and the career's, the backers' contract, the last share-outs. */
function accountsBlock() {
  const st = game.st;
  const me = st.me;
  const y = (me.books || {})[st.year] || {};
  const a = me.acct || {};
  const row = (k) => ((y[k] || a[k]) ? `<tr><td>${esc(t(`acc.k.${k}`))}</td><td class="n">${fmt(Math.round(y[k] || 0))}</td><td class="n">${fmt(Math.round(a[k] || 0))}</td></tr>` : '');
  const sum = (o, ks) => ks.reduce((x, k) => x + (o[k] || 0), 0);
  let h = `<table class="ledger"><tr><th></th><th class="n">${st.year}</th><th class="n">${esc(t('acc.career'))}</th></tr>`;
  h += `<tr class="sec"><td colspan="3">${esc(t('acc.income'))}</td></tr>${ACC_IN.map(row).join('')}`;
  h += `<tr class="sec"><td colspan="3">${esc(t('acc.costs'))}</td></tr>${ACC_OUT.map(row).join('')}`;
  h += `<tr class="tot"><td>${esc(t('acc.net'))}</td><td class="n">${fmt(Math.round(sum(y, ACC_IN) + sum(y, ACC_OUT)))}</td><td class="n">${fmt(Math.round(sum(a, ACC_IN) + sum(a, ACC_OUT)))}</td></tr>`;
  h += `<tr class="sec"><td colspan="3">${esc(t('acc.memo'))}</td></tr>${ACC_MEMO.map(row).join('')}</table>`;
  if (C.rules2(st)) {
    const c = me.credit || { in: 0, out: 0, n: 0 };
    h += `<h3>${esc(t('acc.backers'))}</h3><p>${me.backers ? esc(t('acc.contract', { c: Math.round(me.backers.cover * 100), s: Math.round(me.backers.share * 100), put: fmt(Math.round(me.backers.in)), took: fmt(Math.round(me.backers.out)), d: Math.max(0, Math.round((me.backers.until - st.days) / 30)) })) : esc(t('acc.no_contract'))}<br>
      <span class="muted">${esc(t('acc.trust', { n: c.n || 0, put: fmt(Math.round(c.in)), took: fmt(Math.round(c.out)), tr: Math.round(C.backersTrust(G, st) * 100) }))}</span></p>`;
    if (me.advances > 0) h += `<p class="muted">${esc(t('acc.advances', { n: fmt(Math.round(me.advances)) }))}</p>`;
  } else h += `<p class="muted">${esc(t('acc.old_rules'))}</p>`;
  const shares = st.log.filter((l) => (l.k === 'sold' || l.k === 'ransomed' || (l.k === 'sold-goods' && l.crew !== undefined)) && l.owner !== undefined).slice(-6).reverse();
  if (shares.length) h += `<h3>${esc(t('acc.shareouts'))}</h3>${shares.map((l) => shareTable(l, true)).join('')}`;
  const bills = st.log.filter((l) => l.k === 'month-bill').slice(-3).reverse();
  if (bills.length) h += `<h3>${esc(t('acc.months'))}</h3>${bills.map((l) => `<p class="muted">${esc(dateText({ year: l.y, day: l.d }))}: ${esc(t('log.month-bill', { ...l, wages: fmt(l.wages), meals: fmt(l.meals), upkeep: fmt(l.upkeep || 0), advances: fmt(l.advances || 0), backers: fmt(l.backers || 0) }))}</p>`).join('')}`;
  return h;
}

/** A prize's share-out (*la parte*), from its log entry. */
function shareTable(l, small = false) {
  const gross = l.gross ?? l.value ?? (l.net + (l.court || 0));
  const args = { ...l, part: money(l.part || 0), parts: fmt(l.parts || 0) };
  const r = (k, v, cls = '') => (v ? `<tr class="${cls}"><td>${esc(t(k, args))}</td><td class="n">${fmt(Math.round(v))}</td></tr>` : '');
  const what = l.k === 'ransomed' ? t('acc.ransom_of', { p: powerName(l.power) }) : l.k === 'sold-goods' ? t('acc.goods_of', { g: goodName(l.g) }) : t('acc.prize_of', { s: l.type ? shipName(l.type) : (lang === 'it' ? 'merci' : 'goods') });
  return `<table class="parte${small ? ' small' : ''}"><tr class="sec"><td colspan="2">${esc(dateText({ year: l.y, day: l.d }))} · ${esc(what)}</td></tr>
    ${r('acc.p.gross', gross)}${r('acc.p.court', -(l.court || 0))}${r('acc.p.net', l.net ?? l.value, 'tot')}
    ${r('acc.p.crew', -l.crew)}${r('acc.p.backers', -l.backers)}${r('acc.p.captain', l.captain)}${r('acc.p.owner', l.owner - (l.backers || 0))}
    ${r('acc.p.mine', l.mine, 'tot')}</table>`;
}

function shareDialog() {
  const l = game.st.log[game.st.log.length - 1];
  if (!l || l.owner === undefined) return;
  dialog(`<h2>${esc(t('acc.shareout'))}</h2>${shareTable(l)}<p class="muted">${esc(t('acc.shareout_hint'))}</p><div class="opts"><button class="primary" data-act="close">${esc(t('ui.ok'))}</button></div>`);
}

// ------------------------------------------------------------------------------ the market

const goodName = (g) => { const x = G.world.goods[g] || G.world.goods[MK.representative(G, g)]; return x ? tx(x, 'name') : g; };
const goodUnit = (g) => tx(G.world.goods[g], 'unit');
const money = (x) => { const a = Math.abs(x); const k = a < 10 ? 100 : a < 100 ? 10 : 1; return (Math.round(x * k) / k).toLocaleString(lang === 'it' ? 'it-IT' : 'en-GB'); };
const pct = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}%`;

/** The port you were in before this one whose prices you remember: { id, k (known), age }. */
function lastSeen(exceptId) {
  const me = game.st.me;
  let best = null;
  for (const [id, k] of Object.entries(me.known || {})) if (id !== exceptId && (!best || k.d > best.k.d)) best = { id, k };
  if (best) best.age = game.st.days - best.k.d;
  return best;
}
/** "a Livorno", "al Zante", "alla Canea" in Italian; the bare name in English (the text says "at"). */
const atPort = (i) => {
  const n = portName(i);
  if (lang !== 'it') return n;
  const m = /^(?:(il|lo|la|i|gli|le) |(l'))(.*)$/i.exec(n);
  if (!m) return `a ${n}`;
  if (m[2]) return `all'${m[3]}`;
  return `${{ il: 'al', lo: 'allo', la: 'alla', i: 'ai', gli: 'agli', le: 'alle' }[m[1].toLowerCase()]} ${m[3]}`;
};
const ageText = (n) => (lang === 'it' ? (n === 0 ? 'oggi' : n === 1 ? 'ieri' : `${n} giorni fa`) : (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`));

function holdBlock(i) {
  const st = game.st;
  const me = st.me;
  const cap = MK.holdCap(G, st);
  const tons = MK.holdTons(G, st);
  const last = lastSeen(G.world.ports[i].id);
  let h = `<h3>${esc(t('mk.hold'))}</h3><p>${esc(t('mk.hold_line', { t: Math.round(tons * 10) / 10, c: cap }))} <span class="meter"><b style="width:${cap ? Math.min(100, (100 * tons) / cap) : 0}%"></b></span></p>`;
  if (!me.hold.length) return `${h}<p class="muted">${esc(t('mk.hold_empty'))}</p>`;
  h += '<table class="hold">';
  let here = 0; let there = 0; let cost = 0;
  for (const l of me.hold) {
    const plan = G.market.ports[i].base[l.g] !== undefined ? MK.sellPlan(G, st, l.g, l.q, l.id, i) : null;
    const v = plan && plan.n ? plan.net : null;
    const k = last?.k.p[l.g];
    const vt = k ? k[1] * (1 - (last.k.c || 0) - G.params.market_brokerage) * l.q : null;
    if (v !== null) here += v;
    if (vt !== null) there += vt;
    cost += l.cost || 0;
    const tag = l.prize ? `<span class="tag ${l.law}">${flagImg(l.power)}${esc(t('mk.prize_goods'))}</span>` : `<span class="muted">${esc(t('mk.cost', { c: fmt(l.cost) }))}</span>`;
    const margin = v !== null && l.cost ? ` <span class="${v >= l.cost ? 'up' : 'down'}">${pct(v / l.cost - 1)}</span>` : '';
    h += `<tr><td>${goodIcon(l.g)} ${esc(goodName(l.g))}<br>${fmt(l.q)} ${esc(goodUnit(l.g))} · ${tag}</td>
      <td class="n">${v !== null ? `${fmt(v)} d.${margin}` : `<span class="muted">${esc(t(plan ? 'mk.not_here_prize' : 'mk.not_here'))}</span>`}</td>
      <td>${v !== null ? `<button class="small" data-act="mk-sell-lot" data-lot="${l.id}" data-g="${l.g}" data-q="${l.q}">${esc(t('port.sell'))}</button>` : ''}</td></tr>`;
  }
  h += '</table>';
  h += `<p class="muted">${esc(t('mk.hold_here', { v: fmt(here) }))}${cost ? ` · ${esc(t('mk.hold_cost', { v: fmt(cost) }))}` : ''}${last && there ? `<br>${esc(t('mk.hold_there', { port: atPort(G.world.portIdx[last.id]), age: ageText(last.age), v: fmt(there) }))}` : ''}</p>`;
  return h;
}

function marketBlock(i) {
  const st = game.st;
  const M = G.market.ports[i];
  if (!M.kind) return `<p class="muted">${esc(t('mk.none'))}</p>`;
  const owner = C.ownerOf(G, st, i);
  const { ctx, goods } = MK.board(G, st, i);
  const last = lastSeen(ctx.id);
  if (!mkt.g || !M.base[mkt.g]) mkt.g = (game.st.me.hold.find((l) => M.base[l.g]) || goods[0]).g;
  let h = `<h3>${esc(t(M.kind === 'local' ? 'mk.local' : 'mk.board'))}</h3>
    <p class="muted">${esc(t('mk.customs', { s: Math.round(ctx.customs * 1000) / 10, b: Math.round(ctx.customs * 500) / 10 }))}${ctx.free ? ` · <b>${esc(t('ui.free_port'))}</b>` : ''}${me_patron_owner(owner) && !ctx.free ? ` · ${esc(t('mk.own_rate'))}` : ''}${ctx.war ? ` · ${esc(t('mk.war'))}` : ''}${ctx.plague ? ` · ${esc(t('mk.plague'))}` : ''}${ctx.alarm >= 2 ? ` · ${esc(t('mk.alarm'))}` : ''}</p>
    <table class="goods-board"><tr class="hd"><td>${esc(t('mk.good'))}</td><td class="n">${esc(t('mk.buy'))}</td><td class="n">${esc(t('mk.sell'))}</td><td class="n" title="${esc(t('mk.trend_t'))}">±</td><td class="n">${esc(t('mk.held'))}</td></tr>`;
  for (const x of goods) {
    const held = game.st.me.hold.filter((l) => l.g === x.g).reduce((a, l) => a + l.q, 0);
    const warn = x.contraband ? ` <span class="tag piracy" title="${esc(t('mk.contraband_t'))}">${esc(t('mk.contraband'))}</span>` : x.banned ? ` <span class="tag" title="${esc(t('mk.banned_t'))}">${esc(t('mk.banned'))}</span>` : '';
    h += `<tr class="row${mkt.g === x.g ? ' sel' : ''}" data-act="mk-sel" data-g="${x.g}"><td>${goodIcon(x.g)} ${esc(goodName(x.g))}${warn}<br><span class="muted">${esc(goodUnit(x.g))}</span></td>
      <td class="n">${money(x.buy)}</td><td class="n">${money(x.sell)}</td><td class="n ${x.trend > 0.02 ? 'up' : x.trend < -0.02 ? 'down' : ''}">${x.trend > 0.02 ? `▲${Math.round(x.trend * 100)}` : x.trend < -0.02 ? `▼${Math.round(-x.trend * 100)}` : '·'}</td><td class="n">${held ? fmt(held) : ''}</td></tr>`;
    if (mkt.g === x.g) h += `<tr class="trade"><td colspan="5">${tradeBar(i, x, last)}</td></tr>`;
  }
  h += '</table>';
  if (last) h += `<p class="muted">${esc(t('mk.vs_last', { port: atPort(G.world.portIdx[last.id]), age: ageText(last.age) }))}</p>`;
  return h;
}
const me_patron_owner = (owner) => game.st.me.patron && game.st.me.patron === owner;

function tradeBar(i, x, last) {
  const st = game.st;
  const q = Math.max(1, Math.floor(mkt.q) || 1);
  const max = MK.maxBuy(G, st, x.g, i);
  const held = st.me.hold.filter((l) => l.g === x.g).reduce((a, l) => a + l.q, 0);
  const k = last?.k.p[x.g];
  const margin = k ? ` · ${esc(t('mk.there', { port: atPort(G.world.portIdx[last.id]), p: money(k[1]) }))} <span class="${k[1] > x.buy ? 'up' : 'down'}">${pct(k[1] / x.buy - 1)}</span>` : '';
  return `<div class="tradebar"><div class="muted">${esc(t(`mk.why.${x.why}`))}${margin}</div>
    <div class="act"><button class="small" data-act="mk-q" data-q="1">1</button><button class="small" data-act="mk-q" data-q="10">10</button><button class="small" data-act="mk-q" data-q="100">100</button>
    <input id="mk-qty" type="number" min="1" step="1" value="${q}" inputmode="numeric" aria-label="${esc(t('mk.qty'))}">
    <button class="small" data-act="mk-q" data-q="${max}" ${max ? '' : 'disabled'}>${esc(t('mk.max'))} ${fmt(max)}</button></div>
    <div id="mk-preview" class="muted">${tradePreview(i, x.g, q)}</div>
    <div class="act"><button class="primary" data-act="mk-buy" ${x.banned || !max ? 'disabled' : ''}>${esc(t('mk.buy'))}</button><button data-act="mk-sell" ${held ? '' : 'disabled'}>${esc(t('mk.sell'))}</button>${held ? `<button class="small" data-act="mk-q" data-q="${held}">${esc(t('mk.all_held', { n: fmt(held) }))}</button>` : ''}</div></div>`;
}

function tradePreview(i, g, q) {
  const st = game.st;
  const c = MK.buyCost(G, st, g, q, i);
  const tons = Math.round(MK.tonsOf(G, g, q) * 10) / 10;
  let s = c ? esc(t('mk.preview_buy', { q: fmt(q), u: goodUnit(g), t: tons, c: fmt(c.total), d: fmt(c.duty + c.fees) })) : '';
  const held = st.me.hold.filter((l) => l.g === g).reduce((a, l) => a + l.q, 0);
  if (held) {
    const p = MK.sellPlan(G, st, g, Math.min(q, held), null, i);
    if (p.n) s += `<br>${esc(t('mk.preview_sell', { q: fmt(p.n), v: fmt(p.net), d: fmt(p.duty + p.court) }))}`;
  }
  return s;
}

function chartPanel() {
  const st = game.st;
  const sel = chartPanel.sel;
  let body = `<h2>${esc(t('ui.chart'))}</h2>${statusBlock()}`;
  if (sel !== undefined && sel !== null) {
    const p = G.world.ports[sel];
    const owner = C.ownerOf(G, st, sel);
    const open = C.portOpen(G, st, sel);
    const from = st.me.at;
    let km = null;
    if (from !== null && from !== sel) {
      const path = (() => { try { return C.portExists(G, st, sel) ? pathKm(from, sel) : null; } catch { return null; } })();
      km = path;
    }
    body += `<h3>${esc(portName(sel))}</h3><p>${flagImg(owner)}${esc(powerName(owner))}<br><span class="muted">${esc(p.period_note || '')}</span></p>
      ${km !== null ? `<p>${Math.round(km)} km</p>` : ''}
      ${!open ? `<p><b>${esc(t('ui.closed_port'))}</b></p>` : ''}
      ${from !== null && from !== sel && open ? `<div class="act"><button class="primary" data-act="sail" data-to="${p.id}">${esc(t('ui.begin'))}</button></div>` : ''}
      ${knownBlock(sel)}`;
  } else body += `<p class="muted">${lang === 'it' ? 'Tocca un porto sulla carta.' : 'Tap a harbour on the chart.'}</p>`;
  return body;
}

/** What the hold would fetch at a port, by the prices you remember there (null: none known). */
function holdAtKnown(j) {
  const st = game.st;
  const k = st.me.known?.[G.world.ports[j].id];
  if (!k || !st.me.hold.length) return null;
  let v = 0;
  for (const l of st.me.hold) {
    const p = k.p[l.g];
    if (!p) continue;
    if (l.prize && !MK.lotTerms(G, st, l, j).ok) continue;
    v += p[1] * (1 - (k.c || 0) - G.params.market_brokerage - (l.prize ? MK.lotTerms(G, st, l, j).cut : 0)) * l.q;
  }
  return Math.round(v);
}

/** The prices you remember at a port, for the chart's panel: what it sells, what your hold would fetch. */
function knownBlock(j) {
  const st = game.st;
  const id = G.world.ports[j].id;
  const k = st.me.known?.[id];
  if (!G.market.ports[j].kind) return `<p class="muted">${esc(t('mk.none'))}</p>`;
  if (!k) return `<p class="muted">${esc(t('mk.unknown'))}</p>`;
  const age = st.days - k.d;
  const here = st.me.at !== null && st.me.at !== j ? st.me.known?.[G.world.ports[st.me.at].id] : null;
  let h = `<h3>${esc(t('mk.known', { age: ageText(age) }))}</h3>`;
  const hv = holdAtKnown(j);
  if (hv !== null) h += `<p>${esc(t('mk.hold_would', { v: fmt(hv) }))}</p>`;
  const rows = Object.entries(k.p).map(([g, [b, sl]]) => {
    const hb = here?.p[g]?.[0];
    const m = hb ? sl / hb - 1 : null;
    return { g, b, sl, m };
  }).sort((a, b) => (b.m ?? -9) - (a.m ?? -9));
  h += `<table class="known"><tr class="hd"><td>${esc(t('mk.good'))}</td><td class="n">${esc(t('mk.buy'))}</td><td class="n">${esc(t('mk.sell'))}</td>${here ? `<td class="n" title="${esc(t('mk.from_here_t'))}">${esc(t('mk.from_here'))}</td>` : ''}</tr>`;
  for (const r of rows) h += `<tr><td>${goodIcon(r.g)} ${esc(goodName(r.g))}</td><td class="n">${money(r.b)}</td><td class="n">${money(r.sl)}</td>${here ? `<td class="n ${r.m > 0.1 ? 'up' : r.m < 0 ? 'down' : ''}">${r.m === null ? '' : pct(r.m)}</td>` : ''}</tr>`;
  return `${h}</table><p class="muted">${esc(t('mk.customs_known', { c: Math.round((k.c || 0) * 1000) / 10 }))}</p>`;
}

function pathKm(a, b) {
  // the same path the campaign will take
  const W = G.world;
  const n = W.ports.length;
  const dist = new Array(n).fill(Infinity);
  const done = new Array(n).fill(false);
  dist[a] = 0;
  for (;;) {
    let u = -1; let best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === b) break;
    done[u] = true;
    for (const v of W.graph[u]) { const d = dist[u] + legKm(u, v); if (d < dist[v]) dist[v] = d; }
  }
  return dist[b];
}

// ------------------------------------------------------------------------------ actions

function onAct(act, data) {
  S.play('oar', 0);
  switch (act) {
    case 'close': closeDialog(); break;
    case 'ng-year': newGameDialog.sel.year = Number(data.year); newGameDialog.draw(); break;
    case 'ng-patron': newGameDialog.sel.patron = data.p || null; newGameDialog.draw(); break;
    case 'ng-go': {
      const s = newGameDialog.sel;
      startCareer({ seed: Math.floor(Math.random() * 1e9), year: s.year, patron: s.patron, chance: s.chance });
      break;
    }
    case 'tab': panelTab = data.tab; refresh(); break;
    case 'mk-sel': mkt.g = data.g; refresh(); break;
    case 'mk-q': mkt.q = Math.max(1, Number(data.q) || 1); refresh(); break;
    case 'mk-buy': if (run({ t: 'buy-goods', good: mkt.g, q: Math.max(1, Math.floor(mkt.q)) })) S.play('coins', 0); break;
    case 'mk-sell': {
      const held = game.st.me.hold.filter((l) => l.g === mkt.g).reduce((a, l) => a + l.q, 0);
      if (run({ t: 'sell-goods', good: mkt.g, q: Math.min(held, Math.max(1, Math.floor(mkt.q))) })) S.play('coins', 0);
      break;
    }
    case 'mk-sell-lot': if (run({ t: 'sell-goods', good: data.g, q: Number(data.q), lot: Number(data.lot) })) { S.play('coins', 0); shareDialog(); } break;
    case 'unload': run({ t: 'unload', id: Number(data.id) }); break;
    case 'provision': run({ t: 'provision', days: Number(data.days) }); break;
    case 'sell': if (run({ t: 'sell-prize', id: Number(data.id) })) shareDialog(); break;
    case 'ransom': if (run({ t: 'ransom-prize', id: Number(data.id) })) shareDialog(); break;
    case 'layup': run({ t: 'lay-up' }); break;
    case 'fitout': run({ t: 'fit-out', backers: false }); break;
    case 'fitout-backers': run({ t: 'fit-out', backers: true }); break;
    case 'backers': run({ t: 'backers' }); break;
    case 'serve': run({ t: 'serve' }); break;
    case 'flag': run({ t: 'flag', id: Number(data.id) }); break;
    case 'keep': run({ t: 'keep-prize', id: Number(data.id) }); break;
    case 'repair': run({ t: 'repair' }); break;
    case 'buy': run({ t: 'buy', type: data.type }); break;
    case 'sellship': run({ t: 'sell-ship', id: Number(data.id) }); break;
    case 'hireall': { const g = C.crewGaps(G, game.st); run({ t: 'hire', ...g }); break; }
    case 'pay': run({ t: 'pay' }); break;
    case 'patente': run({ t: 'patente', power: data.p }); break;
    case 'resign': run({ t: 'resign' }); break;
    case 'release': if (run({ t: 'release' })) ach.add('released', 1); break;
    case 'wait': run({ t: 'wait', days: 7 }); break;
    case 'tochart': enterChart(); break;
    case 'sail': {
      const before = game.st.me.food;
      void before;
      if (run({ t: 'sail', to: data.to })) { chartPanel.sel = null; enterSea(); }
      break;
    }
    case 'adv1': run({ t: 'advance' }); break;
    case 'advN': run({ t: 'advance', n: 30 }); break;
    case 'decide': {
      closeDialog();
      run({ t: 'decide', option: data.o });
      break;
    }
    case 'enc': encounterChoice(data.o); break;
    case 'fight': closeDialog(); startCampaignBattle(data.how === 'auto'); break;
    case 'scen': closeDialog(); startScenario(data.id); break;
    case 'bt-done': closeDialog(); finishBattle(); break;
    case 'menu-save': save(); toast(t('ui.saved')); break;
    case 'menu-title': closeDialog(); game = null; titleScene(); break;
    case 'menu-retire': closeDialog(); run({ t: 'retire' }); break;
    case 'over-title': closeDialog(); store.del(SAVE); game = null; titleScene(); break;
    case 'gyro': toggleGyro(); break;
    default: break;
  }
}

// ------------------------------------------------------------------------------ dialogs

function decisionDialog() {
  const st = game.st;
  const d = st.decision;
  let title; let text; let opts; let extra = '';
  if (d.src === 'timeline') {
    const e = G.timeline.find((x) => x.id === d.id);
    title = st.chance ? tx(e, 'fiction_title') : tx(e, 'title');
    text = st.chance ? tx(e, 'fiction') : tx(e, 'text');
    opts = e.options.map((o) => ({ id: o.id, label: tx(o, 'label') }));
    if (!st.chance) extra = `<p class="date">${esc(e.date)}${e.end ? `–${esc(e.end)}` : ''}</p><p class="src">${e.sources.map((s) => (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title))).join(' · ')}</p>`;
  } else {
    const ev = G.events.find((x) => x.name === d.id);
    title = t(`ev.${d.id}.title`);
    text = t(`ev.${d.id}.text`);
    opts = ev.options.map((o) => ({ id: o.id, label: t(`ev.${d.id}.${o.id}`) }));
  }
  dialog(`<h2>${esc(title)}</h2>${extra}<p>${esc(text)}</p><div class="opts">${opts.map((o) => `<button data-act="decide" data-o="${o.id}">${esc(o.label)}</button>`).join('')}</div>`);
}

function historyNotes() {
  // the history events that just fired (shown once each, as the log records them)
  const st = game.st;
  const seen = (historyNotes.seen ||= new Set());
  const out = [];
  for (const l of st.log) {
    if (l.k !== 'history') continue;
    const key = `${l.y}-${l.d}-${l.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(l.id);
  }
  return out;
}

function encounterDialog() {
  const st = game.st;
  const e = st.encounter;
  const kinds = {};
  for (const s of e.ships) kinds[s] = (kinds[s] || 0) + 1;
  const list = Object.entries(kinds).map(([k, n]) => `${n} × ${esc(shipName(k))}`).join(', ');
  const canHail = (e.kind === 'merchant' || e.kind === 'convoy') && e.law !== 'lawful' && !e.hostile;
  const canEscort = e.kind === 'convoy' && st.me.patron && (e.power === st.me.patron || e.rel === 'friend');
  const ratio = e.ours > 0 ? e.strength / e.ours : 1;
  dialog(`<h2>${esc(t('enc.sighted', { what: t(`enc.${e.kind}`), power: powerName(e.power), n: e.ships.length }))}</h2>
    <p>${flagImg(e.power)} ${list}</p>
    <p><span class="tag ${e.law}">${esc(t(`ui.${e.law}`))}</span> ${e.value ? `· ${lang === 'it' ? 'carico stimato' : 'estimated cargo'} ~${fmt(e.value)} d.` : ''}</p>
    <p>${lang === 'it' ? 'Forza' : 'Strength'}: ${ratio < 0.7 ? (lang === 'it' ? 'più deboli di noi' : 'weaker than us') : ratio < 1.4 ? (lang === 'it' ? 'pari' : 'even') : (lang === 'it' ? 'più forti di noi' : 'stronger than us')}
      · ${esc(t('ui.wind'))} ${windName(e.wind.from)} ${e.wind.force} · ${String(e.hour).padStart(2, '0')}:00</p>
    ${e.hostile ? `<p><b>${esc(t('enc.they_attack'))}</b></p>` : ''}
    ${e.search ? `<p><b>${esc(t('enc.search'))}</b></p>` : ''}
    <p class="muted">${lang === 'it' ? 'Alza il cannocchiale dal ponte (T) per riconoscerli.' : 'Raise the telescope on deck (T) to make them out.'}</p>
    <div class="opts">
      <button class="primary" data-act="enc" data-o="attack">${esc(t('enc.attack'))}</button>
      <button data-act="enc" data-o="evade">${esc(t('enc.evade'))}</button>
      ${canHail ? `<button data-act="enc" data-o="hail">${esc(t('enc.hail'))}</button>` : ''}
      ${canEscort ? `<button data-act="enc" data-o="escort">${esc(t('enc.escort'))}</button>` : ''}
      ${!e.hostile ? `<button data-act="enc" data-o="pass">${esc(t(e.search ? 'enc.heave_to' : 'enc.pass'))}</button>` : ''}
      <button data-act="close">${lang === 'it' ? 'Guarda dal ponte' : 'Look from the deck'}</button>
    </div>`);
  placeEncounter();
}

function windName(deg) {
  const it = ['Tramontana', 'Greco', 'Levante', 'Scirocco', 'Ostro', 'Libeccio', 'Ponente', 'Maestro'];
  const en = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const k = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return (lang === 'it' ? it : en)[k];
}

function encounterChoice(o) {
  const st = game.st;
  if (o === 'attack') {
    if (!run({ t: 'attack' })) return;
    fightChoice();
  } else if (o === 'evade') {
    closeDialog();
    run({ t: 'evade' });
    if (game.st.battle) { toast(t('enc.caught')); fightChoice(); } else toast(t('enc.evaded'));
  } else if (o === 'hail') { closeDialog(); run({ t: 'hail' }); }
  else if (o === 'escort') { closeDialog(); run({ t: 'escort' }); }
  else if (o === 'pass') { closeDialog(); run({ t: 'pass' }); }
  void st;
}

function fightChoice() {
  dialog(`<h2>${esc(t('enc.attack'))}</h2><div class="opts">
    <button class="primary" data-act="fight" data-how="play">${esc(t('ui.play_battle'))}</button>
    <button data-act="fight" data-how="auto">${esc(t('ui.auto_battle'))}</button></div>`);
}

function overDialog() {
  const st = game.st;
  const me = st.me;
  dialog(`<h2>${esc(t('ui.over'))}</h2><p>${esc(dateText(st))}</p>
    <table><tr><td>${esc(t('ui.score'))}</td><td class="n"><b>${fmt(C.score(G, st))}</b></td></tr>
    <tr><td>${esc(t('ui.prizes'))}</td><td class="n">${me.stats.prizes}</td></tr>
    <tr><td>${esc(t('ui.renown'))}</td><td class="n">${Math.round(me.renown)}</td></tr>
    <tr><td>${esc(t('ui.rank'))}</td><td class="n">${esc(t(`rank.${G.ranks[C.rankOf(G, st)].id}`))}</td></tr>
    <tr><td>${esc(t('ui.fingerprint'))}</td><td class="n"><code>${C.fingerprint(st)}</code></td></tr></table>
    <div class="opts"><button class="primary" data-act="over-title">${esc(t('ui.ok'))}</button></div>`);
}

function logDialog() {
  if (!game) return;
  const st = game.st;
  const rows = st.log.slice(-60).reverse().map((l) => {
    let txt;
    if (l.k === 'history') {
      const e = G.timeline.find((x) => x.id === l.id);
      txt = `<b>${esc(st.chance ? tx(e, 'fiction_title') : tx(e, 'title'))}</b>`;
    } else if (l.k === 'event') txt = esc(t(`ev.${l.id}.title`));
    else {
      const args = { ...l };
      if (args.port) args.port = portName(G.world.portIdx[args.port] ?? 0);
      if (args.to) args.to = portName(G.world.portIdx[args.to] ?? 0);
      if (args.outcome) args.outcome = t(`ui.${args.outcome}`);
      if (args.g) args.g = goodName(args.g);
      if (args.power) args.power = powerName(args.power);
      if (args.type && l.k === 'flag') args.type = shipName(args.type);
      for (const k of ['gross', 'net', 'mine', 'court', 'crew', 'value', 'wages', 'meals', 'upkeep', 'advances', 'backers', 'pay', 'put', 'took', 'owed']) if (typeof args[k] === 'number') args[k] = fmt(args[k]);
      txt = esc(t(`log.${l.k}`, args));
    }
    return `<div><span class="muted">${l.d + 1}/${l.y}</span> ${txt}</div>`;
  }).join('');
  dialog(`<h2>${esc(t('ui.log'))}</h2><div class="log-list">${rows}</div><p class="muted">${esc(t('ui.fingerprint'))}: <code>${C.fingerprint(st)}</code> · ${game.log.length} ${lang === 'it' ? 'comandi' : 'commands'}</p>
    <div class="opts"><button data-act="close">${esc(t('ui.close'))}</button></div>`, { wide: true });
}

function menuDialog() {
  dialog(`<h2>Guerra di Corsa</h2><div class="opts">
    <button data-act="menu-save">${esc(t('ui.save'))}</button>
    <button data-act="gyro">${lang === 'it' ? 'Giroscopio (telefono)' : 'Gyroscope (phone)'}</button>
    <button onclick="window.openachievements?.showList?.()">${esc(t('ui.achievements'))}</button>
    <button data-act="menu-retire">${esc(t('ui.retire'))}</button>
    <button data-act="menu-title">${lang === 'it' ? 'Torna al titolo' : 'Back to the title'}</button>
    <button data-act="close">${esc(t('ui.close'))}</button></div>`);
}

function historyDialog() {
  const rows = G.timeline.map((e) => `<div class="ev"><b>${esc(e.date)}${e.end ? `–${esc(e.end)}` : ''}</b> · ${esc(tx(e, 'title'))}<br>${esc(tx(e, 'text'))}<br>
    <span class="src">${e.sources.map((s) => (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title))).join(' · ')}</span></div>`).join('');
  dialog(`<h2>${esc(t('ui.history'))}</h2><div class="timeline-list">${rows}</div><div class="opts"><button data-act="close">${esc(t('ui.close'))}</button></div>`, { wide: true });
}

function howDialog() {
  const it = `<h2>Come si gioca</h2>
    <p>Sei un capitano: cominci con una fusta, al servizio di una potenza che ti dà la <b>patente di corsa</b>. La patente dice chi è preda legittima: i nemici del tuo patrono. Prendere altri è <b>pirateria</b>: ti chiude i porti e ti fa cacciare.</p>
    <p><b>La carta</b>: scegli un porto e salpa. Ogni giorno in mare consuma viveri e acqua; le galere ne portano poca. Si avvistano vele: mercantili, convogli, corsari, galere di guardia. Puoi attaccare, fuggire, fermare e <b>visitare</b> una nave neutrale, scortare un convoglio amico.</p>
    <p><b>Dal ponte di poppa</b> guardi intorno (mouse o dito), cammini sul ponte (WASD), alzi il <b>cannocchiale</b> (T, o tasto destro) per riconoscere tipi e bandiere. In battaglia governi la tua capitana (frecce: timone e voga), spari coi cannoni di prua (F), mandi la gente all'<b>arrembaggio</b> (B) e dai ordini alla flotta con bandiere, fanali di notte o colpi di segnale (1–7): le altre navi rispondono con ritardo. Tab: la vista tattica.</p>
    <p><b>Le prede</b> si vendono nei porti del tuo patrono (il suo tribunale ne prende una parte), nei porti franchi come Livorno dopo il 1593, o si lasciano riscattare ai proprietari. Il ricavato si divide a parti: metà a te come armatore, metà alla ciurma.</p>
    <p><b>Il mercato</b>: nei porti con un mercato compri e vendi merci, ognuna col suo prezzo in ogni porto (costa poco dove si produce, caro dove si cerca), che varia e si muove coi tuoi acquisti e le tue vendite. Le galere hanno poca stiva, le navi tonde molta; ogni potenza ha la sua dogana, Livorno porto franco poca. Puoi sbarcare nella stiva il carico di una preda e venderlo altrove. Vendere merci da guerra all'altra parte è contrabbando: le galere di guardia visitano le stive.</p>
    <p><b>I prigionieri</b> si liberano o si scambiano; i rematori incatenati delle galere prese vengono liberati. Non si comprano né si vendono persone.</p>
    <p><b>La fama</b> ti fa salire di grado: dalla fusta alla galea, a una squadra.</p>`;
  const en = `<h2>How to play</h2>
    <p>You are a captain: you begin with a fusta, in the service of a power that grants you a <b>licence to raid</b>. The licence says who is lawful prey: your patron's enemies. Taking anyone else is <b>piracy</b>: harbours close to you and you are hunted.</p>
    <p><b>The chart</b>: choose a harbour and set sail. Every day at sea eats victuals and water; galleys carry little. Sails are sighted: merchantmen, convoys, corsairs, guard galleys. You may attack, run, stop and <b>search</b> a neutral ship, escort a friendly convoy.</p>
    <p><b>From the poop deck</b> you look about (mouse or finger), walk the deck (WASD), raise the <b>telescope</b> (T, or the right button) to make out types and flags. In battle you steer your capitana (arrows: helm and stroke), fire the bow guns (F), send your men to <b>board</b> (B) and give orders to your fleet with flags, lanterns at night or signal guns (1–7): the other ships answer with a delay. Tab: the tactical view.</p>
    <p><b>Prizes</b> are sold in your patron's harbours (its court takes a share), in free ports such as Livorno after 1593, or ransomed to their owners. The proceeds are shared: half to you as owner, half to the crew.</p>
    <p><b>The market</b>: in harbours with a market you buy and sell goods, each with its own price in each port (cheap where it is produced, dear where it is wanted), which wanders and moves with your own buying and selling. Galleys have small holds, roundships big ones; every power has its customs, Livorno's free port little. You may land a prize's cargo into your hold and sell it elsewhere. Selling war goods to the other side is contraband: guard galleys search holds.</p>
    <p><b>Prisoners</b> are released or exchanged; the chained rowers of captured galleys go free. No person is bought or sold.</p>
    <p><b>Renown</b> raises your rank: from a fusta to a galley, to a squadron.</p>`;
  dialog(`${lang === 'it' ? it : en}<div class="opts"><button data-act="close">${esc(t('ui.close'))}</button></div>`, { wide: true });
}

function aboutDialog() {
  const it = lang === 'it';
  dialog(`<h2>${esc(t('ui.about'))}</h2>
    <p>${it ? 'Un gioco di Marco Montanari. Il mondo è quello di <i>Le Mude</i> (Lilienstern): porti, coste, rotte, merci e storia, con i porti e le potenze dell\'età dei corsari.' : 'A game by Marco Montanari. The world is <i>Le Mude</i>\'s (Lilienstern): ports, coasts, lanes, goods and history, with the ports and powers of the corsairs\' age.'}</p>
    <p>${it ? 'Coste' : 'Coasts'}: Natural Earth (public domain). ${it ? 'Porti' : 'Ports'}: Wikidata (CC0). three.js (MIT). IM Fell (OFL).</p>
    <p>${it ? 'Le navi, le bandiere, i porti sono disegnati nel codice: niente modelli. Le fonti di navi e bandiere sono in docs/SHIPS.md; la storia, con una fonte per ogni evento, in docs/HISTORY.md.' : 'Ships, flags and harbours are drawn in code: no models. The sources for ships and flags are in docs/SHIPS.md; the history, with a source for each event, in docs/HISTORY.md.'}</p>
    <p>${it ? '<b>Prigionia e schiavitù.</b> Il riscatto dei prigionieri e la schiavitù di galera erano al centro della guerra di corsa, da tutte le parti: nei bagni di Algeri e di Livorno, sui banchi delle galere cristiane e musulmane. Il gioco lo racconta nella sua storia; non ne fa un meccanismo né un guadagno: i prigionieri si liberano o si scambiano, i rematori sono uomini liberi pagati. Vedi docs/ETHICS.md.' : '<b>Captivity and slavery.</b> Ransom and galley slavery were at the heart of the corsair war, on all sides: in the bagnios of Algiers and Livorno, on the benches of Christian and Muslim galleys. The game tells it in its history; it does not make it a mechanic or a profit: prisoners are released or exchanged, rowers are free paid men. See docs/ETHICS.md.'}</p>
    <p>${it ? 'Codice' : 'Code'}: GPL-3.0-or-later.</p>
    <div class="opts"><button data-act="close">${esc(t('ui.close'))}</button></div>`, { wide: true });
}

function scenarioDialog() {
  const cards = G.scenarios.map((s) => `<button class="card" data-act="scen" data-id="${s.id}"><b>${esc(t(`scenario.${s.id}.title`))}</b>${flagImg(s.power)}<p>${esc(t(`scenario.${s.id}.text`))}</p></button>`).join('');
  dialog(`<h2>${esc(t('ui.scenarios'))}</h2><div class="cards">${cards}</div><div class="opts"><button data-act="close">${esc(t('ui.back'))}</button></div>`, { wide: true });
}

// ------------------------------------------------------------------------------ the sea (campaign)

const seaShips = [];
function enterSea() {
  if (!game) return;
  mode = 'sea';
  removePort();
  const st = game.st;
  view.clearShips();
  seaShips.length = 0;
  const e = st.encounter;
  const hour = e ? e.hour : 10;
  const wind = e ? e.wind : { from: 320, force: 3 };
  view.setWeather({ windFrom: wind.from, force: wind.force, sea: e ? e.seaState : 1, hour, fog: 0, cloud: 0.3 });
  const power = st.me.patron || 'default';
  st.me.fleet.forEach((s, k) => {
    const id = `f${k}`;
    view.addShip(id, s.type, power);
    seaShips.push({ id, x: (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 70, y: -Math.ceil(k / 2) * 20, h: 0, v: 3.5 });
  });
  view.follow = 'f0';
  view.setMode('deck');
  if (e) placeEncounter();
  showOnly('sea');
  S.ambience(e ? e.seaState : 1, wind.force);
  refresh();
}

function placeEncounter() {
  const st = game.st;
  const e = st.encounter;
  if (!e || mode !== 'sea') return;
  const spec = C.battleSpec(G, st, e);
  const h0 = (spec.sides[0].ships[0].h * Math.PI) / 180;
  // our fleet as the battle will place it
  seaShips.forEach((s, k) => { const p = spec.sides[0].ships[k]; if (p) { s.x = p.x; s.y = p.y; s.h = h0; } });
  for (const id of [...view.ships.keys()]) if (String(id).startsWith('e')) view.removeShip(id);
  spec.sides[1].ships.forEach((p, k) => {
    const id = `e${k}`;
    view.addShip(id, p.type, e.power);
    seaShips.push({ id, x: p.x, y: p.y, h: (p.h * Math.PI) / 180, v: 2, enemy: true });
  });
}

function seaDrift(dt) {
  for (const s of seaShips) {
    s.x += Math.sin(s.h) * s.v * dt;
    s.y += Math.cos(s.h) * s.v * dt;
    const d = G.ships[view.ships.get(s.id)?.d?.id || 'galea'];
    view.place(s.id, s.x, s.y, s.h, { cadence: s.enemy ? 0 : 2, sails: view.windForce >= 2 || d?.class === 'sail', lit: view.night > 0.5 });
  }
}

// ------------------------------------------------------------------------------ the harbour

function removePort() { if (portGroup) { view.scene.remove(portGroup); portGroup = null; } }

function enterPort() {
  if (!game) return;
  mode = 'port';
  const st = game.st;
  const i = st.me.at;
  view.clearShips();
  removePort();
  seaShips.length = 0;
  const owner = C.ownerOf(G, st, i);
  const flag = flagMesh(flagOf(G, owner), 6);
  portGroup = buildPort(G.world.ports[i].id, G.portInfo[i].culture || 'christian', { flag, cargo: quayCargo(G.market.ports[i].goods) });
  portGroup.position.set(0, 0, -40);
  view.scene.add(portGroup);
  const m = (st.days * 7) % 24;
  view.setWeather({ windFrom: 300, force: 1, sea: 0.4, hour: 8 + (m % 10), fog: 0, cloud: 0.25 });
  // your ships moored at the quay, stern to; other ships at anchor
  st.me.fleet.forEach((s, k) => {
    view.addShip(`p${k}`, s.type, st.me.patron || 'default');
    view.place(`p${k}`, -60 + k * 16, -60 + G.ships[s.type].length / 2 + 8, Math.PI, { cadence: 0, sails: false });
  });
  const others = [['nave', owner], ['galea', owner], ['tartana', 'ragusa']];
  others.forEach(([ty, pw], k) => { view.addShip(`o${k}`, ty, pw); view.place(`o${k}`, 60 + k * 45, 40 + k * 25, 0.4 + k, { cadence: 0, sails: false }); });
  view.follow = null;
  view.setMode('orbit');
  Object.assign(view.orbit, { cx: 0, cz: -60, r: 230, h: 70, a: 0.4, speed: 0.02, look: 10 });
  showOnly('port');
  S.ambience(0.4, 1);
  panelTab = panelTab || 'market';
  refresh();
  const notes = historyNotes();
  if (notes.length && !game.st.decision) showHistoryNote(notes);
}

function showHistoryNote(ids) {
  const st = game.st;
  const html = ids.slice(-3).map((id) => {
    const e = G.timeline.find((x) => x.id === id);
    return `<h2>${esc(st.chance ? tx(e, 'fiction_title') : tx(e, 'title'))}</h2>${st.chance ? '' : `<p class="date">${esc(e.date)}</p>`}<p>${esc(st.chance ? tx(e, 'fiction') : tx(e, 'text'))}</p>`;
  }).join('');
  dialog(`${html}<div class="opts"><button data-act="close">${esc(t('ui.ok'))}</button></div>`);
}

// ------------------------------------------------------------------------------ the chart

async function enterChart() {
  if (!game) return;
  mode = 'chart';
  showOnly('chart');
  if (!chartReady) {
    const [coast, rivers] = await Promise.all(CHART_FILES.map(async (p) => (await fetch(p)).json()));
    const lanes = { type: 'FeatureCollection', features: G.world.legs.map((l) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: l.coords }, properties: { from: G.world.ports[l.a].id, to: G.world.ports[l.b].id } })) };
    const words = lang === 'it'
      ? { title: 'GUERRA DI CORSA', cartouche: 'Carta del mare di mezzo', cartouche2: 'per i capitani di galera, 1500–1650', scale: 'miglia', adriatic: 'Golfo di Venezia', blacksea: 'Mar Maggiore', aegean: 'Arcipelago', ocean: 'Oceano', levant: 'Mare di Levante', med: 'Mare Mediterraneo', channel: 'Manica', barbary: 'Barberia' }
      : { title: 'GUERRA DI CORSA', cartouche: 'A chart of the middle sea', cartouche2: 'for galley captains, 1500–1650', scale: 'miles', adriatic: 'Gulf of Venice', blacksea: 'Black Sea', aegean: 'Archipelago', ocean: 'Ocean', levant: 'Levant Sea', med: 'Mediterranean', channel: 'Channel', barbary: 'Barbary' };
    window.CorsaChart.init($('#chart'), { coast, rivers, lanes, ports: G.world.ports, words }, { onPort: (id) => { chartPanel.sel = G.world.portIdx[id]; refresh(); } });
    const z = document.createElement('div');
    z.className = 'zoom';
    z.innerHTML = '<button id="cz-in">+</button><button id="cz-out">−</button>';
    $('#chart').appendChild(z);
    $('#cz-in').onclick = () => window.CorsaChart.zoom(1 / 1.4);
    $('#cz-out').onclick = () => window.CorsaChart.zoom(1.4);
    chartReady = true;
  }
  refresh();
  const here = game.st.me.at ?? game.st.me.voyage.path[game.st.me.voyage.leg];
  const p = G.world.ports[here];
  window.CorsaChart.focus(p.lon, p.lat, 900);
}

/** The hold's worth at each port you know, against what it fetches where you are. */
function chartNote(i, ref) {
  if (!game.st.me.hold.length || i === game.st.me.at) return {};
  const v = holdAtKnown(i);
  if (v === null || v <= 0) return {};
  if (ref === null) return { note: `≈${fmt(v)} d.` };
  const d = v - ref;
  return { note: `${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))} d.`, noteUp: d > 0, noteDown: d < 0 };
}

function drawChart() {
  const st = game.st;
  const me = st.me;
  const ref = me.at !== null && me.hold.length ? holdAtKnown(me.at) : null;
  const ports = G.world.ports.map((p, i) => {
    const owner = st.owners[p.id];
    return {
      owner, colour: G.world.powers[owner]?.color || '#888', closed: C.portExists(G, st, i) && !C.portOpen(G, st, i), plague: !!st.plague[p.id],
      label: C.portExists(G, st, i) ? (p.period || p[`name_${lang}`]) : '', minor: !G.portInfo[i].market && !G.portInfo[i].arsenal,
      home: me.patron && G.world.powers[me.patron].home.includes(p.id), market: G.portInfo[i].market, selected: chartPanel.sel === i, mine: i === me.at,
      known: !!me.known?.[p.id], stale: me.known?.[p.id] ? st.days - me.known[p.id].d > 90 : false, ...chartNote(i, ref),
    };
  });
  const convoys = [];
  if (me.voyage) {
    const v = me.voyage;
    const leg = legKm(v.path[v.leg], v.path[v.leg + 1]);
    convoys.push({ id: 0, kind: 'muda', leg: [G.world.ports[v.path[v.leg]].id, G.world.ports[v.path[v.leg + 1]].id], frac: leg ? v.km / leg : 0, path: v.path.map((i) => G.world.ports[i].id), colour: G.world.powers[me.patron]?.color || '#333', mine: true, selected: true });
  } else convoys.push({ id: 0, kind: 'muda', port: G.world.ports[me.at].id, colour: G.world.powers[me.patron]?.color || '#333', mine: true });
  window.CorsaChart.draw({ ports, convoys });
}

// ------------------------------------------------------------------------------ battles

function startCampaignBattle(auto) {
  const st = game.st;
  const spec = st.battle.spec;
  if (auto) {
    const ok = run({ t: 'battle', orders: [], auto: true });
    if (ok) battleReport(game.st.lastBattle, null);
    return;
  }
  battleCtx = { kind: 'campaign' };
  beginBattle(spec);
}

function startScenario(id) {
  const sc = G.scenarios.find((s) => s.id === id);
  const spec = {
    seed: `scenario|${id}`, wind: { from: sc.wind[0], force: sc.wind[1] }, sea: sc.sea, hour: sc.hour, goal: sc.goal,
    protect: sc.protect ?? -1, target: sc.target || null,
    sides: [{ power: sc.power, ships: sc.mine.map((s) => ({ morale: 70, kind: s.name === 'nave' ? 'merchant' : 'warship', ...s })) },
      { power: sc.enemy, ships: sc.theirs.map((s) => ({ morale: 65, ...s })), resolve: 0.85 }],
  };
  battleCtx = { kind: 'scenario', id };
  game = null;
  beginBattle(spec);
  setTimeout(() => toast(t(`goal.${sc.goal}`), 4000), 400);
}

function beginBattle(spec) {
  removePort();
  mode = 'battle';
  closeDialog();
  battle = new BattleScene(G, view, spec, {
    t,
    shipName: (s) => (s.side === 0 && s.i === 0 ? (lang === 'it' ? 'la capitana' : 'the flagship') : `${shipName(s.type)}${s.side === 0 ? '' : ` (${powerName(s.power)})`}`),
    onMessage: (text, kind) => addMsg(text, kind),
    onSound: (k, dist, n) => S.play(k, dist, n),
    onEnd: (result, orders, sc) => battleEnded(result, orders, sc),
  });
  view.setMode('deck');
  view.look = { yaw: 0, pitch: -0.06, x: 0, z: 0 };
  showOnly('battle');
  $('#b-goal').textContent = t(`goal.${spec.goal}`);
  $('#b-msgs').innerHTML = '';
  $('#b-hint').textContent = phone ? t('ui.phone_hint') : t('ui.deck_hint');
  S.ambience(spec.sea ?? 1, spec.wind?.force ?? 2);
}

function battleEnded(result, orders, sc) {
  const won = result.outcome === 'win';
  if (battleCtx?.kind === 'scenario') {
    if (won) ach.unlock(scenarioAchievement(battleCtx.id));
    const fsCaptures = result.ships.some((s) => s.side === 1 && s.status === 'captured');
    if (won && fsCaptures) ach.unlock('ARREMBAGGIO');
    if (sc.orders.some((o) => o.k === 'signal' && o.via === 'lantern')) ach.unlock('LANTERNE');
    // the replay check: the same orders on a fresh battle give the same result
    const again = runBattle(G, sc.spec, sc.orders);
    const same = fingerprint(again.result) === sc.fp;
    battleReport({ outcome: result.outcome, taken: result.ships.filter((s) => s.side === 1 && s.status === 'captured').length, fp: sc.fp, same }, battleCtx);
    return;
  }
  // a campaign battle: the campaign replays it from the orders
  battleCtx.orders = orders;
  battleCtx.fp = sc.fp;
  if (orders.some((o) => o.k === 'signal' && o.via === 'lantern')) ach.unlock('LANTERNE');
  const taken = result.ships.filter((s) => s.side === 1 && s.status === 'captured').length;
  if (won && taken) ach.unlock('ARREMBAGGIO');
  battleReport({ outcome: result.outcome, taken }, battleCtx);
}

function battleReport(r, ctx) {
  const lines = [`<p><b>${esc(t(`ui.${r.outcome}`))}</b> · ${esc(t('ui.taken', { n: r.taken || 0 }))}${r.value ? ` · ~${fmt(r.value)} d.` : ''}</p>`];
  if (r.same !== undefined) lines.push(`<p class="muted">${r.same ? esc(t('ui.replay_ok')) : 'replay mismatch!'} <code>${r.fp}</code></p>`);
  dialog(`<h2>${esc(t('ui.result'))}</h2>${lines.join('')}<div class="opts"><button class="primary" data-act="bt-done">${esc(t('ui.ok'))}</button></div>`);
  if (!ctx) battleCtx = { kind: 'auto' };
  if (r.outcome === 'win') ach.add('battles_won', 1);
}

function finishBattle() {
  if (battle && !battle.done) return;
  const ctx = battleCtx;
  battle = null;
  battleCtx = null;
  if (ctx?.kind === 'scenario' || !game) { game = null; titleScene(); return; }
  if (ctx?.kind === 'campaign') {
    const before = game.st.me.stats.prizes;
    const ok = run({ t: 'battle', orders: ctx.orders });
    if (ok) {
      const lb = game.st.lastBattle;
      if (lb.fp !== ctx.fp) console.warn('campaign replay gave a different battle', lb.fp, ctx.fp);
      const n = game.st.me.stats.prizes - before;
      if (n > 0) { ach.add('prizes', n); ach.add('prize_ducats', Math.round(lb.value)); }
    }
    return;
  }
  // auto-resolved: already applied
  const lb = game.st.lastBattle;
  if (lb?.taken) { ach.add('prizes', lb.taken); ach.add('prize_ducats', Math.round(lb.value)); }
  afterCommand();
}

function addMsg(text, kind) {
  const box = $('#b-msgs');
  const d = document.createElement('div');
  d.className = kind ? `m-${kind}` : '';
  d.textContent = text;
  box.appendChild(d);
  while (box.children.length > 6) box.removeChild(box.firstChild);
  setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 1000); }, 7000);
}

function bindBattleHud() {
  const hold = (id, on, off) => {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); on(); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => off());
  };
  hold('#h-left', () => { helmIn.left = true; }, () => { helmIn.left = false; });
  hold('#h-right', () => { helmIn.right = true; }, () => { helmIn.right = false; });
  $('#h-up').onclick = () => cadence(1);
  $('#h-down').onclick = () => cadence(-1);
  $('#h-sails').onclick = () => battle?.helm({ sails: !battle.B.ships[0].sails });
  $('#o-fire').onclick = () => battle?.order({ k: 'fire' });
  $('#o-board').onclick = () => { battle?.order({ k: 'board' }); battle?.order({ k: 'posture', p: 'assault' }); };
  $('#o-scope').onclick = () => toggleScope();
  $('#o-sig').onclick = () => toggleSigMenu();
  $('#o-view').onclick = () => toggleTactical();
  $('#o-speed').onclick = () => { if (!battle) return; battle.speed = battle.speed >= 4 ? 1 : battle.speed * 2; $('#o-speed').textContent = `${battle.speed}×`; };
  $('#o-auto').onclick = () => battle?.order({ k: 'auto', on: !battle.B.flag.auto });
  $('#o-lant').onclick = () => battle?.order({ k: 'lanterns', on: !battle.B.lanterns });
  for (const b of document.querySelectorAll('#b-board [data-o]')) b.onclick = () => battle?.order({ k: 'posture', p: b.dataset.o });
}

const helmIn = { left: false, right: false, rudder: 0 };
function driveHelm(dt) {
  if (!battle || battle.B.flag.auto) return;
  const l = helmIn.left || keys.has('ArrowLeft');
  const r = helmIn.right || keys.has('ArrowRight');
  const want = l && !r ? -1 : r && !l ? 1 : 0;
  // the helm moves at a steady pace, in steps of a quarter (fewer orders in the log)
  const target = want;
  helmIn.rudder += Math.sign(target - helmIn.rudder) * Math.min(Math.abs(target - helmIn.rudder), dt * 2.5);
  const q = Math.round(helmIn.rudder * 4) / 4;
  if (q !== battle.B.ships[0].rudder) battle.helm({ rudder: q });
}

function cadence(d) {
  if (!battle) return;
  const c = Math.max(0, Math.min(4, battle.B.ships[0].cadence + d));
  battle.helm({ cadence: c });
  S.play('whistle', 0);
}

function toggleSigMenu() {
  const m = $('#sigmenu');
  if (!m.hidden) { m.hidden = true; return; }
  const night = battle && battle.B.hour >= 20 || battle && battle.B.hour < 6;
  const vias = ['flag', 'lantern', 'gun'];
  const cur = battle?.via || (night ? 'lantern' : 'flag');
  m.innerHTML = `<div class="via">${vias.map((v) => `<button data-via="${v}" class="${v === cur ? 'on' : ''}">${esc(t(`sig.via_${v}`))}</button>`).join('')}</div>`
    + ['line', 'follow', 'chase', 'attack', 'board', 'retreat', 'hold'].map((s, i) => `<button data-sig="${s}">${i + 1}. ${esc(t(`sig.${s}`))}</button>`).join('');
  m.hidden = false;
  for (const b of m.querySelectorAll('[data-via]')) b.onclick = () => { battle.via = b.dataset.via; toggleSigMenu(); toggleSigMenu(); };
  for (const b of m.querySelectorAll('[data-sig]')) b.onclick = () => { battle.signal(b.dataset.sig); m.hidden = true; };
}

function toggleTactical() {
  if (mode !== 'battle') return;
  view.setMode(view.mode === 'tactical' ? 'deck' : 'tactical');
  if (view.mode === 'tactical') { const s = view.ships.get(0); if (s) { view.tac.cx = s.x; view.tac.cz = -s.y; } setScope(false); }
  $('#o-view').textContent = view.mode === 'tactical' ? t('ui.deck') : t('ui.tactical');
}

function battleHud() {
  const s = battle.status();
  $('#wind-arrow').setAttribute('transform', `rotate(${(s.windFrom + 180) % 360})`);
  $('#b-wind').textContent = `${windName(s.windFrom)} ${s.force} · ${String(Math.floor(s.hour)).padStart(2, '0')}:${String(Math.floor((s.hour % 1) * 60)).padStart(2, '0')}`;
  $('#b-speed').textContent = `${s.knots.toFixed(1)} ${lang === 'it' ? 'nodi' : 'knots'}${s.fatigue > 0.5 ? (lang === 'it' ? ' · ciurma stanca' : ' · rowers tiring') : ''}`;
  $('#b-cad').textContent = `${t('ui.cadence')}: ${t(`cad.${s.cadence}`)}`;
  $('#h-cad').textContent = t(`cad.${s.cadence}`);
  $('#b-hull b').style.width = `${Math.max(0, s.hull)}%`;
  $('#b-mor b').style.width = `${Math.max(0, s.morale)}%`;
  $('#h-sails').classList.toggle('on', s.sails);
  $('#o-auto').classList.toggle('on', s.auto);
  $('#o-lant').classList.toggle('on', s.lanterns);
  $('#b-guns').innerHTML = s.guns.map((g) => `<span class="${g.ready ? 'ready' : ''}">${g.n}× ${g.id}${g.ready ? ' ✓' : ` ${Math.ceil(g.left)}s`}</span>`).join('');
  const b = s.board;
  $('#b-board').hidden = !b;
  if (b) {
    $('#bb-mine').textContent = `${b.mine} (${b.mor})`;
    $('#bb-theirs').textContent = `${b.theirs} (${b.theirMor})`;
    $('#bb-bar').style.width = `${(100 * b.mine) / Math.max(1, b.mine + b.theirs)}%`;
    for (const x of document.querySelectorAll('#b-board [data-o]')) x.classList.toggle('on', x.dataset.o === b.posture);
  }
  minimap();
}

function minimap() {
  const c = $('#minimap');
  const g = c.getContext('2d');
  const B = battle.B;
  const fs = B.ships[0];
  const R = c.width / 2;
  const scale = R / 1500;
  g.clearRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(239,226,194,0.25)';
  g.beginPath(); g.arc(R, R, R * 0.66, 0, Math.PI * 2); g.stroke();
  for (const s of B.ships) {
    const x = R + (s.x - fs.x) * scale;
    const y = R - (s.y - fs.y) * scale;
    if (Math.hypot(x - R, y - R) > R - 3) continue;
    g.save();
    g.translate(x, y);
    g.rotate(s.h);
    g.fillStyle = s.status === 'sunk' ? '#555' : s.status === 'captured' ? (s.capturedBy === 0 ? '#9fe08a' : '#888') : s.side === 0 ? (s.i === 0 ? '#ffe08a' : '#a8d8ff') : '#ff8a70';
    g.beginPath(); g.moveTo(0, -6); g.lineTo(3.5, 5); g.lineTo(-3.5, 5); g.closePath(); g.fill();
    g.restore();
    if (s.i === battle.target) { g.strokeStyle = '#ff8a70'; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.stroke(); }
  }
  if (B.target) {
    g.fillStyle = '#9fe08a';
    g.fillRect(R + (B.target[0] - fs.x) * scale - 3, R - (B.target[1] - fs.y) * scale - 3, 6, 6);
  }
}

// ------------------------------------------------------------------------------ the deck: looking, walking, the telescope

function bindInput() {
  const cv = $('#scene');
  let drag = null;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    if (e.button === 2 && view.mode === 'deck') { setScope(true); return; }
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 };
    if (!phone && view.mode === 'deck' && e.pointerType === 'mouse' && mode === 'battle' && !document.pointerLockElement) {
      try { cv.requestPointerLock?.(); } catch { /* */ }
    }
  });
  cv.addEventListener('pointerup', (e) => {
    if (e.button === 2) { setScope(false); return; }
    if (drag && drag.moved < 6 && view.mode === 'tactical' && battle) pickTarget(e.clientX, e.clientY);
    drag = null;
  });
  window.addEventListener('pointermove', (e) => {
    if (document.pointerLockElement === cv) { lookBy(e.movementX, e.movementY, 0.0024); return; }
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (view.mode === 'deck') lookBy(dx, dy, phone ? 0.006 : 0.004);
    else if (view.mode === 'tactical') { view.tac.az -= dx * 0.006; view.tac.pol = Math.max(0.25, Math.min(1.35, view.tac.pol - dy * 0.004)); }
    else if (view.mode === 'orbit') { view.orbit.a -= dx * 0.004; }
  });
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (view.mode === 'tactical') view.tac.dist = Math.max(80, Math.min(2500, view.tac.dist * (e.deltaY > 0 ? 1.12 : 0.89)));
    else if (view.mode === 'deck' && scopeState.on) view.zoomTarget = Math.max(3, Math.min(12, view.zoomTarget * (e.deltaY > 0 ? 0.85 : 1.18)));
    else if (view.mode === 'orbit') view.orbit.r = Math.max(40, Math.min(600, view.orbit.r * (e.deltaY > 0 ? 1.1 : 0.9)));
  }, { passive: false });
  // pinch on phones: the telescope's zoom, or the tactical distance
  const touches = new Map();
  let pinch = null;
  cv.addEventListener('touchstart', (e) => { for (const tt of e.changedTouches) touches.set(tt.identifier, [tt.clientX, tt.clientY]); }, { passive: true });
  cv.addEventListener('touchmove', (e) => {
    for (const tt of e.changedTouches) touches.set(tt.identifier, [tt.clientX, tt.clientY]);
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) {
        const k = d / pinch;
        if (view.mode === 'tactical') view.tac.dist = Math.max(80, Math.min(2500, view.tac.dist / k));
        else if (scopeState.on) view.zoomTarget = Math.max(3, Math.min(12, view.zoomTarget * k));
      }
      pinch = d;
    }
  }, { passive: true });
  cv.addEventListener('touchend', (e) => { for (const tt of e.changedTouches) touches.delete(tt.identifier); if (touches.size < 2) pinch = null; }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if ($('#dlg').open) return;
    keys.add(e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' ? e.code : e.key);
    if (e.key === 'Tab') { e.preventDefault(); toggleTactical(); }
    if (e.key === 't' || e.key === 'T') toggleScope();
    if (e.key === 'm' || e.key === 'M') { if (game && mode !== 'battle') enterChart(); }
    if (mode !== 'battle' || !battle) return;
    if (e.key === 'ArrowUp') { e.preventDefault(); cadence(1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); cadence(-1); }
    if (e.key === 'f' || e.key === 'F') battle.order({ k: 'fire' });
    if (e.key === 'b' || e.key === 'B') { battle.order({ k: 'board' }); battle.order({ k: 'posture', p: 'assault' }); }
    if (e.key === 'h' || e.key === 'H') battle.order({ k: 'posture', p: 'hold' });
    if (e.key === 'r' || e.key === 'R') battle.order({ k: 'posture', p: 'reserve' });
    if (e.key === 'c' || e.key === 'C') battle.order({ k: 'posture', p: 'cut' });
    if (e.key === 'v' || e.key === 'V') battle.helm({ sails: !battle.B.ships[0].sails });
    if (e.key === 'l' || e.key === 'L') battle.order({ k: 'lanterns', on: !battle.B.lanterns });
    if (e.key === 'g' || e.key === 'G') { battle.via = 'gun'; toast(t('sig.via_gun')); }
    if (e.key === 'p' || e.key === 'P') battle.paused = !battle.paused;
    if (e.key === 'x' || e.key === 'X') { const c = view.centred(0.12, 0); if (c) { battle.target = c.s.id; toast(`→ ${shipName(c.s.d.id || '')}`); } }
    const n = Number(e.key);
    if (n >= 1 && n <= 7) battle.signal(['line', 'follow', 'chase', 'attack', 'board', 'retreat', 'hold'][n - 1]);
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); keys.delete(e.key); });
}

function lookBy(dx, dy, k) {
  const z = view.zoom || 1;
  view.look.yaw -= (dx * k) / z;
  view.look.pitch = Math.max(-1.2, Math.min(1.0, view.look.pitch - (dy * k) / z));
}

function walk(dt) {
  if (view.mode !== 'deck') return;
  let f = 0; let s = 0;
  if (keys.has('KeyW')) f += 1;
  if (keys.has('KeyS')) f -= 1;
  if (keys.has('KeyA')) s -= 1;
  if (keys.has('KeyD')) s += 1;
  if (!f && !s) return;
  const y = view.look.yaw;
  const sp = 1.6 * dt;
  view.look.x += (s * Math.cos(y) - f * Math.sin(y)) * sp;
  view.look.z += (-s * Math.sin(y) - f * Math.cos(y)) * sp;
}

function toggleScope() { setScope(!scopeState.on); }
function setScope(on) {
  if (on && view.mode !== 'deck') return;
  scopeState.on = on;
  view.zoomTarget = on ? 6 : 1;
  $('#scope').hidden = !on;
  if (!on) $('#scope-id').hidden = true;
}

function scope(dt) {
  if (!scopeState.on) return;
  const c = view.centred(0.022 * (6 / Math.max(3, view.zoom)), view.follow);
  const el = $('#scope-id');
  if (!c) { scopeState.target = null; el.hidden = true; return; }
  if (scopeState.target !== c.s.id) { scopeState.target = c.s.id; scopeState.since = 0; }
  scopeState.since += dt;
  const night = view.night > 0.5;
  const lit = c.s.state.lit;
  const reach = night ? (lit ? 2200 : 450) : 3200;
  if (scopeState.since < 0.7) { el.hidden = false; el.textContent = t('ui.identifying'); return; }
  el.hidden = false;
  if (c.dist > reach * 2) { el.textContent = t('ui.too_far'); return; }
  const d = c.s.d;
  const cls = d.class === 'galley' ? (lang === 'it' ? 'una nave a remi' : 'an oared ship') : (lang === 'it' ? 'una nave tonda' : 'a roundship');
  if (c.dist > reach) { el.textContent = `${cls} · ${(c.dist / 1000).toFixed(1)} km`; return; }
  el.innerHTML = `${flagImg(c.s.power)}<b>${esc(shipName(d.id || Object.keys(G.ships).find((k) => G.ships[k] === d)))}</b> · ${esc(powerName(c.s.power))} · ${(c.dist / 1000).toFixed(1)} km`;
  if (battle && typeof c.s.id === 'number') battle.target = battle.B.ships[c.s.id].side === 1 ? c.s.id : battle.target;
}

function pickTarget(cx, cy) {
  let best = null; let bd = 40;
  for (const s of view.ships.values()) {
    const p = view.screen(s.x, s.y, 5);
    const d = Math.hypot(p.x - cx, p.y - cy);
    if (p.on && d < bd) { bd = d; best = s; }
  }
  if (best && battle && battle.B.ships[best.id]?.side === 1) { battle.target = best.id; toast(`→ ${shipName(battle.B.ships[best.id].type)}`); }
}

const labelEls = new Map();
function labels3d() {
  const want = mode === 'battle' && view.mode === 'tactical' && battle;
  const used = new Set();
  if (want) {
    for (const s of battle.B.ships) {
      const p = view.screen(s.x, s.y, G.ships[s.type].freeboard + 14);
      if (!p.on) continue;
      let el = labelEls.get(s.i);
      if (!el) { el = document.createElement('div'); el.className = 'label3d'; document.body.appendChild(el); labelEls.set(s.i, el); }
      el.className = `label3d ${s.side === 0 ? 'mine' : 'enemy'}`;
      const st = s.status === 'ok' ? '' : ` · ${s.status}`;
      el.textContent = `${s.side === 0 && s.i === 0 ? '★ ' : ''}${shipName(s.type)}${st}${s.i === battle.target ? ' ◎' : ''}`;
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      used.add(s.i);
    }
  }
  for (const [k, el] of labelEls) if (!used.has(k)) { el.remove(); labelEls.delete(k); }
}

let gyro = null;
function toggleGyro() {
  if (gyro) { window.removeEventListener('deviceorientation', gyro); gyro = null; toast('gyro off'); return; }
  const start = async () => {
    try { if (typeof DeviceOrientationEvent?.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch { /* */ }
    let base = null;
    gyro = (e) => {
      if (e.alpha == null) return;
      if (!base) base = { a: e.alpha, b: e.beta };
      view.look.yaw = ((e.alpha - base.a) * Math.PI) / 180;
      view.look.pitch = Math.max(-1, Math.min(0.8, ((e.beta - base.b) * Math.PI) / 180 * 0.6));
    };
    window.addEventListener('deviceorientation', gyro);
    toast('gyro on');
  };
  start();
}

// ------------------------------------------------------------------------------ the hook for scripted checks (Playwright)

function hook() {
  return {
    G: () => G, view: () => view, game: () => game, battle: () => battle, mode: () => mode,
    start: (opts) => startCareer({ seed: 1, year: 1565, patron: 'hospitallers', chance: false, ...opts }),
    run: (cmd) => run(cmd), scenario: (id) => startScenario(id),
    look: (yaw, pitch) => { view.look.yaw = yaw; view.look.pitch = pitch; },
    scope: (on) => setScope(on), tactical: () => toggleTactical(), chart: () => enterChart(), port: () => enterPort(), sea: () => enterSea(),
    order: (o) => battle?.order(o), signal: (s) => battle?.signal(s), speed: (k) => { if (battle) battle.speed = k; },
    fight: (auto) => startCampaignBattle(auto), close: () => closeDialog(), act: (a, d = {}) => onAct(a, d),
    finish: () => finishBattle(), show: () => afterCommand(), fp: (st) => C.fingerprint(st || game.st), newBattle: (spec) => newBattle(G, spec), TPS,
  };
}

boot().catch((e) => {
  console.error(e);
  $('#loading').querySelector('.s').textContent = String(e.message || e);
  window.WavedashHook?.ready();
});
