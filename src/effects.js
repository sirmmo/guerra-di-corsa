// The small language of effects and conditions, shared by the timeline (`do = [...]` in
// world/corsa/timeline.toml, in the manner of Le Mude's) and the story events (events.cor). Parsed
// once when the game loads; src/campaign.js applies them. Every error names its file and line.
//
// Effects (one a line):
//   owner PORT POWER              a port changes hands
//   war A B / peace A B           a war between two powers begins or ends (beyond the dated wars)
//   plague PORT for N             plague in a port for N months (crews die, harbours close to it)
//   close PORT [for N] / open PORT
//   free PORT                     a free port: prizes of any flag sold there, small duty
//   price PORT|all GOOD|GROUP|all mul X [for N]
//   traffic POWER|all mul X [for N]    that power's merchant shipping
//   corsairs POWER|all mul X [for N]   that power's corsairs at sea
//   risk SEA|all mul X [for N]         storms and trouble in a sea
//   map MAP PORT add X            a GlassBox map at a port (Alarm, Plague, Traffic, Corsairs)
//   rep POWER|patron|all add X    your reputation with a power
//   revoke POWER                  that power's licences end (you must find another patron)
//   ducats add X | renown add X | morale add X | hull add X
//   crew sailors|soldiers|rowers|all mul X
//   release                       your prisoners are set free (each power's reputation rises)
//   exchange                      your prisoners are exchanged for captives held by their side
//   layup                         the fleet is laid up for the winter, if in harbour (rules 2; nothing under rules 1)
//   days N                        time passes (a captivity, a quarantine)
//   var NAME set|add X
//   history                       nothing: history only (the timeline's acknowledgements)
//
// Conditions (an `if` line): a quantity compared with a value, or a keyword condition:
//   year atLeast 1566 · ducats less 200 · morale atMost 25 · rep.venezia greater 10 · rep.patron less 0
//   renown · rank · prisoners · ships · crew · hull (the weakest ship's hull, %) · var.NAME · map.Alarm
//   patron POWER|none · at PORT · owner POWER (of the port you are in) · atsea · inport
//   armed (the fleet is in commission, not laid up)
//   season winter|summer · faith christian|muslim (your patron's) · chance P · not <condition>

export class EffectError extends Error {
  constructor(file, where, message) {
    super(`${file}: ${where}: ${message}`);
  }
}

export const CMPS = ['atLeast', 'atMost', 'greater', 'less', 'is', 'isNot'];
const QUANT = new Set(['year', 'month', 'ducats', 'morale', 'renown', 'rank', 'prisoners', 'ships', 'crew', 'hull', 'days', 'wages-owed']);

const num = (w, err) => {
  const v = Number(w);
  if (w === undefined || !Number.isFinite(v)) throw err(`expected a number, found ${JSON.stringify(w)}`);
  return v;
};

function forN(w, i, err) {
  if (w[i] === undefined) return null;
  if (w[i] !== 'for') throw err(`expected "for N", found ${JSON.stringify(w.slice(i).join(' '))}`);
  return num(w[i + 1], err);
}

/** One effect line -> a plain object. `names` (ports, powers, seas, goods, groups, maps) checks ids. */
export function parseEffect(line, err, names) {
  const w = line.trim().split(/\s+/);
  const port = (x) => { if (names && !names.ports.has(x)) throw err(`unknown port ${JSON.stringify(x)}`); return x; };
  const power = (x, extra = []) => { if (names && !extra.includes(x) && !names.powers.has(x)) throw err(`unknown power ${JSON.stringify(x)}`); return x; };
  switch (w[0]) {
    case 'owner': return { t: 'owner', port: port(w[1]), power: power(w[2]) };
    case 'war': case 'peace': return { t: w[0], a: power(w[1]), b: power(w[2]) };
    case 'plague': return { t: 'plague', port: port(w[1]), months: forN(w, 2, err) ?? 6 };
    case 'close': return { t: 'close', port: port(w[1]), months: forN(w, 2, err) };
    case 'open': return { t: 'open', port: port(w[1]) };
    case 'free': return { t: 'free', port: port(w[1]) };
    case 'price': {
      if (w[1] !== 'all') port(w[1]);
      if (names && w[2] !== 'all' && !names.goods.has(w[2]) && !names.groups.has(w[2])) throw err(`unknown good ${JSON.stringify(w[2])}`);
      if (w[3] !== 'mul') throw err('price needs "mul X"');
      return { t: 'price', port: w[1], good: w[2], x: num(w[4], err), months: forN(w, 5, err) };
    }
    case 'traffic': case 'corsairs': {
      if (w[1] !== 'all') power(w[1]);
      if (w[2] !== 'mul') throw err(`${w[0]} needs "mul X"`);
      return { t: w[0], power: w[1], x: num(w[3], err), months: forN(w, 4, err) };
    }
    case 'risk': {
      if (names && w[1] !== 'all' && !names.seas.has(w[1])) throw err(`unknown sea ${JSON.stringify(w[1])}`);
      if (w[2] !== 'mul') throw err('risk needs "mul X"');
      return { t: 'risk', sea: w[1], x: num(w[3], err), months: forN(w, 4, err) };
    }
    case 'map': {
      if (names && !names.maps.has(w[1])) throw err(`unknown map ${JSON.stringify(w[1])}`);
      port(w[2]);
      if (w[3] !== 'add') throw err('map needs "add X"');
      return { t: 'map', map: w[1], port: w[2], x: num(w[4], err) };
    }
    case 'rep': {
      power(w[1], ['patron', 'all', 'here']);
      if (w[2] !== 'add') throw err('rep needs "add X"');
      return { t: 'rep', power: w[1], x: num(w[3], err) };
    }
    case 'revoke': return { t: 'revoke', power: power(w[1]) };
    case 'ducats': case 'renown': case 'morale': case 'hull': {
      if (w[1] !== 'add' && w[1] !== 'mul') throw err(`${w[0]} needs "add X" or "mul X"`);
      return { t: w[0], op: w[1], x: num(w[2], err) };
    }
    case 'crew': {
      if (!['sailors', 'soldiers', 'rowers', 'all'].includes(w[1])) throw err('crew: sailors, soldiers, rowers or all');
      if (w[2] !== 'mul') throw err('crew needs "mul X"');
      return { t: 'crew', who: w[1], x: num(w[3], err) };
    }
    case 'release': case 'exchange': case 'history': case 'layup': return { t: w[0] };
    case 'days': return { t: 'days', n: num(w[1], err) };
    case 'var': {
      if (!w[1] || !['set', 'add'].includes(w[2])) throw err('var NAME set|add X');
      return { t: 'var', name: w[1], op: w[2], x: num(w[3], err) };
    }
    default: throw err(`unknown effect ${JSON.stringify(line)}`);
  }
}

export function parseEffects(lines, file, where, names) {
  return lines.map((l) => parseEffect(l, (m) => new EffectError(file, where, `${m} (in "${l}")`), names));
}

/** A condition's words -> a plain object. */
export function parseCond(w, err, names) {
  if (w[0] === 'not') return { t: 'not', c: parseCond(w.slice(1), err, names) };
  switch (w[0]) {
    case 'patron':
      if (names && w[1] !== 'none' && !names.powers.has(w[1])) throw err(`unknown power ${JSON.stringify(w[1])}`);
      return { t: 'patron', power: w[1] };
    case 'at':
      if (names && !names.ports.has(w[1])) throw err(`unknown port ${JSON.stringify(w[1])}`);
      return { t: 'at', port: w[1] };
    case 'owner':
      if (names && !names.powers.has(w[1])) throw err(`unknown power ${JSON.stringify(w[1])}`);
      return { t: 'owner', power: w[1] };
    case 'atsea': case 'inport': case 'armed': return { t: w[0] };
    case 'season': return { t: 'season', s: w[1] };
    case 'faith': return { t: 'faith', f: w[1] };
    case 'chance': return { t: 'chance', p: num(w[1], err) };
    default: {
      const q = w[0];
      const ok = QUANT.has(q) || /^rep\.[a-z-]+$/.test(q) || /^var\.[\w-]+$/.test(q) || /^map\.\w+$/.test(q);
      if (!ok) throw err(`unknown quantity ${JSON.stringify(q)}`);
      if (!CMPS.includes(w[1])) throw err(`expected a comparison (${CMPS.join(', ')}), found ${JSON.stringify(w[1])}`);
      return { t: 'cmp', q, cmp: w[1], v: num(w[2], err) };
    }
  }
}

export const compare = (cmp, a, b) => (cmp === 'atLeast' ? a >= b : cmp === 'atMost' ? a <= b : cmp === 'greater' ? a > b
  : cmp === 'less' ? a < b : cmp === 'is' ? Math.abs(a - b) < 1e-9 : Math.abs(a - b) >= 1e-9);
