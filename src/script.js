// Guerra di Corsa's story events (`.cor`), in the family of Lilienstern's .lil, OpenRogue's .rog
// and OpenCurator's .cur: blocks from `event <name>` to `end`, one statement a line. GlassBox's
// own blocks (unitRule, mapRule) may sit in the same files; vendor/shared/glassbox.js compiles
// those and hands these back.
//
//   event deserters                 # its name: unique in the game
//       on port                     # when it is looked at: day, sea, port, month, prize, battle, start
//       once                        # at most once a game
//       cooldown 60                 # days before it may fire again
//       if morale less 25           # conditions (src/effects.js), all of which must hold
//       chance 0.5                  # a draw, only when the conditions before it hold
//       do crew all mul 0.9         # effects, applied when it fires
//       option pay                  # options make it a decision for the player (and the bots):
//           do ducats add -60       #   the effects under an option apply if it is chosen
//           ai 1.0                  #   how much a bot likes it
//       option refuse
//           ai 0.5
//   end
//
// Texts: ev.<name>.title, ev.<name>.text and ev.<name>.<option> in game/i18n/<lang>.toml.
import { parseCond, parseEffect } from './effects.js';

export const HOOKS = ['day', 'sea', 'port', 'month', 'prize', 'battle', 'start'];

export class ScriptError extends Error {
  constructor(file, line, message) { super(`${file}:${line}: ${message}`); }
}

export function compileScript(file, blocks, names) {
  const out = [];
  const seen = new Set();
  for (const b of blocks) {
    if (b.kind !== 'event') continue;
    if (seen.has(b.name)) throw new ScriptError(file, b.no, `event ${b.name} is defined twice`);
    seen.add(b.name);
    const ev = { name: b.name, file, line: b.no, on: 'day', once: false, cooldown: 0, conds: [], effects: [], options: [] };
    let opt = null;
    for (const l of b.lines) {
      const w = l.words;
      const err = (m) => new ScriptError(file, l.no, `event ${b.name}: ${m}`);
      switch (w[0]) {
        case 'on':
          if (!HOOKS.includes(w[1])) throw err(`unknown hook ${JSON.stringify(w[1])} (hooks: ${HOOKS.join(', ')})`);
          ev.on = w[1];
          break;
        case 'once': ev.once = true; break;
        case 'cooldown': ev.cooldown = Number(w[1]) || 0; break;
        case 'if':
          if (opt) throw err('conditions go before the options');
          ev.conds.push(parseCond(w.slice(1), err, names));
          break;
        case 'chance':
          if (opt) throw err('conditions go before the options');
          ev.conds.push(parseCond(w, err, names));
          break;
        case 'do': (opt ? opt.effects : ev.effects).push(parseEffect(w.slice(1).join(' '), err, names)); break;
        case 'option':
          if (!w[1]) throw err('option needs a name');
          opt = { id: w[1], effects: [], ai: 1 };
          ev.options.push(opt);
          break;
        case 'ai':
          if (!opt) throw err('ai goes under an option');
          opt.ai = Number(w[1]);
          break;
        default: throw err(`unknown statement ${JSON.stringify(w.join(' '))}`);
      }
    }
    out.push(ev);
  }
  return out;
}
