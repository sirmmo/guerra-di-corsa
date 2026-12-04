// The goods' little pictures for the market's board: drawn in code as inline SVG (sacks, bales,
// casks, crates, ingots, jars, logs), each in its good's colour. Drawing only.

const SHAPE = {
  pepper: 'sack', ginger: 'sack', cinnamon: 'sack', cloves: 'sack', nutmeg: 'sack', wheat: 'sack', saltpetre: 'sack',
  sugar: 'loaf', cotton: 'bale', wool: 'bale', silk: 'bale', cloth: 'bolt', hides: 'bolt',
  malmsey: 'cask', wax: 'cake', glass: 'crate', mastic: 'jar', alum: 'jar', dyes: 'jar', arms: 'crate',
  silver: 'ingot', copper: 'ingot', iron: 'ingot', timber: 'logs',
};
const COLOUR = {
  pepper: '#4a3a2a', ginger: '#c8a060', cinnamon: '#9a5a2a', cloves: '#5a3020', nutmeg: '#8a6040', wheat: '#d8b860', saltpetre: '#e8e4d8',
  sugar: '#f4f0e4', cotton: '#f0ece0', wool: '#e0d4b8', silk: '#d8c070', cloth: '#7a2a2a', hides: '#8a5a34',
  malmsey: '#7a4a2a', wax: '#e8c860', glass: '#7ab0c0', mastic: '#e0d8a0', alum: '#e8e8f0', dyes: '#3a4a9a', arms: '#6a5a4a',
  silver: '#c8ccd0', copper: '#c07040', iron: '#5a5a60', timber: '#8a6a40',
};
const INK = '#3a2a1a';

const PATHS = {
  sack: (c) => `<path d="M6 7 Q4 3 8 4 L12 4 Q16 3 14 7 Q18 12 16 17 Q10 19 4 17 Q2 12 6 7Z" fill="${c}" stroke="${INK}"/><path d="M7 6 L13 6" stroke="${INK}"/>`,
  loaf: (c) => `<path d="M10 2 L16 17 Q10 19 4 17Z" fill="${c}" stroke="${INK}"/><path d="M7 11 L13 11" stroke="#3a6a9a" stroke-width="2"/>`,
  bale: (c) => `<rect x="3" y="5" width="14" height="11" rx="2" fill="${c}" stroke="${INK}"/><path d="M7 5 L7 16 M13 5 L13 16 M3 10 L17 10" stroke="${INK}" stroke-width=".8"/>`,
  bolt: (c) => `<rect x="2" y="7" width="16" height="7" rx="3.5" fill="${c}" stroke="${INK}"/><ellipse cx="16" cy="10.5" rx="2" ry="3.5" fill="${c}" stroke="${INK}"/>`,
  cask: (c) => `<path d="M5 3 Q3 10 5 17 L15 17 Q17 10 15 3Z" fill="${c}" stroke="${INK}"/><path d="M4.2 7 L15.8 7 M4.2 13 L15.8 13" stroke="${INK}"/>`,
  cake: (c) => `<ellipse cx="10" cy="13" rx="7" ry="3.5" fill="${c}" stroke="${INK}"/><path d="M3 13 L3 8 M17 13 L17 8" stroke="${INK}"/><ellipse cx="10" cy="8" rx="7" ry="3.5" fill="${c}" stroke="${INK}"/>`,
  crate: (c) => `<rect x="3" y="4" width="14" height="13" fill="#b08a5a" stroke="${INK}"/><path d="M3 4 L17 17 M17 4 L3 17" stroke="${INK}" stroke-width=".8"/><rect x="7" y="8" width="6" height="5" fill="${c}" stroke="${INK}" stroke-width=".6"/>`,
  jar: (c) => `<path d="M7 3 L13 3 L13 5 Q17 7 16 13 Q15 18 10 18 Q5 18 4 13 Q3 7 7 5Z" fill="${c}" stroke="${INK}"/>`,
  ingot: (c) => `<path d="M2 14 L5 8 L18 8 L15 14Z" fill="${c}" stroke="${INK}"/><path d="M5 8 L7 5 L19 5 L18 8" fill="${c}" stroke="${INK}"/>`,
  logs: (c) => `<rect x="2" y="10" width="16" height="5" rx="2.5" fill="${c}" stroke="${INK}"/><rect x="3" y="5" width="15" height="5" rx="2.5" fill="${c}" stroke="${INK}"/><circle cx="17" cy="12.5" r="1.6" fill="#d8b880" stroke="${INK}" stroke-width=".6"/>`,
};

/** A good's picture, as an inline SVG string. */
export function goodIcon(g) {
  const shape = PATHS[SHAPE[g] || 'crate'];
  return `<svg class="gicon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" stroke-width="1.1">${shape(COLOUR[g] || '#a08060')}</svg>`;
}

/** What a port's quay shows, by the goods it trades: casks, crates and bales in proportion. */
export function quayCargo(goods) {
  const w = { cask: 0.5, crate: 0.5, bale: 0.5 };
  for (const g of goods || []) {
    const s = SHAPE[g] || 'crate';
    if (s === 'cask' || s === 'cake' || s === 'jar') w.cask += 1;
    else if (s === 'bale' || s === 'bolt' || s === 'sack' || s === 'loaf') w.bale += 1;
    else w.crate += 1;
  }
  const t = w.cask + w.crate + w.bale;
  return { cask: w.cask / t, crate: w.crate / t, bale: w.bale / t };
}
