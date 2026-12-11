import { MayaSprite, MayaPortrait, AlexSprite, AlexPortrait } from '@/components/landing/pixel/AnimePixelCharacters';

/**
 * High-detail anime pixel-art environments for the landing story. Grid: 400 × 225 (backgrounds extend to x −60…460 so
 * the mobile focal shift never shows an edge). Safe zones: x 125–275 is what a 375px phone shows (before the per-scene
 * focal shift), y 35–190 is what wide desktops show. Every scene gets `mood` ('thought' | 'speech'), `done` and `working`.
 */
const O = '#161326';

function Rects({ r }) {
  return r.map(([x, y, w, h, fill, extra], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={fill} {...extra} />);
}

// Deterministic pseudo-random (scene art must be identical on every render).
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function SceneDefs() {
  return (
    <defs>
      <pattern id="ap-brick" width="24" height="12" patternUnits="userSpaceOnUse">
        <rect width="24" height="12" fill="#8a4a2a" />
        <rect x="0" y="0" width="11" height="5" fill="#c06d40" />
        <rect x="12" y="0" width="11" height="5" fill="#ae5d33" />
        <rect x="0" y="6" width="5" height="5" fill="#b3613a" />
        <rect x="6" y="6" width="12" height="5" fill="#c47448" />
        <rect x="19" y="6" width="5" height="5" fill="#a95a31" />
        <rect x="1" y="0" width="6" height="1" fill="#d08452" />
        <rect x="13" y="0" width="4" height="1" fill="#c47448" />
        <rect x="7" y="6" width="5" height="1" fill="#d8905e" />
        <rect x="9" y="3" width="1" height="1" fill="#9c522d" />
        <rect x="20" y="2" width="1" height="1" fill="#9c522d" />
      </pattern>
      <pattern id="ap-wood" width="32" height="10" patternUnits="userSpaceOnUse">
        <rect width="32" height="10" fill="#8a5530" />
        <rect y="0" width="32" height="1" fill="#a0663c" />
        <rect x="0" y="3" width="14" height="1" fill="#74452a" />
        <rect x="10" y="6" width="20" height="1" fill="#74452a" />
        <rect x="22" y="2" width="6" height="1" fill="#9a5f36" />
        <rect y="9" width="32" height="1" fill="#5e371f" />
      </pattern>
      <pattern id="ap-tiles" width="12" height="12" patternUnits="userSpaceOnUse">
        <rect width="12" height="12" fill="#e9dcc4" />
        <rect width="6" height="6" fill="#c9b08c" />
        <rect x="6" y="6" width="6" height="6" fill="#c9b08c" />
        <rect width="12" height="1" fill="#f6ecd8" opacity="0.6" />
      </pattern>
      <pattern id="ap-panel" width="22" height="22" patternUnits="userSpaceOnUse">
        <rect width="22" height="22" fill="#15132c" />
        <rect x="1" y="1" width="20" height="20" fill="#26224a" />
        <rect x="1" y="1" width="20" height="2" fill="#332e60" />
        <rect x="1" y="19" width="20" height="2" fill="#1d1a3b" />
        <rect x="5" y="6" width="12" height="10" fill="#2b2754" />
      </pattern>
      <pattern id="ap-darkfloor" width="40" height="8" patternUnits="userSpaceOnUse">
        <rect width="40" height="8" fill="#17152e" />
        <rect y="7" width="40" height="1" fill="#0e0c20" />
        <rect x="27" width="1" height="7" fill="#0e0c20" />
        <rect x="4" y="2" width="12" height="1" fill="#1f1c3a" />
      </pattern>
    </defs>
  );
}

/* ------------------------------------------------------------------ shared props ------------------------------------------------------------------ */
function EdisonBulb({ x, y, delay = 0 }) {
  return (
    <g>
      <rect x={x} y={-30} width={1} height={y + 30} fill="#2a1d18" />
      <g className="bulb-flicker" style={{ animationDelay: `${delay}s` }}>
        <rect x={x - 10} y={y - 3} width={21} height={18} fill="#ffcf7a" opacity={0.07} />
        <rect x={x - 6} y={y} width={13} height={12} fill="#ffcf7a" opacity={0.12} />
      </g>
      <Rects r={[[x - 1, y, 3, 2, '#5d4a2e'], [x - 2, y + 2, 5, 5, O], [x - 1, y + 2, 3, 4, '#ffd27a'], [x, y + 3, 1, 2, '#fff6d6'], [x - 1, y + 2, 1, 1, '#ffe6a8']]} />
    </g>
  );
}

function Monstera({ x, y }) {
  const leaf = (lx, ly, w, h, c, d) => [
    [lx, ly + 1, w, h - 2, c],
    [lx + 1, ly, w - 2, h, c],
    [lx + 1, ly + 1, w - 2, 1, d],
    [lx + Math.floor(w / 2), ly + 1, 1, h - 2, d],
  ];
  return (
    <g>
      <Rects
        r={[
          ...leaf(x - 18, y - 30, 14, 10, '#2f7a45', '#205a33'),
          ...leaf(x + 2, y - 36, 16, 12, '#3f9a58', '#2a7040'),
          ...leaf(x - 10, y - 44, 13, 11, '#36884e', '#246039'),
          ...leaf(x + 6, y - 22, 12, 9, '#2a6e3e', '#1d522d'),
          [x - 1, y - 30, 2, 30, '#2a6e3e'],
          [x - 10, y - 2, 20, 3, O],
          [x - 9, y - 1, 18, 2, '#9a4f2c'],
          [x - 8, y + 1, 16, 14, O],
          [x - 7, y + 1, 14, 13, '#b5633a'],
          [x - 7, y + 1, 2, 13, '#d07d4c'],
          [x + 4, y + 1, 3, 13, '#8f4826'],
        ]}
      />
    </g>
  );
}

function Pothos({ x, y, len = 40 }) {
  const r = [];
  for (let i = 0; i < len; i += 4) {
    const dx = Math.round(Math.sin(i / 6) * 3);
    r.push([x + dx, y + i, 1, 4, '#2a6e3e'], [x + dx - 2, y + i + 1, 3, 2, i % 8 ? '#3f9a58' : '#4fb36a'], [x + dx + 1, y + i + 2, 3, 2, '#36884e']);
  }
  return <Rects r={r} />;
}

function DustMotes({ motes }) {
  return motes.map(([x, y, d], i) => (
    <rect key={i} className="dust-mote" x={x} y={y} width={1} height={1} fill="#fff4d0" style={{ animationDelay: `${d}s` }} />
  ));
}

function Steam({ x, y }) {
  return [0, 1, 2].map((i) => (
    <rect key={i} className="pixel-steam" x={x + (i % 2) * 2} y={y - i} width={2} height={3} fill="#ffffff" opacity={0.85} style={{ animationDelay: `${i * 0.8}s` }} />
  ));
}

function Sparkles({ pts }) {
  return pts.map(([x, y, d, c = '#fde047'], i) => (
    <g key={i} className="pixel-rise" style={{ animationDelay: `${d}ms` }}>
      <Rects r={[[x - 1, y - 3, 2, 6, c], [x - 3, y - 1, 6, 2, c], [x - 1, y - 1, 2, 2, '#ffffff']]} />
    </g>
  ));
}

function PixelChecks({ pts }) {
  return pts.map(([x, y, d, c = '#22c55e'], i) => (
    <g key={i} className="pixel-rise" style={{ animationDelay: `${d}ms` }}>
      <Rects
        r={[
          [x - 1, y + 1, 2, 2, c],
          [x + 1, y + 3, 2, 2, c],
          [x + 3, y + 1, 2, 2, c],
          [x + 5, y - 1, 2, 2, c],
          [x + 7, y - 3, 2, 2, c],
          [x - 2, y + 1, 1, 2, O],
          [x + 9, y - 3, 1, 2, O],
        ]}
      />
    </g>
  ));
}

function CafeWindow({ x, y, w, h }) {
  return (
    <Rects
      r={[
        [x - 4, y - 4, w + 8, h + 8, O],
        [x - 3, y - 3, w + 6, h + 6, '#5b3a24'],
        [x, y, w, h * 0.35, '#f9c784'],
        [x, y + h * 0.35, w, h * 0.3, '#fbd9a5'],
        [x, y + h * 0.65, w, h * 0.35, '#fde9c8'],
        [x + w * 0.55, y + h * 0.18, 14, 14, '#fff2c8'],
        [x + w * 0.55 - 4, y + h * 0.18 - 4, 22, 22, '#fff2c8', { opacity: 0.35 }],
        [x, y + h * 0.78, w * 0.4, h * 0.22, '#e8b98a'],
        [x + w * 0.3, y + h * 0.7, w * 0.25, h * 0.3, '#ddaa7a'],
        [x + w / 2 - 1, y, 3, h, '#5b3a24'],
        [x, y + h / 2 - 1, w, 3, '#5b3a24'],
        [x - 6, y + h + 2, w + 12, 5, '#6e4a30'],
        [x - 6, y + h + 2, w + 12, 1, '#a0663c'],
      ]}
    />
  );
}

/* ================================================================== MAYA ================================================================== */
const CAFE_MOTES = [
  [60, 60, 0],
  [80, 90, 1.2],
  [110, 120, 2.4],
  [95, 70, 3.1],
  [130, 150, 0.6],
  [150, 110, 4],
  [70, 140, 2],
  [120, 85, 5],
];

/** Scene 1 — wide: espresso counter. */
export function MayaCafeScene({ mood, done, working }) {
  return (
    <g>
      <rect x={-60} y={0} width={520} height={160} fill="url(#ap-brick)" />
      <Rects r={[[-60, 0, 520, 8, '#5e321d'], [-60, 8, 520, 2, '#6e3a22']]} />
      <CafeWindow x={14} y={26} w={80} h={96} />
      <polygon points="14,26 94,26 250,225 120,225" fill="#ffe2a0" opacity="0.16" />
      <polygon points="40,26 70,26 175,225 130,225" fill="#fff1c8" opacity="0.12" />
      <DustMotes motes={CAFE_MOTES} />
      {/* chalkboard menu */}
      <Rects
        r={[
          [139, 35, 64, 54, O],
          [140, 36, 62, 52, '#6b4428'],
          [140, 36, 62, 1, '#8f5d38'],
          [144, 40, 54, 44, '#233029'],
          [148, 44, 22, 2, '#f8fafc'],
          [148, 50, 30, 1, '#e5e7eb'],
          [148, 55, 24, 1, '#e5e7eb'],
          [148, 60, 28, 1, '#e5e7eb'],
          [148, 66, 18, 1, '#e5e7eb'],
          [184, 50, 8, 1, '#fde047'],
          [184, 55, 8, 1, '#fde047'],
          [184, 60, 8, 1, '#fde047'],
          [180, 70, 10, 8, '#f9a8d4'],
          [181, 71, 8, 2, '#fbcfe8'],
          [190, 72, 2, 3, '#f9a8d4'],
          [150, 74, 20, 1, '#93c5fd'],
        ]}
      />
      <Pothos x={146} y={88} len={20} />
      {/* back shelf */}
      <Rects
        r={[
          [268, 74, 96, 4, '#5e371f'],
          [268, 74, 96, 1, '#a0663c'],
          [274, 60, 10, 14, '#d6c7a8'],
          [275, 62, 8, 4, '#6b3f1f'],
          [290, 58, 10, 16, '#c9d6de'],
          [291, 62, 8, 8, '#8a5530'],
          [306, 62, 10, 12, '#e6d2b0'],
          [322, 56, 12, 18, '#2f7a45'],
          [323, 54, 10, 3, '#3f9a58'],
          [340, 60, 14, 14, '#f1e8d6'],
          [342, 63, 10, 3, '#b45309'],
        ]}
      />
      <EdisonBulb x={122} y={40} />
      <EdisonBulb x={238} y={30} delay={0.7} />
      <EdisonBulb x={330} y={42} delay={1.4} />
      {/* espresso machine */}
      <Rects
        r={[
          [213, 107, 48, 44, O],
          [214, 110, 46, 6, '#c79a3c'],
          [214, 110, 46, 1, '#e8c06a'],
          [216, 116, 42, 34, '#c9ced6'],
          [216, 116, 4, 34, '#eef1f5'],
          [252, 116, 6, 34, '#8c939e'],
          [222, 132, 9, 5, '#3a3f48'],
          [243, 132, 9, 5, '#3a3f48'],
          [224, 137, 5, 3, '#2a2e36'],
          [245, 137, 5, 3, '#2a2e36'],
          [223, 142, 7, 7, '#fffaf0'],
          [244, 142, 7, 7, '#fffaf0'],
          [224, 143, 5, 2, '#7a4a2a'],
          [245, 143, 5, 2, '#7a4a2a'],
          [232, 119, 9, 9, O],
          [233, 120, 7, 7, '#f6efe0'],
          [236, 121, 1, 3, '#dc2626'],
          [237, 123, 2, 1, '#dc2626'],
          [216, 148, 42, 2, '#6b7280'],
        ]}
      />
      <Steam x={225} y={133} />
      <Steam x={246} y={133} />
      {/* pastry display case */}
      <Rects
        r={[
          [279, 115, 84, 37, O],
          [280, 116, 82, 35, '#cfe9ee'],
          [280, 116, 82, 2, '#ffffff'],
          [280, 132, 82, 2, '#9fc6cf'],
          [284, 124, 12, 6, '#e0a24a'],
          [285, 123, 10, 2, '#f0bc6a'],
          [300, 124, 12, 6, '#d08f3a'],
          [301, 123, 10, 2, '#e8b05a'],
          [318, 124, 10, 6, '#7a3e22'],
          [319, 123, 8, 2, '#9c5530'],
          [286, 140, 10, 7, '#f4d3a0'],
          [288, 139, 6, 2, '#fbe6c4'],
          [304, 140, 12, 7, '#e8b5c8'],
          [322, 140, 10, 7, '#e0a24a'],
          [336, 140, 14, 7, '#c06d40'],
          [290, 118, 1, 30, '#ffffff', { opacity: 0.6 }],
          [340, 118, 1, 12, '#ffffff', { opacity: 0.6 }],
        ]}
      />
      <MayaSprite x={200} y={186} mood={mood} working={working} />
      {/* counter + laptop */}
      <Rects
        r={[
          [-60, 150, 520, 6, O],
          [-60, 151, 520, 4, '#5e371f'],
          [-60, 151, 520, 1, '#a0663c'],
          [165, 146, 32, 4, O],
          [166, 147, 30, 2, '#9aa3b0'],
          [169, 127, 26, 21, O],
          [170, 128, 24, 19, '#2a2d3a'],
          ...(done
            ? [
                [172, 130, 20, 15, '#2563eb'],
                [174, 133, 14, 2, '#ffffff'],
                [174, 137, 10, 1, '#bfdbfe'],
                [174, 140, 12, 1, '#bfdbfe'],
                [186, 139, 3, 3, '#34d399'],
              ]
            : [
                [172, 130, 20, 15, '#0f1426'],
                [174, 132, 8, 1, '#c792ea'],
                [176, 135, 12, 1, '#89ddff'],
                [176, 138, 9, 1, '#f78c6c'],
                [174, 141, 14, 1, '#c3e88d'],
              ]),
        ]}
      />
      <rect x={-60} y={156} width={520} height={60} fill="url(#ap-wood)" />
      <Rects r={[[100, 156, 2, 60, '#5e371f'], [180, 156, 2, 60, '#5e371f'], [260, 156, 2, 60, '#5e371f'], [340, 156, 2, 60, '#5e371f'], [-60, 214, 520, 11, '#3e2414']]} />
      <Rects r={[[96, 136, 14, 14, O], [97, 140, 12, 10, '#e8dcc6'], [98, 132, 4, 8, '#3f9a58'], [103, 130, 4, 10, '#2f7a45'], [100, 128, 3, 5, '#4fb36a']]} />
      {done && (
        <Sparkles
          pts={[
            [182, 120, 0],
            [198, 112, 300, '#93c5fd'],
            [170, 116, 600],
          ]}
        />
      )}
    </g>
  );
}

/** Scene 2 — close-up: Maya's phone + glowing POS terminal, café bokeh behind. */
export function MayaPhoneCloseScene({ mood, done, working }) {
  const bokeh = [
    [30, 40, 14, '#ffcf7a', 0.22],
    [80, 120, 10, '#ffd9a0', 0.18],
    [330, 50, 16, '#ffcf7a', 0.2],
    [380, 130, 12, '#f59e0b', 0.18],
    [120, 30, 8, '#fff1c8', 0.25],
    [300, 100, 6, '#fde68a', 0.3],
    [10, 160, 18, '#f59e0b', 0.14],
    [210, 40, 10, '#fef3c7', 0.16],
  ];
  return (
    <g>
      <Rects r={[[-60, 0, 520, 225, '#4a2a1c'], [-60, 0, 520, 90, '#5a3424'], [-60, 0, 120, 225, '#6e4126', { opacity: 0.5 }]]} />
      {bokeh.map(([x, y, r, c, o], i) => (
        <circle key={i} className="bulb-flicker" cx={x} cy={y} r={r} fill={c} opacity={o} style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
      <Rects r={[[-60, 184, 520, 2, '#a0663c'], [-60, 186, 520, 40, '#6e4126'], [-60, 196, 520, 2, '#5e371f']]} />
      {/* POS terminal */}
      <Rects
        r={[
          [256, 170, 14, 16, '#4b5563'],
          [244, 182, 38, 4, O],
          [245, 182, 36, 3, '#374151'],
          [230, 110, 68, 64, O],
          [232, 112, 64, 60, '#2b3140'],
          [232, 112, 64, 2, '#4b5568'],
          [238, 118, 52, 42, done ? '#0f1a2a' : '#3fd0e8'],
          ...(done
            ? [[238, 118, 52, 4, '#1e2a40']]
            : [
                [238, 118, 52, 6, '#7ee6f5'],
                [244, 128, 26, 4, '#0e7490'],
                [244, 136, 20, 4, '#0e7490'],
                [244, 144, 32, 4, '#0e7490'],
              ]),
          [282, 164, 8, 4, '#f59e0b'],
          [240, 164, 20, 3, '#1f2430'],
          [300, 140, 18, 30, O],
          [301, 141, 16, 28, '#2b3140'],
          [304, 144, 10, 3, '#111827'],
        ]}
      />
      <rect x={238} y={118} width={52} height={42} fill="#7fdcff" opacity={0.12} className="bulb-flicker" />
      <MayaPortrait x={176} y={240} mood={mood} working={working} />
    </g>
  );
}

/** Scene 3 — mid-shot: mobile pickup counter + one-tap sign-off. */
export function MayaPickupScene({ mood, done, working }) {
  const cup = (x, y, sleeve) => [
    [x - 1, y - 1, 12, 19, O],
    [x, y, 10, 17, '#fffaf0'],
    [x, y + 6, 10, 6, sleeve],
    [x + 2, y + 8, 6, 2, '#fffaf0'],
    [x - 1, y - 3, 12, 3, '#e5e7eb'],
  ];
  const bag = (x, y) => [
    [x - 1, y - 1, 16, 22, O],
    [x, y, 14, 20, '#d6b27c'],
    [x, y, 14, 3, '#b8925c'],
    [x + 4, y + 8, 6, 5, '#2e6a45'],
    [x, y, 2, 20, '#e6c690'],
  ];
  return (
    <g>
      <Rects r={[[-60, 0, 520, 110, '#f1d9b0'], [-60, 0, 520, 6, '#d9b88a'], [-60, 108, 520, 3, '#5e371f']]} />
      <rect x={-60} y={111} width={520} height={114} fill="url(#ap-wood)" />
      <polygon points="-20,0 70,0 210,225 90,225" fill="#ffe2a0" opacity="0.14" />
      <DustMotes motes={[[40, 50, 0], [70, 90, 1.5], [100, 130, 3], [130, 160, 2.2], [60, 120, 4]]} />
      {/* pickup sign + shelf */}
      <Rects
        r={[
          [247, 20, 78, 18, O],
          [248, 21, 76, 16, '#2e6a45'],
          [248, 21, 76, 2, '#3f8a5a'],
          [278, 25, 14, 8, '#fffaf0'],
          [280, 23, 10, 2, '#fffaf0'],
          [296, 27, 20, 2, '#b5d98a'],
          [255, 27, 16, 2, '#b5d98a'],
          [234, 40, 104, 112, O],
          [236, 42, 100, 108, '#6b4428'],
          [240, 46, 92, 100, '#8a5530'],
          [240, 72, 92, 4, '#5e371f'],
          [240, 104, 92, 4, '#5e371f'],
          [240, 72, 92, 1, '#a0663c'],
          [240, 104, 92, 1, '#a0663c'],
          ...bag(246, 51),
          ...bag(266, 51),
          ...cup(290, 54, '#b5835a'),
          ...cup(306, 54, '#2e6a45'),
          ...bag(250, 83),
          ...cup(272, 86, '#c06d40'),
          ...cup(290, 86, '#b5835a'),
          ...bag(310, 83),
        ]}
      />
      <EdisonBulb x={150} y={36} />
      <EdisonBulb x={210} y={26} delay={1} />
      <Pothos x={20} y={0} len={60} />
      {/* mobile-order screen on stand */}
      <Rects
        r={[
          [221, 128, 6, 26, '#4b5563'],
          [201, 93, 46, 38, O],
          [202, 94, 44, 36, '#1b2433'],
          [205, 98, 38, 6, '#334155'],
          [207, 100, 14, 2, '#e2e8f0'],
          [205, 108, 38, 6, '#334155'],
          [207, 110, 18, 2, '#e2e8f0'],
          [205, 118, 38, 6, done ? '#065f46' : '#334155'],
          [207, 120, 20, 2, '#e2e8f0'],
          [235, 99, 6, 4, '#f59e0b'],
          [235, 109, 6, 4, '#f59e0b'],
          [235, 119, 6, 4, done ? '#34d399' : '#f59e0b'],
        ]}
      />
      <rect x={202} y={94} width={44} height={36} fill="#7fdcff" opacity={0.08} className="bulb-flicker" />
      {/* pickup counter */}
      <Rects
        r={[
          [186, 149, 190, 7, O],
          [187, 150, 188, 5, '#5e371f'],
          [187, 150, 188, 1, '#a0663c'],
          ...cup(300, 132, '#2e6a45'),
          ...cup(316, 132, '#b5835a'),
          ...cup(332, 132, '#c06d40'),
        ]}
      />
      <rect x={188} y={156} width={186} height={70} fill="url(#ap-wood)" />
      <Rects r={[[188, 156, 186, 3, '#3e2414', { opacity: 0.5 }], [186, 156, 2, 70, O]]} />
      <Monstera x={80} y={190} />
      <MayaSprite x={160} y={214} mood={mood} working={working} />
      {done && (
        <PixelChecks
          pts={[
            [176, 128, 0],
            [134, 118, 300],
            [222, 84, 600],
            [194, 104, 900, '#3b82f6'],
          ]}
        />
      )}
    </g>
  );
}

/** Scene 4 — wide + wall board: café roadmap & weekly digest. */
export function MayaRoadmapScene({ mood, done, working }) {
  return (
    <g>
      <rect x={-60} y={0} width={520} height={140} fill="url(#ap-brick)" />
      <Rects r={[[-60, 0, 520, 8, '#5e321d'], [-60, 138, 520, 3, '#3e2414']]} />
      <rect x={-60} y={141} width={520} height={52} fill="url(#ap-wood)" />
      <rect x={-60} y={193} width={520} height={32} fill="url(#ap-tiles)" />
      <Rects r={[[-60, 192, 520, 1, O]]} />
      <CafeWindow x={20} y={30} w={64} h={80} />
      <polygon points="20,30 84,30 200,193 110,193" fill="#ffe2a0" opacity="0.14" />
      <DustMotes motes={[[60, 60, 0], [90, 100, 1.6], [120, 150, 3.2], [140, 120, 2]]} />
      {/* roadmap board */}
      <Rects
        r={[
          [203, 43, 124, 98, O],
          [204, 44, 122, 96, '#7a4a2a'],
          [204, 44, 122, 2, '#a0663c'],
          [210, 50, 110, 84, '#d9b88a'],
          [212, 52, 1, 1, '#c9a676'],
          [214, 54, 102, 9, '#2e6a45'],
          [218, 57, 30, 3, '#e8f5e9'],
          [300, 57, 12, 3, '#b5d98a'],
          [218, 70, 94, 9, O],
          [219, 71, 92, 7, '#f6ead0'],
          [219, 71, 92, 7, '#3f9a58'],
          [219, 71, 92, 1, '#6cc489'],
          [218, 88, 94, 9, O],
          [219, 89, 92, 7, '#f6ead0'],
          [218, 106, 94, 9, O],
          [219, 107, 92, 7, '#f6ead0'],
          [219, 107, 11, 7, '#94a3b8'],
          ...(done ? [] : [[219, 89, 37, 7, '#94a3b8']]),
          [208, 48, 4, 4, '#dc2626'],
          [318, 48, 4, 4, '#dc2626'],
          [216, 120, 14, 10, '#fde68a'],
          [234, 122, 14, 9, '#f9a8d4'],
          [252, 120, 14, 10, '#bfdbfe'],
        ]}
      />
      {done && (
        <g>
          <rect x={219} y={89} width={78} height={7} fill="#3b82f6" className="bar-grow" style={{ transformBox: 'fill-box', transformOrigin: 'left' }} />
          <rect x={219} y={89} width={78} height={1} fill="#93c5fd" className="bar-grow" style={{ transformBox: 'fill-box', transformOrigin: 'left' }} />
        </g>
      )}
      {/* weekly digest card */}
      <Rects
        r={[
          [335, 57, 46, 64, O],
          [336, 58, 44, 62, '#fffaf0'],
          [336, 58, 44, 10, done ? '#3f9a58' : '#cbd5e1'],
          [340, 74, 34, 2, '#cbd5e1'],
          [340, 80, 28, 2, '#cbd5e1'],
          [340, 86, 32, 2, '#cbd5e1'],
          [340, 98, 18, 10, done ? '#dbeafe' : '#f1f5f9'],
          [362, 100, 12, 6, done ? '#34d399' : '#e2e8f0'],
        ]}
      />
      <EdisonBulb x={180} y={28} />
      <EdisonBulb x={350} y={22} delay={0.9} />
      <Monstera x={104} y={180} />
      <MayaSprite x={156} y={194} mood={mood} working={working} />
      {done && (
        <Sparkles
          pts={[
            [300, 84, 0],
            [318, 100, 400, '#93c5fd'],
            [176, 100, 700],
          ]}
        />
      )}
    </g>
  );
}

/* ================================================================== ALEX ================================================================== */
const rnd = seeded(42);
const SKYLINE = Array.from({ length: 22 }, (_, i) => {
  const w = 10 + Math.floor(rnd() * 14);
  const x = -40 + i * 22 + Math.floor(rnd() * 6);
  const top = 58 + Math.floor(rnd() * 40);
  const windows = [];
  for (let yy = top + 4; yy < 110; yy += 5) {
    for (let xx = x + 2; xx < x + w - 2; xx += 4) if (rnd() > 0.62) windows.push([xx, yy, rnd() > 0.7 ? '#7fe7ff' : '#ffd27a', rnd() > 0.85]);
  }
  return { x, w, top, shade: i % 2 ? '#15123a' : '#0f0d2a', windows };
});
const STARS = Array.from({ length: 34 }, () => [Math.floor(rnd() * 420) - 10, 8 + Math.floor(rnd() * 50), rnd() * 4]);

function Skyline({ x0, x1, y0, y1 }) {
  const inside = (x, w) => x + w > x0 && x < x1;
  return (
    <g>
      <Rects
        r={[
          [x0, y0, x1 - x0, 30, '#0f0c2e'],
          [x0, y0 + 30, x1 - x0, 28, '#1a1448'],
          [x0, y0 + 58, x1 - x0, 20, '#2a1d63'],
          [x0, y0 + 78, x1 - x0, y1 - y0 - 78, '#3d2474'],
        ]}
      />
      {STARS.filter(([x]) => x > x0 && x < x1).map(([x, y, d], i) => (
        <rect key={i} className="star-twinkle" x={x} y={y0 + y - 8} width={1} height={1} fill="#ffffff" style={{ animationDelay: `${d}s` }} />
      ))}
      {SKYLINE.filter((b) => inside(b.x, b.w)).map((b, i) => (
        <g key={i}>
          <rect x={Math.max(b.x, x0)} y={b.top} width={Math.min(b.x + b.w, x1) - Math.max(b.x, x0)} height={y1 - b.top} fill={b.shade} />
          {b.windows
            .filter(([x]) => x > x0 && x < x1 - 1)
            .map(([x, y, c, tw], j) => (
              <rect key={j} className={tw ? 'star-twinkle' : undefined} x={x} y={y} width={2} height={2} fill={c} opacity={0.85} />
            ))}
        </g>
      ))}
      {/* neon tower */}
      {x0 < 190 && x1 > 214 && (
        <g>
          <Rects r={[[196, 34, 16, y1 - 34, '#0b0920'], [203, 24, 2, 10, '#475569']]} />
          <rect className="led-blink" x={203} y={22} width={2} height={2} fill="#f87171" />
          <rect className="neon-flicker" x={198} y={44} width={12} height={22} fill="#ff4fd8" opacity={0.85} />
          <rect className="neon-flicker" x={194} y={40} width={20} height={30} fill="#ff4fd8" opacity={0.15} style={{ animationDelay: '0.3s' }} />
          <rect x={199} y={74} width={10} height={3} fill="#22d3ee" opacity={0.9} />
        </g>
      )}
    </g>
  );
}

function CodeLines({ x, y, w, rows }) {
  const palette = ['#c792ea', '#89ddff', '#c3e88d', '#f78c6c', '#546e7a', '#ffcb6b'];
  const r2 = seeded(x * 7 + y);
  const out = [];
  for (let i = 0; i < rows; i += 1) {
    let cx = x + (Math.floor(r2() * 3) * 3);
    const end = x + w - 2;
    while (cx < end) {
      const len = 3 + Math.floor(r2() * 9);
      if (cx + len > end) break;
      out.push([cx, y + i * 4, len, 2, palette[Math.floor(r2() * palette.length)]]);
      cx += len + 2;
    }
  }
  return <Rects r={out} />;
}

/** Scene 1 — wide: midnight workstation. */
export function AlexStudioScene({ mood, done, working }) {
  return (
    <g>
      <rect x={-60} y={0} width={520} height={200} fill="#1b1838" />
      <rect x={300} y={20} width={160} height={130} fill="url(#ap-panel)" />
      <Rects r={[[18, 12, 284, 102, O]]} />
      <Skyline x0={20} x1={300} y0={14} y1={112} />
      <Rects r={[[112, 14, 3, 98, '#0d0b1e'], [206, 14, 3, 98, '#0d0b1e'], [18, 112, 284, 4, '#2a2650'], [18, 112, 284, 1, '#3d3870']]} />
      {/* desk lamp */}
      <polygon points="330,118 346,118 372,151 300,151" fill="#ffcf7a" opacity="0.12" />
      <Rects r={[[352, 146, 14, 4, '#3a3550'], [357, 122, 2, 24, '#5a5480'], [338, 112, 18, 7, O], [339, 113, 16, 5, '#e0a63a'], [339, 113, 16, 1, '#ffd27a']]} />
      {/* desk */}
      <Rects r={[[188, 149, 204, 7, O], [189, 150, 202, 5, '#3a3550'], [189, 150, 202, 1, '#5a5480'], [196, 156, 4, 46, '#2a2645'], [380, 156, 4, 46, '#2a2645']]} />
      {/* monitors */}
      <Rects
        r={[
          [205, 101, 68, 46, O],
          [206, 102, 66, 44, '#1f1c38'],
          [209, 105, 60, 38, '#0f1426'],
          [236, 146, 6, 4, '#2a2645'],
          [228, 148, 22, 2, '#2a2645'],
          [277, 101, 68, 46, O],
          [278, 102, 66, 44, '#1f1c38'],
          [281, 105, 60, 38, done ? '#1d3fa8' : '#0f1426'],
          [308, 146, 6, 4, '#2a2645'],
          [300, 148, 22, 2, '#2a2645'],
        ]}
      />
      <CodeLines x={212} y={108} w={56} rows={8} />
      {done ? (
        <Rects r={[[285, 110, 40, 3, '#ffffff'], [285, 117, 30, 2, '#bfdbfe'], [285, 122, 34, 2, '#bfdbfe'], [285, 127, 24, 2, '#bfdbfe'], [327, 130, 9, 9, '#34d399'], [329, 134, 2, 2, '#ffffff'], [331, 135, 2, 2, '#ffffff'], [333, 132, 2, 3, '#ffffff']]} />
      ) : (
        <Rects
          r={[
            [284, 108, 30, 2, '#4ade80'],
            [284, 112, 22, 2, '#f87171'],
            [284, 116, 36, 2, '#4ade80'],
            ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [286 + i * 6, 138 - (4 + ((i * 7) % 13)), 4, 4 + ((i * 7) % 13), '#22d3ee']),
          ]}
        />
      )}
      <rect x={205} y={101} width={140} height={46} fill="#38bdf8" opacity={0.05} className="anime-shimmer" />
      {/* keyboard + RGB underglow, mug */}
      <Rects r={[[239, 145, 62, 5, O], [240, 146, 60, 3, '#2a2840'], [242, 146, 56, 1, '#3a3858'], [306, 146, 7, 3, '#2a2840']]} />
      <rect className="rgb-cycle" x={240} y={149} width={60} height={1} fill="#22d3ee" />
      <Rects r={[[322, 139, 10, 11, O], [323, 140, 8, 9, '#e8e6f0'], [331, 142, 3, 4, '#e8e6f0'], [324, 140, 6, 1, '#5b3a24']]} />
      <Steam x={325} y={130} />
      <rect x={-60} y={184} width={520} height={41} fill="url(#ap-darkfloor)" /><rect x={-60} y={184} width={520} height={1} fill="#2e2a50" />
      <Rects r={[[220, 170, 40, 3, '#22d3ee', { opacity: 0.25 }], [214, 176, 60, 2, '#0e0c20']]} />
      <AlexSprite x={160} y={192} mood={mood} working={working} />
      {done && (
        <Sparkles
          pts={[
            [320, 96, 0, '#93c5fd'],
            [340, 108, 400],
            [176, 98, 700, '#86efac'],
          ]}
        />
      )}
    </g>
  );
}

/** Scene 2 — close-up: ultrawide monitor running the 3-agent AI Council (UI panel is an HTML overlay). */
export function AlexCouncilCloseScene({ mood, working }) {
  const diff = [];
  for (let i = 0; i < 22; i += 1) {
    const kind = [0, 1, 0, 2, 0, 0, 1, 0, 2, 0, 0, 0, 1, 0, 2, 0, 0, 1, 0, 0, 2, 0][i];
    const color = kind === 0 ? '#4ade80' : kind === 1 ? '#f87171' : '#64748b';
    diff.push([96, 34 + i * 6, 6, 2, '#334155'], [106, 34 + i * 6, 20 + ((i * 13) % 60), 2, color]);
  }
  return (
    <g>
      <rect x={-60} y={0} width={520} height={225} fill="#0d0b1e" />
      <rect x={-60} y={0} width={140} height={225} fill="url(#ap-panel)" opacity={0.6} />
      <Rects
        r={[
          [82, 18, 316, 166, O],
          [84, 20, 312, 162, '#1a1830'],
          [84, 20, 312, 1, '#2e2a50'],
          [90, 26, 300, 150, '#0b1020'],
          [90, 26, 4, 150, '#101830'],
          [386, 26, 4, 150, '#101830'],
          ...diff,
          [196, 30, 188, 8, '#151a2e'],
          [200, 32, 4, 4, '#f87171'],
          [206, 32, 4, 4, '#fbbf24'],
          [212, 32, 4, 4, '#4ade80'],
          [370, 176, 4, 2, '#22d3ee'],
          [226, 184, 28, 20, '#2a2645'],
          [200, 202, 80, 6, '#2a2645'],
          [120, 205, 240, 20, O],
          [121, 206, 238, 19, '#1e1c30'],
        ]}
      />
      <rect x={90} y={26} width={300} height={150} fill="#38bdf8" opacity={0.04} className="anime-shimmer" />
      <Rects r={Array.from({ length: 36 }, (_, i) => [125 + (i % 18) * 13, 209 + Math.floor(i / 18) * 7, 11, 5, '#2c2a44'])} />
      <rect className="rgb-cycle" x={121} y={224} width={238} height={1} fill="#a78bfa" />
      {/* typing hands */}
      <g className={working ? 'anime-work' : 'anime-type'}>
        <Rects r={[[180, 196, 26, 14, O], [181, 197, 24, 12, '#2a4fb8'], [186, 206, 16, 10, '#f0c9a4'], [186, 206, 16, 2, '#f8dcc0']]} />
      </g>
      <g className={working ? 'anime-work' : 'anime-type'} style={{ animationDelay: '0.16s' }}>
        <Rects r={[[270, 196, 26, 14, O], [271, 197, 24, 12, '#2a4fb8'], [274, 206, 16, 10, '#f0c9a4'], [274, 206, 16, 2, '#f8dcc0']]} />
      </g>
      <AlexPortrait x={64} y={234} mood={mood} working={working} />
    </g>
  );
}

/** Scene 3 — mid-shot: server rack + braided cable to Maya's phone; packet zips on git push. */
export function AlexServerScene({ mood, done, working }) {
  const braid = [];
  for (let x = 262; x < 288; x += 2) braid.push([x, 59, 2, 2, (x / 2) % 2 ? '#22d3ee' : '#0e7490']);
  for (let y = 61; y < 92; y += 2) braid.push([287, y, 2, 2, (y / 2) % 2 ? '#22d3ee' : '#0e7490']);
  return (
    <g>
      <rect x={-60} y={0} width={520} height={200} fill="#16142e" />
      <rect x={-60} y={20} width={180} height={150} fill="url(#ap-panel)" />
      <rect x={-60} y={184} width={520} height={41} fill="url(#ap-darkfloor)" /><rect x={-60} y={184} width={520} height={1} fill="#2e2a50" />
      {/* rack */}
      <Rects
        r={[
          [209, 14, 54, 192, O],
          [211, 16, 50, 188, '#1d1b33'],
          [211, 16, 4, 188, '#2c2a48'],
          [257, 16, 4, 188, '#14122a'],
          ...Array.from({ length: 8 }, (_, i) => [
            [217, 22 + i * 22, 38, 18, '#25233f'],
            [217, 22 + i * 22, 38, 1, '#34315a'],
            [234, 27 + i * 22, 18, 1, '#1a1830'],
            [234, 30 + i * 22, 18, 1, '#1a1830'],
            [234, 33 + i * 22, 18, 1, '#1a1830'],
          ]).flat(),
        ]}
      />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i}>
          <rect className="led-blink" x={220} y={27 + i * 22} width={3} height={2} fill="#4ade80" style={{ animationDelay: `${i * 0.15}s` }} />
          <rect className="led-blink" x={225} y={27 + i * 22} width={3} height={2} fill="#10b981" style={{ animationDelay: `${0.3 + i * 0.15}s` }} />
          <rect className="led-blink" x={220} y={32 + i * 22} width={3} height={2} fill="#fbbf24" style={{ animationDelay: `${0.6 + i * 0.12}s` }} />
        </g>
      ))}
      <Rects r={braid} />
      {/* Maya's phone */}
      <Rects
        r={[
          [278, 91, 22, 36, O],
          [279, 92, 20, 34, '#2b2a40'],
          [281, 95, 16, 26, done ? '#10b981' : '#1f2a44'],
          [285, 98, 8, 8, '#7a3e22'],
          [287, 100, 4, 5, '#d4935f'],
          ...(done ? [[283, 112, 2, 2, '#ffffff'], [285, 114, 2, 2, '#ffffff'], [287, 112, 2, 2, '#ffffff'], [289, 110, 2, 2, '#ffffff'], [291, 108, 2, 2, '#ffffff']] : [[283, 110, 12, 2, '#334155'], [283, 114, 8, 2, '#334155']]),
          [286, 122, 6, 2, '#475569'],
        ]}
      />
      {done && <rect x={276} y={89} width={26} height={40} fill="#34d399" opacity={0.18} className="bulb-flicker" />}
      <Rects r={[[150, 196, 50, 4, '#0e0c20'], [80, 180, 30, 20, O], [81, 181, 28, 19, '#25233f'], [85, 186, 4, 2, '#4ade80']]} />
      <AlexSprite x={170} y={214} mood={mood} working={working} />
      {done && (
        <g className="packet-zip" style={{ '--up': '0px', '--dx': '25px', '--dy': '33px' }}>
          <rect x={258} y={56} width={8} height={8} fill="#22d3ee" opacity={0.35} />
          <rect x={260} y={58} width={4} height={4} fill="#cffafe" />
        </g>
      )}
    </g>
  );
}

/** Scene 4 — close-up: DevBrief ticket board (the request ticket itself is an HTML overlay). */
export function AlexTicketBoardScene({ done }) {
  const card = (x, y, c, d) => [
    [x - 1, y - 1, 82, 24, O],
    [x, y, 80, 22, c],
    [x, y, 80, 2, d],
    [x + 4, y + 7, 40, 2, '#1f1a33'],
    [x + 4, y + 13, 28, 2, '#1f1a33', { opacity: 0.5 }],
  ];
  return (
    <g>
      <rect x={-60} y={0} width={520} height={225} fill="#0d0b1e" />
      <rect x={-60} y={0} width={520} height={225} fill="url(#ap-panel)" opacity={0.35} />
      <Rects
        r={[
          [108, 22, 234, 184, O],
          [110, 24, 230, 180, '#1b1a33'],
          [110, 24, 230, 14, '#12112a'],
          [116, 29, 4, 4, '#f87171'],
          [122, 29, 4, 4, '#fbbf24'],
          [128, 29, 4, 4, '#4ade80'],
          [150, 30, 40, 2, '#3b3866'],
          [120, 46, 92, 150, '#141329'],
          [222, 46, 110, 150, '#141329'],
          [126, 50, 40, 2, '#4b4880'],
          [228, 50, 40, 2, '#4b4880'],
          ...card(126, 58, '#f59e0b', '#fcd34d'),
          ...card(126, 164, '#a78bfa', '#c4b5fd'),
          [268, 54, 2, 140, '#3b3866'],
          [263, 66, 12, 12, O],
          [264, 67, 10, 10, '#64748b'],
          [263, 112, 12, 12, O],
          [264, 113, 10, 10, done ? '#10b981' : '#22d3ee'],
          [263, 158, 12, 12, O],
          [264, 159, 10, 10, '#64748b'],
          [280, 70, 30, 2, '#4b4880'],
          [280, 162, 26, 2, '#4b4880'],
        ]}
      />
      {done ? (
        <g className="lock-pop">
          <Rects r={[[260, 108, 18, 20, '#34d399', { opacity: 0.25 }], [281, 108, 12, 2, O], [281, 108, 2, 8, O], [291, 108, 2, 8, O], [279, 114, 16, 12, O], [280, 115, 14, 10, '#fbbf24'], [280, 115, 14, 2, '#fde68a'], [286, 118, 2, 4, '#78350f']]} />
        </g>
      ) : (
        <rect className="bulb-flicker" x={262} y={111} width={14} height={14} fill="#22d3ee" opacity={0.25} />
      )}
    </g>
  );
}
