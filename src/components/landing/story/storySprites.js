/**
 * Pixel maps for the landing story sprites (16 × 25 grid, drawn with crisp SVG rects).
 * '.' = transparent; every other char is looked up in the sprite's palette.
 * Face rows 5–10 come from FACES so moods swap without redrawing the body.
 */
const FACES = {
  worried: ['ssbssbss', 'sbssssbs', 'sesssses', 'sesssses', 'sssmmsss', 'ssmssmss'],
  happy: ['ssssssss', 'sbbssbbs', 'sesssses', 'sesssses', 'rmssssmr', 'ssmmmmss'],
};

function mayaRows(mood) {
  const f = FACES[mood] || FACES.worried;
  return [
    '......hhhh......',
    '.....hhhhhh.....',
    '...hhhhhhhhhh...',
    '..hhhhhhhhhhhh..',
    '..hhhsssssshhh..',
    ...f.map((row) => `..hh${row}hh..`),
    '....SssssssS....',
    '......ssss......',
    '...cccaaaaccc...',
    '..ccaaaaaaaacc..',
    '..ccaaaaaaaacc..',
    '..ccaAAAAAAacc..',
    '..ccaaaaaaaacc..',
    '...caaaaaaaac...',
    '....aaaaaaaa....',
    '....pppppppp....',
    '....ppp..ppp....',
    '....ppp..ppp....',
    '....ppp..ppp....',
    '...kkkk..kkkk...',
  ];
}

function alexRows(mood) {
  const f = [...(FACES[mood] || FACES.worried)];
  if (mood !== 'happy') f[0] = 'ssbssbsd'; // sweat drop while stressed
  return [
    '...kkkkkkkkkk...',
    '..khhhhhhhhhhk..',
    '..khhhhhhhhhhk..',
    '..khhshhshhshk..',
    '.kkhsssssssshkk.',
    ...f.slice(0, 3).map((row) => `.kqh${row}hqk.`),
    ...f.slice(3).map((row) => `...h${row}h...`),
    '....SssssssS....',
    '....VVssssVV....',
    '..vvvvvvvvvvvv..',
    '..vvvwvvvvwvvv..',
    '..vvvwvvvvwvvv..',
    '..vvvvvvvvvvvv..',
    '..vvVVVVVVVVvv..',
    '..vvVVVVVVVVvv..',
    '...vvvvvvvvvv...',
    '....pppppppp....',
    '....ppp..ppp....',
    '....ppp..ppp....',
    '....ppp..ppp....',
    '...wwww..wwww...',
  ];
}

const COMMON = { e: '#1f1a17', b: '#1f1a17', m: '#7f1d1d', r: '#f9a8d4', d: '#7dd3fc' };

export const SPRITES = {
  maya: {
    rows: mayaRows,
    palette: { ...COMMON, h: '#3b2416', s: '#b9774a', S: '#9a5f37', c: '#fef3c7', a: '#15803d', A: '#166534', p: '#334155', k: '#1f2937' },
    sleeve: '#fef3c7',
    skin: '#b9774a',
  },
  alex: {
    rows: alexRows,
    palette: { ...COMMON, h: '#1f2937', k: '#0b1220', q: '#22d3ee', s: '#f1c27d', S: '#d9a45f', v: '#4f46e5', V: '#3730a3', w: '#e0e7ff', p: '#1e3a8a' },
    sleeve: '#4f46e5',
    skin: '#f1c27d',
  },
};

/** Merges each row into horizontal runs → [x, y, width, colorChar]. */
export function toRuns(rows) {
  const runs = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w += 1;
      if (ch !== '.') runs.push([x, y, w, ch]);
      x += w;
    }
  });
  return runs;
}
