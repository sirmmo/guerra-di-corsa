// Writes docs/HISTORY.md's table from world/corsa/timeline.toml: every event, its date, what it
// does in the game and its sources (the text above the table is written by hand, in HISTORY.md
// between the markers). Run after changing the timeline:   node tools/docs.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { load, ROOT } from '../tests/load.mjs';
import { join } from 'node:path';
import { parseToml } from '../vendor/shared/toml.js';

const G = await load();
const tl = parseToml(await readFile(join(ROOT, 'world/corsa/timeline.toml'), 'utf8')).value.event;
const words = (lines) => lines.map((l) => (l === 'history' ? 'history only' : l)).join('; ');
const rows = tl.map((e) => {
  const date = e.end ? `${e.date}–${e.end}` : String(e.date);
  let does = words(e.do || []);
  if (e.option) does += `${does ? '; ' : ''}a choice: ${e.option.map((o) => `*${o.label_en}* (${o.do.length ? o.do.join(', ') : 'nothing'})`).join(' or ')}`;
  const src = e.sources.map((s) => (s.url ? `[${s.title}](${s.url})` : s.title)).join('; ');
  return `| ${date} | ${e.title_en} | ${does} | ${src} | ${e.date_note.replace(/\|/g, '/')} |`;
});
const table = ['| Date | Event | In the game | Sources | Date checked |', '|---|---|---|---|---|', ...rows].join('\n');
const path = join(ROOT, 'docs/HISTORY.md');
const md = await readFile(path, 'utf8');
const out = md.replace(/<!-- table -->[\s\S]*<!-- \/table -->/, `<!-- table -->\n${table}\n<!-- /table -->`);
await writeFile(path, out);
console.log(`${rows.length} events written to docs/HISTORY.md (${G.timeline.length} loaded)`);
