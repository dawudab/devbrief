/**
 * Anime pixel-art character definitions for the landing story.
 * Maya (café owner, warm golden window light from the top-left) and Alex (backend developer, cool cyan monitor light
 * from the right). Each has a full-body sprite (40×88) and a dedicated higher-resolution bust portrait (64×84) used in
 * close-ups. `mood` is 'thought' (before the DevBrief action) or 'speech' (after): it changes brows, eyes, mouth, blush,
 * sweat and the arm pose. Everything is cel-shaded by pixelEngine.
 */
import { createArt, renderArt } from '@/components/landing/pixel/pixelEngine';

const T = (line, shadow, base, hl, rim) => ({ line, shadow, base, hl, rim });
const fixed = (color, extra = {}) => ({ color, z: 20, ...extra });

const FACE = [
  [12, 9.5],
  [28, 9.5],
  [30, 12],
  [30, 20.5],
  [28.5, 23.5],
  [25, 26.3],
  [21.5, 28],
  [18.5, 28],
  [15, 26.3],
  [11.5, 23.5],
  [10, 20.5],
  [10, 12],
];
// Bang lengths below y=12 for base columns 10..29 (short over the eyes, long between and at the sides).
const MAYA_BANGS = [7, 6, 4, 2, 1, 2, 1, 2, 4, 5, 5, 3, 1, 2, 1, 2, 1, 4, 6, 7];
const ALEX_BANGS = [6, 5, 3, 1, 2, 1, 2, 3, 6, 8, 7, 4, 2, 1, 2, 1, 2, 4, 7, 6];

const EYE_SMALL = {
  thought: ['.LLLLL', 'LLLLLL', 'wccIIw', 'wIppIw', 'wippiw', '.llll.'],
  speech: ['.LLLLL', 'LLLLLL', 'wccIIw', 'wIppIw', 'wippiw', '.kkkk.'],
  tired: ['......', '.LLLLL', 'LLLLLL', 'wIppIw', 'wippiw', '.llll.'],
};
const EYE_LARGE = {
  thought: ['..LLLLLL.', '.LLLLLLLL', 'LwccIIIIw', 'wwcIppIIw', 'wwIippiIw', 'wwiippiiw', '.wliiilw.', '..llllll.', '..kkkkk..'],
  speech: ['..LLLLLL.', '.LLLLLLLL', 'LwccIIIIw', 'wwcIppIIw', 'wwIippiIw', 'wwiippiiw', '.wliiilw.', '..kkkkkk.', '.........'],
  tired: ['.........', '.........', '..LLLLLLL', '.LLLLLLLL', 'LwIIppIIw', 'wwiippiiw', '.wliiilw.', '..llllll.', '..kkkkk..'],
};
const EYE_LEGEND = { L: 'eL', w: 'eW', I: 'eI', i: 'ei', l: 'el', p: 'ep', c: 'ec', k: 'ek' };

const COMMON_DETAILS = {
  eW: fixed('#fffaf3'),
  ep: fixed('#160c12'),
  ec: fixed('#ffffff'),
  eB: fixed('#3a1d14'),
  eM: fixed('#6a2230'),
  eMi: fixed('#9b2f3c'),
  eT: fixed('#f28b95'),
  eTeeth: fixed('#ffffff'),
  eR: fixed('#f59a8e'),
  eD: fixed('#8fd8ff'),
  eDh: fixed('#ffffff'),
  eU: fixed('#c49a9a'),
  eStr: fixed('#e9eefc'),
  eTip: fixed('#22d3ee'),
  eCyan: fixed('#22d3ee'),
  eSole: fixed('#3a4a6a', { layer: 'legs' }),
  eQ: fixed('#221f36', { layer: 'hands', outline: true }),
  eQs: fixed('#7fdcff', { layer: 'hands' }),
  eQg: fixed('#86efac', { layer: 'hands' }),
  eQl: fixed('#e0f7ff', { layer: 'hands' }),
  spark: fixed('#fff3b0', { layer: 'fx' }),
  sparkC: fixed('#ffffff', { layer: 'fx' }),
};

const MAYA_PARTS = {
  ...COMMON_DETAILS,
  hairBack: { z: 1, tones: T('#2a0f14', '#4a1d20', '#6e3024', '#93482c', '#f2b862') },
  pants: { z: 2, layer: 'legs', tones: T('#1e1a2c', '#2a2540', '#3a3454', '#4c4569', '#9a8bb5') },
  shoes: { z: 2.5, layer: 'legs', tones: T('#1a0f0a', '#2b1a10', '#45291a', '#5e3a25', '#c98a4a') },
  neck: { z: 2, tones: T('#8a4a34', '#c08066', '#dba98a', '#ecc2a3', '#ffe0b0') },
  blouse: { z: 3, tones: T('#9c8a66', '#d3c09a', '#efe4c8', '#fbf5e6', '#fff1c2') },
  apron: { z: 4, tones: T('#123522', '#1f4a30', '#2e6a45', '#3f8a5a', '#b5d98a') },
  apronDark: { z: 4.5, tones: T('#0e2c1b', '#183d27', '#245a39', '#327a4d', '#9cc979') },
  skin: { z: 5, group: 'skin', tones: T('#8a4a34', '#d39577', '#f0c2a0', '#fad8bd', '#ffe6bd') },
  hair: { z: 6, tones: T('#2a0f14', '#4a1d20', '#6e3024', '#93482c', '#f2b862') },
  bangs: { z: 7, layer: 'bangs', tones: T('#2a0f14', '#4a1d20', '#6e3024', '#93482c', '#f2b862') },
  sheen: fixed('#c07a3e', { layer: 'bangs', z: 7.5 }),
  sleeve: { z: 8, layer: 'hands', tones: T('#9c8a66', '#d3c09a', '#efe4c8', '#fbf5e6', '#fff1c2') },
  cuff: { z: 8.5, layer: 'hands', tones: T('#8f7d5b', '#c4b08a', '#e0d3b2', '#efe4c8', '#fff1c2') },
  arm: { z: 9, layer: 'hands', group: 'arm', tones: T('#8a4a34', '#d39577', '#f0c2a0', '#fad8bd', '#ffe6bd') },
  eL: fixed('#2a1420'),
  eI: fixed('#4a1e10'),
  ei: fixed('#a2561f'),
  el: fixed('#e9a24c'),
  ek: fixed('#c97f72'),
  eO: fixed('#c98a6c'),
  eN: fixed('#e0b04a'),
  eNd: fixed('#9a7424'),
  eX: fixed('#6fb98a'),
};

const ALEX_PARTS = {
  ...COMMON_DETAILS,
  hairBack: { z: 1, tones: T('#100e26', '#1c1a40', '#2b2a5c', '#3d3c80', '#5fd4ff') },
  hoodBack: { z: 1.5, tones: T('#13141c', '#23262f', '#343947', '#464d5f', '#7fd8ff') },
  pants: { z: 2, layer: 'legs', tones: T('#0f1120', '#1b1f33', '#262b45', '#323959', '#7aa8d8') },
  shoes: { z: 2.5, layer: 'legs', tones: T('#2a2a35', '#b8bfcc', '#e6e9f0', '#ffffff', '#bff4ff') },
  neck: { z: 2, tones: T('#8a5c44', '#c4936f', '#dcb08e', '#ecc6a6', '#a8ecff') },
  hood: { z: 3, tones: T('#13141c', '#23262f', '#343947', '#464d5f', '#7fd8ff') },
  cobalt: { z: 3.5, tones: T('#151b2a', '#222b3e', '#2f3b55', '#40506e', '#9be2ff') },
  hoodDark: { z: 4, tones: T('#101119', '#1c1f27', '#2b2f3b', '#3a4050', '#6fc8f0') },
  phones: { z: 4.5, tones: T('#08080f', '#15141f', '#23222f', '#34334a', '#5fd4ff') },
  skin: { z: 5, group: 'skin', tones: T('#9a6a50', '#d6a585', '#f0c9a4', '#f8dcc0', '#b4f1ff') },
  hair: { z: 6, tones: T('#100e26', '#1c1a40', '#2b2a5c', '#3d3c80', '#5fd4ff') },
  bangs: { z: 7, layer: 'bangs', tones: T('#100e26', '#1c1a40', '#2b2a5c', '#3d3c80', '#5fd4ff') },
  sheen: fixed('#5a64c8', { layer: 'bangs', z: 7.5 }),
  sleeve: { z: 8, layer: 'hands', tones: T('#13141c', '#262a35', '#383e4d', '#4a5265', '#7fd8ff') },
  cuff: { z: 8.5, layer: 'hands', tones: T('#13141c', '#23262f', '#343947', '#464d5f', '#7fd8ff') },
  arm: { z: 9, layer: 'hands', group: 'arm', tones: T('#9a6a50', '#d6a585', '#f0c9a4', '#f8dcc0', '#b4f1ff') },
  eL: fixed('#1a1630'),
  eI: fixed('#232a5c'),
  ei: fixed('#4458b0'),
  el: fixed('#86a6ec'),
  ek: fixed('#c08a88'),
  eO: fixed('#c48f70'),
  gF: fixed('#161326'),
  ear: { z: 6.5, tones: T('#9a6a50', '#d6a585', '#f0c9a4', '#f8dcc0', '#b4f1ff') },
  lens: fixed('#bfe9ff'),
};

function spark(a, x, y, big = false) {
  a.px(x, y, 'sparkC');
  a.px(x - 1, y, 'spark');
  a.px(x + 1, y, 'spark');
  a.px(x, y - 1, 'spark');
  a.px(x, y + 1, 'spark');
  if (big) {
    a.px(x - 2, y, 'spark');
    a.px(x + 2, y, 'spark');
    a.px(x, y - 2, 'spark');
    a.px(x, y + 2, 'spark');
  }
}

/* ------------------------------------------------------------------ heads ------------------------------------------------------------------ */
function headBack(a, who, ox, oy, k) {
  const X = (v) => ox + v * k;
  const Y = (v) => oy + v * k;
  const R = (v) => v * k;
  if (who === 'maya') {
    // shoulder-length, softly layered hair with flicked ends
    a.ellipse(X(20), Y(14), R(13.4), R(12.6), 'hairBack');
    a.poly(
      [
        [6.6, 14],
        [33.4, 14],
        [34.6, 26],
        [35.6, 33.5],
        [32.5, 32],
        [30.5, 35],
        [27.5, 31.5],
        [12.5, 31.5],
        [9.5, 35],
        [7.5, 32],
        [4.4, 33.5],
        [5.4, 26],
      ].map(([x, y]) => [X(x), Y(y)]),
      'hairBack',
    );
  } else {
    a.ellipse(X(20), Y(14.5), R(12.6), R(12), 'hairBack', (x, y) => y < Y(24));
  }
}

function headFront(a, who, ox, oy, k, mood) {
  const X = (v) => ox + v * k;
  const Y = (v) => oy + v * k;
  const R = (v) => v * k;
  const t = Math.max(1, Math.round(k));
  const happy = mood === 'speech';

  a.ellipse(X(9.8), Y(18.5), R(1.7), R(2.5), 'skin');
  a.ellipse(X(30.2), Y(18.5), R(1.7), R(2.5), 'skin');
  a.poly(
    FACE.map(([x, y]) => [X(x), Y(y)]),
    'skin',
  );

  // hair cap + (Alex) tousled spikes
  a.ellipse(X(20), Y(14), R(12.4), R(10.8), 'hair', (x, y) => y < Y(10.5));
  if (who === 'alex') {
    [
      [
        [11, 9],
        [11.2, 2],
        [16, 6.5],
      ],
      [
        [14.5, 6],
        [18.5, 0.2],
        [21.5, 5.5],
      ],
      [
        [20.5, 5.5],
        [25.5, 0.8],
        [27, 7],
      ],
      [
        [26, 7.5],
        [31.8, 4],
        [30.6, 11],
      ],
    ].forEach((tri) => a.poly(tri.map(([x, y]) => [X(x), Y(y)]), 'hair'));
  }

  // bangs (own layer so they can sway)
  const spikes = who === 'maya' ? MAYA_BANGS : ALEX_BANGS;
  for (let sx = Math.floor(X(10)); sx < Math.floor(X(30)); sx += 1) {
    const bx = Math.min(29, Math.max(10, Math.floor((sx + 0.5 - ox) / k)));
    a.rect(sx, Y(7.5), 1, Y(12 + spikes[bx - 10]) - Y(7.5), 'bangs');
  }
  const locks =
    who === 'maya'
      ? [
          [
            [8.5, 11],
            [12.5, 11],
            [12.8, 18],
            [12, 23],
            [10, 27.5],
            [8.6, 23],
          ],
          [
            [27.5, 11],
            [31.5, 11],
            [31.4, 23],
            [30, 27.5],
            [28, 23],
            [27.2, 18],
          ],
        ]
      : [
          [
            [9, 11],
            [12.5, 11],
            [12.3, 17],
            [11, 21],
            [9.3, 19],
          ],
          [
            [27.5, 11],
            [31, 11],
            [30.7, 19],
            [29, 21],
            [27.7, 17],
          ],
        ];
  locks.forEach((pts) => a.poly(pts.map(([x, y]) => [X(x), Y(y)]), 'bangs'));
  a.line(X(13), Y(9.2), X(15.8), Y(8.6), 'sheen', 1);
  a.line(X(23.5), Y(8.6), X(26.5), Y(9.2), 'sheen', 1);
  if (k > 1.3) a.line(X(17), Y(8.2), X(18.5), Y(8.2), 'sheen', 1);

  // eyes
  const large = k > 1.3;
  const set = large ? EYE_LARGE : EYE_SMALL;
  const eyeMap = who === 'alex' && !happy ? set.tired : happy ? set.speech : set.thought;
  const ew = eyeMap[0].length;
  const eh = eyeMap.length;
  const boxes = [
    [Math.floor(X(12)), Math.floor(Y(14))],
    [Math.floor(X(22)), Math.floor(Y(14))],
  ];
  const skinBase = a.parts.skin.tones.base;
  boxes.forEach(([ex, ey]) => {
    a.stamp(ex, ey, eyeMap, EYE_LEGEND);
    a.meta.blink.push([ex, ey, ew, eh - 1, skinBase], [ex, ey + eh - 3, ew, 1, a.parts.eL.color]);
  });

  // brows
  const brow = (pts) => {
    for (let i = 0; i + 1 < pts.length; i += 1) a.line(X(pts[i][0]), Y(pts[i][1]), X(pts[i + 1][0]), Y(pts[i + 1][1]), 'eB', t);
  };
  if (who === 'maya') {
    if (happy) {
      brow([
        [12, 12.6],
        [14.4, 11.8],
        [16.8, 12.6],
      ]);
      brow([
        [22.2, 12.6],
        [24.6, 11.8],
        [27, 12.6],
      ]);
    } else {
      brow([
        [12, 13.2],
        [16.8, 11.8],
      ]);
      brow([
        [22.2, 11.8],
        [27, 13.2],
      ]);
    }
  } else if (happy) {
    brow([
      [12, 12.4],
      [16.8, 11.8],
    ]);
    brow([
      [22.2, 12.2],
      [27, 11.4],
    ]);
  } else {
    brow([
      [12, 13.2],
      [16.8, 12.9],
    ]);
    brow([
      [22.2, 12.9],
      [27, 13.2],
    ]);
  }

  // nose + mouth + cheeks
  a.rect(X(19.6), Y(20.2), Math.max(1, R(0.9)), Math.max(1, R(0.9)), 'eO');
  if (who === 'maya') {
    if (happy) {
      a.poly(
        [
          [X(17.3), Y(22.2)],
          [X(22.7), Y(22.2)],
          [X(21.6), Y(24.7)],
          [X(18.4), Y(24.7)],
        ],
        'eMi',
      );
      a.rect(X(19), Y(23.6), Math.max(2, R(2)), Math.max(1, R(1)), 'eT');
      a.line(X(17.3), Y(22.2), X(22.7), Y(22.2), 'eM', 1);
    } else {
      a.line(X(18), Y(23.6), X(19.2), Y(22.9), 'eM', 1);
      a.line(X(19.2), Y(22.9), X(20.8), Y(22.9), 'eM', 1);
      a.line(X(20.8), Y(22.9), X(22), Y(23.6), 'eM', 1);
    }
  } else if (happy) {
    a.poly(
      [
        [X(17.5), Y(22.4)],
        [X(23), Y(22)],
        [X(21.8), Y(24.3)],
        [X(18.6), Y(24.1)],
      ],
      'eMi',
    );
    a.rect(X(18.2), Y(22.4), R(4.2), Math.max(1, R(0.9)), 'eTeeth');
    a.line(X(23), Y(22), X(23.9), Y(21.2), 'eM', 1);
  } else {
    a.line(X(18.3), Y(23.4), X(21.7), Y(23.6), 'eM', 1);
  }
  if (happy) {
    a.rect(X(12.4), Y(21), R(3), Math.max(1, R(0.9)), 'eR');
    a.rect(X(24.6), Y(21), R(3), Math.max(1, R(0.9)), 'eR');
  } else if (who === 'maya') {
    a.ellipse(X(32.6), Y(14.4), R(1.2), R(1.8), 'eD');
    a.px(X(32.3), Y(13.6), 'eDh');
  } else {
    a.rect(X(12.5), Y(20.1), R(5), Math.max(1, R(0.7)), 'eU');
    a.rect(X(22.5), Y(20.1), R(5), Math.max(1, R(0.7)), 'eU');
  }

  // Alex's glasses (frames over the eye boxes) + animated glints
  if (who === 'alex') {
    boxes.forEach(([ex, ey]) => {
      a.rect(ex - 1, ey - 1, ew + 2, 1, 'gF');
      a.rect(ex - 1, ey + eh, ew + 2, 1, 'gF');
      a.rect(ex - 1, ey - 1, 1, eh + 2, 'gF');
      a.rect(ex + ew, ey - 1, 1, eh + 2, 'gF');
      a.meta.glint.push([ex + ew - 2, ey + 1, 1, 1, '#ffffff'], [ex + ew - 3, ey + 2, 1, 1, '#d9f7ff']);
    });
    const [lx, ly] = boxes[0];
    const [rx] = boxes[1];
    a.rect(lx + ew + 1, ly + 1, rx - (lx + ew + 1) - 1, 1, 'gF');
    a.rect(X(9.6), ly + 1, lx - 1 - X(9.6), 1, 'gF');
    a.rect(rx + ew + 1, ly + 1, X(30.4) - (rx + ew + 1), 1, 'gF');
  }
}

/* ------------------------------------------------------------------ Maya ------------------------------------------------------------------ */
function mayaFull(mood) {
  const a = createArt(40, 88, MAYA_PARTS);
  headBack(a, 'maya', 0, 0, 1);
  // legs
  a.poly(
    [
      [12.5, 68],
      [27.5, 68],
      [27, 84],
      [21, 84],
      [20.5, 74],
      [19.5, 74],
      [19, 84],
      [13, 84],
    ],
    'pants',
  );
  a.rect(12, 83, 8, 3, 'shoes');
  a.rect(20, 83, 8, 3, 'shoes');
  a.rect(11, 85, 9, 2, 'shoes');
  a.rect(20, 85, 9, 2, 'shoes');
  // torso
  a.rect(17, 25, 6, 6, 'neck');
  a.poly(
    [
      [14, 29],
      [26, 29],
      [31, 32.5],
      [30, 52],
      [10, 52],
      [9, 32.5],
    ],
    'blouse',
  );
  a.poly(
    [
      [17, 29],
      [23, 29],
      [20, 34],
    ],
    'neck',
  );
  a.poly(
    [
      [11, 49],
      [29, 49],
      [31, 72],
      [9, 72],
    ],
    'apron',
  );
  a.rect(13.5, 35, 13, 15, 'apron');
  a.line(14.5, 35, 16.5, 29.5, 'apron', 2);
  a.line(25.5, 35, 23.5, 29.5, 'apron', 2);
  a.rect(10, 48.5, 20, 2, 'apronDark');
  a.rect(14.5, 55, 11, 7, 'apronDark');
  for (let x = 15; x <= 24; x += 2) a.px(x, 56, 'eX');
  for (let y = 58; y <= 61; y += 2) a.px(20, y, 'eX');
  a.rect(22, 38, 4, 2, 'eN');
  a.rect(22, 40, 4, 1, 'eNd');
  headFront(a, 'maya', 0, 0, 1, mood);

  // arms (hands layer)
  a.poly(
    [
      [9, 32],
      [13, 33],
      [13, 43],
      [8, 44],
    ],
    'sleeve',
  );
  a.rect(7, 42, 7, 3, 'cuff');
  if (mood === 'speech') {
    a.poly(
      [
        [8, 45],
        [12.5, 45],
        [12, 55],
        [8.5, 55],
      ],
      'arm',
    );
    a.ellipse(10.3, 56, 2.4, 2.2, 'arm');
    a.poly(
      [
        [27, 33],
        [31, 32.5],
        [35, 39.5],
        [31.5, 42],
      ],
      'sleeve',
    );
    a.rect(30, 39, 6, 3, 'cuff');
    a.poly(
      [
        [31, 42],
        [35.5, 41.5],
        [36, 26],
        [32.5, 26],
      ],
      'arm',
    );
    a.rect(32, 15, 6, 10, 'eQ');
    a.rect(33, 16, 4, 7, 'eQg');
    a.px(34, 19, 'eQl');
    a.px(35, 18, 'eQl');
    a.ellipse(34.3, 25, 2.5, 2.4, 'arm');
    spark(a, 37, 11);
    spark(a, 29, 12);
  } else {
    a.poly(
      [
        [8, 45],
        [12, 45],
        [17, 30],
        [14, 29.5],
      ],
      'arm',
    );
    a.ellipse(16, 28.5, 2.6, 2.2, 'arm');
    a.poly(
      [
        [27, 33],
        [31, 32.5],
        [32, 43],
        [27, 44],
      ],
      'sleeve',
    );
    a.rect(26, 42, 7, 3, 'cuff');
    a.rect(19, 42, 5, 8, 'eQ');
    a.rect(20, 43, 3, 5, 'eQs');
    a.rect(20, 44, 2, 1, 'eQl');
    a.poly(
      [
        [27, 45],
        [31.5, 45],
        [25, 51],
        [21.5, 50],
      ],
      'arm',
    );
    a.ellipse(22.8, 49.3, 2.4, 2, 'arm');
  }
  return renderArt(a, [-1, -1]);
}

function mayaBust(mood, free = false) {
  const a = createArt(64, 84, MAYA_PARTS);
  headBack(a, 'maya', 0, 2, 1.6);
  a.rect(27, 42, 10, 10, 'neck');
  a.poly(
    [
      [19, 50],
      [45, 50],
      [57, 57],
      [60, 84],
      [4, 84],
      [7, 57],
    ],
    'blouse',
  );
  a.poly(
    [
      [26, 49.5],
      [38, 49.5],
      [32, 58],
    ],
    'neck',
  );
  a.rect(19, 60, 26, 26, 'apron');
  a.line(21, 60, 25.5, 51, 'apron', 3);
  a.line(43, 60, 38.5, 51, 'apron', 3);
  for (let x = 21; x <= 43; x += 2) a.px(x, 62, 'eX');
  a.rect(37, 65, 6, 3, 'eN');
  a.rect(37, 68, 6, 1, 'eNd');
  headFront(a, 'maya', 0, 2, 1.6, mood);

  if (free) {
    // arms relaxed out of frame: the scene draws the foreground phone + hand
    if (mood === 'speech') {
      spark(a, 6, 14, true);
      spark(a, 58, 10);
    }
  } else if (mood === 'speech') {
    a.poly(
      [
        [49, 84],
        [58, 84],
        [58, 52],
        [50, 52],
      ],
      'arm',
    );
    a.rect(48, 72, 11, 6, 'cuff');
    a.rect(48, 22, 13, 22, 'eQ');
    a.rect(50, 24, 9, 16, 'eQg');
    for (let i = 0; i < 4; i += 1) a.px(52 + i, 33 - (i > 1 ? i - 1 : 1 - i), 'eQl');
    a.ellipse(53.5, 47, 5, 4.5, 'arm');
    a.rect(49, 41, 3, 5, 'arm');
    spark(a, 61, 18, true);
    spark(a, 44, 17);
    spark(a, 62, 33);
  } else {
    a.rect(4, 76, 12, 5, 'cuff');
    a.poly(
      [
        [6, 76],
        [14, 76],
        [27, 46],
        [22, 45],
      ],
      'arm',
    );
    a.ellipse(25, 44.5, 4, 3.5, 'arm');
    a.rect(36, 58, 13, 20, 'eQ');
    a.rect(38, 60, 9, 14, 'eQs');
    a.rect(39, 62, 7, 1, 'eQl');
    a.rect(39, 65, 5, 1, 'eQl');
    a.rect(39, 68, 6, 1, 'eQl');
    a.poly(
      [
        [46, 72],
        [54, 71],
        [60, 84],
        [48, 84],
      ],
      'arm',
    );
    a.ellipse(47, 68, 4.8, 4.2, 'arm');
  }
  return renderArt(a, [-1, -1]);
}

/* ------------------------------------------------------------------ Alex ------------------------------------------------------------------ */
function alexFull(mood) {
  const a = createArt(40, 88, ALEX_PARTS);
  headBack(a, 'alex', 0, 0, 1);
  a.ellipse(20, 28.5, 10, 4, 'hoodBack');
  a.poly(
    [
      [11, 55],
      [29, 55],
      [28.5, 84],
      [21, 84],
      [20.5, 66],
      [19.5, 66],
      [19, 84],
      [11.5, 84],
    ],
    'pants',
  );
  a.rect(10.5, 83, 9, 3, 'shoes');
  a.rect(20.5, 83, 9, 3, 'shoes');
  a.rect(10, 86, 10, 1.5, 'eSole');
  a.rect(20, 86, 10, 1.5, 'eSole');
  a.rect(17, 25, 6, 6, 'neck');
  a.poly(
    [
      [13, 28.5],
      [27, 28.5],
      [32, 32],
      [32.5, 58],
      [7.5, 58],
      [8, 32],
    ],
    'hood',
  );
  a.poly(
    [
      [8, 33],
      [32, 33],
      [32.3, 37],
      [7.7, 37],
    ],
    'cobalt',
  );
  a.poly(
    [
      [12, 46],
      [28, 46],
      [29.5, 55.5],
      [10.5, 55.5],
    ],
    'hoodDark',
  );
  a.rect(7.5, 55.5, 25, 2.5, 'cobalt');
  a.line(17, 31, 16.5, 40, 'eStr', 1);
  a.line(23, 31, 23.5, 40, 'eStr', 1);
  a.px(16.5, 41, 'eTip');
  a.px(23.5, 41, 'eTip');
  a.ellipse(13.5, 30, 3, 3.6, 'phones');
  a.ellipse(26.5, 30, 3, 3.6, 'phones');
  a.line(15.5, 32.5, 24.5, 32.5, 'phones', 2);
  a.rect(12.5, 29, 2, 2, 'eCyan');
  a.rect(25.5, 29, 2, 2, 'eCyan');
  headFront(a, 'alex', 0, 0, 1, mood);

  a.poly(
    [
      [8, 32],
      [12.5, 33],
      [12.5, 52],
      [7.5, 52],
    ],
    'sleeve',
  );
  a.rect(7, 51.5, 6, 2.5, 'cuff');
  a.ellipse(9.8, 55.5, 2.4, 2.2, 'arm');
  if (mood === 'speech') {
    a.poly(
      [
        [28, 32],
        [32, 32.5],
        [34, 44],
        [30, 45],
      ],
      'sleeve',
    );
    a.poly(
      [
        [30, 46],
        [34.5, 46],
        [35, 36],
        [31, 36],
      ],
      'sleeve',
    );
    a.rect(30.5, 34, 5, 2.5, 'cuff');
    a.ellipse(33, 31.5, 2.8, 2.6, 'arm');
    a.rect(33.5, 26.5, 2, 4.5, 'arm');
    spark(a, 37, 24);
  } else {
    a.poly(
      [
        [28, 32],
        [32, 32.5],
        [35, 42],
        [31, 44],
      ],
      'sleeve',
    );
    a.poly(
      [
        [31, 43.5],
        [35.5, 41.5],
        [33, 23],
        [29.5, 23.5],
      ],
      'sleeve',
    );
    a.rect(29, 21.5, 5, 2.5, 'cuff');
    a.ellipse(31.2, 18.8, 2.6, 2.8, 'arm');
  }
  return renderArt(a, [1, -1]);
}

function alexBust(mood, free = false) {
  const a = createArt(64, 84, ALEX_PARTS);
  headBack(a, 'alex', 0, 4, 1.6);
  a.ellipse(32, 52, 21, 7, 'hoodBack');
  a.rect(27, 45, 10, 9, 'neck');
  a.poly(
    [
      [19, 51],
      [45, 51],
      [59, 59],
      [62, 84],
      [2, 84],
      [5, 59],
    ],
    'hood',
  );
  a.poly(
    [
      [5, 60],
      [59, 60],
      [60.5, 66],
      [3.5, 66],
    ],
    'cobalt',
  );
  a.line(28, 53, 27, 70, 'eStr', 1);
  a.line(36, 53, 37, 70, 'eStr', 1);
  a.px(27, 71, 'eTip');
  a.px(37, 71, 'eTip');
  a.ellipse(19, 53, 5, 6, 'phones');
  a.ellipse(45, 53, 5, 6, 'phones');
  a.rect(17, 51, 3, 3, 'eCyan');
  a.rect(44, 51, 3, 3, 'eCyan');
  a.line(23, 58, 41, 58, 'phones', 3);
  headFront(a, 'alex', 0, 4, 1.6, mood);

  if (free) {
    // both hands are down on the keyboard (drawn by the scene)
    if (mood === 'speech') spark(a, 58, 14);
  } else if (mood === 'speech') {
    a.poly(
      [
        [44, 84],
        [56, 84],
        [55, 70],
        [45, 70],
      ],
      'sleeve',
    );
    a.rect(43.5, 66, 13, 5, 'cuff');
    a.ellipse(50, 62, 5.5, 5, 'arm');
    a.rect(49, 52, 4, 8, 'arm');
    spark(a, 58, 50, true);
    spark(a, 42, 48);
  } else {
    a.poly(
      [
        [49, 84],
        [60, 84],
        [57, 36],
        [49, 37],
      ],
      'sleeve',
    );
    a.rect(48, 34, 10, 4, 'cuff');
    a.ellipse(52, 30, 4.5, 5, 'arm');
  }
  return renderArt(a, [1, -1]);
}

/** Over-the-shoulder view: Alex seen from behind-right, turned toward a monitor on the left (glasses in profile). */
function alexBack(mood) {
  const a = createArt(64, 84, ALEX_PARTS);
  // shoulders + hood from behind
  a.poly(
    [
      [10, 52],
      [54, 52],
      [62, 62],
      [64, 84],
      [0, 84],
      [2, 62],
    ],
    'hood',
  );
  a.ellipse(33, 59, 17, 6, 'hoodDark');
  a.ellipse(33, 55, 12, 3.5, 'hoodBack');
  a.rect(23, 40, 14, 14, 'neck');
  // headphones resting around the neck
  a.line(14, 52, 50, 52, 'phones', 3);
  a.ellipse(13, 53, 4, 3, 'phones');
  a.ellipse(51, 53, 4, 3, 'phones');
  a.rect(10, 52, 2, 2, 'eCyan');
  // face in profile, turned left (cheek, nose, jaw)
  a.poly(
    [
      [12, 18],
      [20, 16],
      [22, 44],
      [14, 46],
      [9, 42],
      [7, 37],
      [5, 34],
      [7, 31],
      [6, 26],
    ],
    'skin',
  );
  // back of the head: tousled hair mass + spikes
  a.ellipse(34, 26, 20, 20, 'hair', (x, y) => y < 47);
  [
    [
      [16, 10],
      [12, 2],
      [22, 7],
    ],
    [
      [22, 7],
      [26, 0],
      [31, 6],
    ],
    [
      [31, 6],
      [38, 0],
      [41, 7],
    ],
    [
      [42, 8],
      [52, 3],
      [50, 13],
    ],
    [
      [51, 16],
      [58, 14],
      [54, 24],
    ],
    [
      [53, 34],
      [58, 40],
      [49, 42],
    ],
  ].forEach((tri) => a.poly(tri, 'hair'));
  [
    [
      [13, 12],
      [21, 10],
      [17, 22],
    ],
    [
      [12, 14],
      [16, 14],
      [11, 24],
    ],
  ].forEach((tri) => a.poly(tri, 'bangs'));
  a.line(30, 12, 44, 20, 'sheen', 1);
  a.line(38, 10, 48, 18, 'sheen', 1);
  a.ellipse(21, 31, 3, 4.5, 'ear');
  // glasses: temple arm to the ear + lens edge in profile
  a.line(5, 27, 19, 29, 'gF', 2);
  a.rect(2, 25, 5, 8, 'gF');
  a.rect(3, 26, 3, 6, 'lens');
  a.meta.glint.push([4, 27, 1, 1, '#ffffff'], [5, 28, 1, 2, '#ffffff']);
  // eye glimpse behind the lens + expression
  a.rect(8, 28, 2, 3, 'eL');
  a.px(8, 28, 'ec');
  a.meta.blink.push([8, 28, 2, 3, a.parts.skin.tones.base]);
  if (mood === 'speech') {
    a.line(7, 39, 10, 38, 'eM', 1);
    a.px(7, 38, 'eTeeth');
    a.rect(11, 34, 4, 1, 'eR');
    spark(a, 4, 16);
  } else {
    a.line(7, 39, 10, 39.5, 'eM', 1);
  }
  return renderArt(a, [-1, -1]);
}

const BUILDERS = {
  'maya-full': mayaFull,
  'maya-bust': mayaBust,
  'maya-bustFree': (m) => mayaBust(m, true),
  'alex-full': alexFull,
  'alex-bust': alexBust,
  'alex-bustFree': (m) => alexBust(m, true),
  'alex-back': alexBack,
};
const cache = new Map();

/** Rendered (cached) art: { w, h, layers: { body, legs, bangs, hands, fx }, blink, glint }. */
export function getCharacterArt(who, variant, mood) {
  const key = `${who}-${variant}-${mood}`;
  if (!cache.has(key)) cache.set(key, BUILDERS[`${who}-${variant}`](mood === 'speech' ? 'speech' : 'thought'));
  return cache.get(key);
}

/**
 * Integer pixel-matrix frames. Every sprite is re-framed onto a fixed square grid (no scaling, only whole-pixel
 * offsets + cropping): 64×64 mid-body (head → hips) and 80×80 close-up portraits.
 *   source variant, grid size, dx, dy
 */
const FRAMES = {
  mid: ['full', 64, 12, 0],
  portrait: ['bust', 80, 8, -2],
  portraitFree: ['bustFree', 80, 8, -2],
  back: ['back', 80, 8, -2],
};

/** Packs run-length layers into color-indexed matrices: { w, h, palette, layers: { name: Uint16Array(w*h) }, blink, glint }. */
function toMatrix(art, size, dx, dy) {
  const palette = [null];
  const index = new Map();
  const layers = {};
  Object.entries(art.layers).forEach(([name, runs]) => {
    const m = new Uint16Array(size * size);
    runs.forEach(([x, y, w, color]) => {
      const yy = y + dy;
      if (yy < 0 || yy >= size) return;
      let id = index.get(color);
      if (id == null) {
        id = palette.length;
        palette.push(color);
        index.set(color, id);
      }
      for (let i = 0; i < w; i += 1) {
        const xx = x + dx + i;
        if (xx >= 0 && xx < size) m[yy * size + xx] = id;
      }
    });
    layers[name] = m;
  });
  const shift = (list) => list.map(([x, y, w, h, c]) => [x + dx, y + dy, w, h, c]).filter(([x, y]) => y >= 0 && y < size && x >= 0 && x < size);
  return { w: size, h: size, palette, layers, blink: shift(art.blink), glint: shift(art.glint) };
}

const matrixCache = new Map();

/** Cached integer matrix for `frame` ('mid' | 'portrait' | 'portraitFree' | 'back') and mood ('thought' | 'speech'). */
export function getCharacterMatrix(who, frame, mood) {
  const key = `${who}-${frame}-${mood}`;
  if (!matrixCache.has(key)) {
    const [variant, size, dx, dy] = FRAMES[frame];
    matrixCache.set(key, toMatrix(getCharacterArt(who, variant, mood), size, dx, dy));
  }
  return matrixCache.get(key);
}
