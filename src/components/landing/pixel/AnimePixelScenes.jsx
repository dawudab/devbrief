import { MayaSprite, MayaPortrait, AlexSprite, AlexPortrait, AlexBackPortrait } from '@/components/landing/pixel/AnimePixelCharacters';
import { roadmapBoard, digestCard, heroPhone, councilMonitor, alexBackPos, splitPos } from '@/components/landing/pixel/sceneLayout';

/**
 * High-detail anime pixel-art environments for the landing story, following the 8-panel storyboard. Grid: 400 × 225
 * (backgrounds extend to x −60…460 so the mobile focal shift never shows an edge). Wide stages show roughly y 24–200;
 * phones (`narrow`) show the full height but only ~150 units of width, so close-ups re-arrange themselves when narrow.
 * Every scene receives `mood` ('thought' | 'speech'), `done`, `working` and `narrow`.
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
function PendantLamp({ x, y, delay = 0 }) {
  return (
    <g>
      <rect x={x} y={-30} width={1} height={y + 30} fill="#2a1d18" />
      <g className="bulb-flicker" style={{ animationDelay: `${delay}s` }}>
        <polygon points={`${x - 8},${y + 8} ${x + 9},${y + 8} ${x + 26},${y + 60} ${x - 25},${y + 60}`} fill="#ffd98a" opacity={0.1} />
        <rect x={x - 6} y={y + 6} width={13} height={5} fill="#ffe7a8" opacity={0.5} />
      </g>
      <Rects r={[[x - 7, y, 15, 7, O], [x - 6, y + 1, 13, 5, '#3a4048'], [x - 6, y + 1, 13, 1, '#5a626e'], [x - 2, y + 6, 5, 2, '#fff2c0']]} />
    </g>
  );
}

function EdisonBulb({ x, y, delay = 0 }) {
  return (
    <g>
      <rect x={x} y={-30} width={1} height={y + 30} fill="#2a1d18" />
      <g className="bulb-flicker" style={{ animationDelay: `${delay}s` }}>
        <rect x={x - 10} y={y - 3} width={21} height={18} fill="#ffcf7a" opacity={0.07} />
        <rect x={x - 6} y={y} width={13} height={12} fill="#ffcf7a" opacity={0.12} />
      </g>
      <Rects r={[[x - 1, y, 3, 2, '#5d4a2e'], [x - 2, y + 2, 5, 5, O], [x - 1, y + 2, 3, 4, '#ffd27a'], [x, y + 3, 1, 2, '#fff6d6']]} />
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
      <Rects r={[[x - 1, y + 1, 2, 2, c], [x + 1, y + 3, 2, 2, c], [x + 3, y + 1, 2, 2, c], [x + 5, y - 1, 2, 2, c], [x + 7, y - 3, 2, 2, c]]} />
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

function BarStool({ x, y }) {
  return <Rects r={[[x - 11, y, 22, 5, O], [x - 10, y + 1, 20, 3, '#8a5530'], [x - 10, y + 1, 20, 1, '#b07848'], [x - 2, y + 5, 4, 30, '#3a2a20'], [x - 8, y + 22, 16, 2, '#3a2a20']]} />;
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

/** Scene 1 — wide establishing shot: Maya behind the café counter, staring at her laptop. */
export function MayaCafeScene({ mood, working }) {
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
          [150, 74, 20, 1, '#93c5fd'],
        ]}
      />
      {/* cup shelf */}
      <Rects
        r={[
          [268, 74, 96, 4, '#5e371f'],
          [268, 74, 96, 1, '#a0663c'],
          [274, 64, 10, 10, '#f1e8d6'],
          [284, 67, 3, 4, '#f1e8d6'],
          [292, 64, 10, 10, '#f1e8d6'],
          [302, 67, 3, 4, '#f1e8d6'],
          [312, 60, 10, 14, '#c9d6de'],
          [326, 56, 12, 18, '#2f7a45'],
          [327, 54, 10, 3, '#3f9a58'],
          [344, 62, 14, 12, '#d6c7a8'],
        ]}
      />
      <PendantLamp x={122} y={30} />
      <PendantLamp x={330} y={24} delay={1.2} />
      <EdisonBulb x={238} y={30} delay={0.7} />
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
          [223, 142, 7, 7, '#fffaf0'],
          [244, 142, 7, 7, '#fffaf0'],
          [224, 143, 5, 2, '#7a4a2a'],
          [245, 143, 5, 2, '#7a4a2a'],
          [232, 119, 9, 9, O],
          [233, 120, 7, 7, '#f6efe0'],
          [236, 121, 1, 3, '#dc2626'],
          [237, 123, 2, 1, '#dc2626'],
        ]}
      />
      <Steam x={225} y={133} />
      <Steam x={246} y={133} />
      {/* curved pastry case */}
      <Rects
        r={[
          [279, 115, 84, 37, O],
          [280, 116, 82, 35, '#cfe9ee'],
          [280, 116, 82, 2, '#ffffff'],
          [280, 132, 82, 2, '#9fc6cf'],
          [284, 124, 12, 6, '#e0a24a'],
          [285, 123, 10, 2, '#f0bc6a'],
          [300, 124, 12, 6, '#d08f3a'],
          [318, 124, 10, 6, '#7a3e22'],
          [334, 124, 14, 6, '#e0a24a'],
          [286, 140, 10, 7, '#f4d3a0'],
          [304, 140, 12, 7, '#e8b5c8'],
          [322, 140, 10, 7, '#e0a24a'],
          [336, 140, 14, 7, '#c06d40'],
          [290, 118, 1, 30, '#ffffff', { opacity: 0.6 }],
        ]}
      />
      <MayaSprite x={200} y={186} mood={mood} working={working} />
      {/* counter + laptop (screen glows while DevBrief works) */}
      <Rects
        r={[
          [-60, 150, 520, 6, O],
          [-60, 151, 520, 4, '#5e371f'],
          [-60, 151, 520, 1, '#a0663c'],
          [165, 146, 32, 4, O],
          [166, 147, 30, 2, '#9aa3b0'],
          [169, 127, 26, 21, O],
          [170, 128, 24, 19, '#c9ced6'],
          [172, 130, 20, 15, working ? '#2563eb' : '#0f1426'],
          [174, 132, 8, 1, '#c792ea'],
          [176, 135, 12, 1, '#89ddff'],
          [176, 138, 9, 1, '#f78c6c'],
          [174, 141, 14, 1, '#c3e88d'],
          [118, 140, 10, 11, O],
          [119, 141, 8, 9, '#fffaf0'],
          [119, 144, 8, 3, '#b5835a'],
          [131, 136, 14, 15, O],
          [132, 137, 12, 13, '#c9a476'],
          [135, 141, 6, 4, '#7a3e22'],
        ]}
      />
      <rect x={-60} y={156} width={520} height={60} fill="url(#ap-wood)" />
      <Rects r={[[100, 156, 2, 60, '#5e371f'], [180, 156, 2, 60, '#5e371f'], [260, 156, 2, 60, '#5e371f'], [340, 156, 2, 60, '#5e371f'], [-60, 214, 520, 11, '#3e2414']]} />
      <BarStool x={150} y={182} />
      <BarStool x={252} y={182} />
      <Rects r={[[96, 136, 14, 14, O], [97, 140, 12, 10, '#e8dcc6'], [98, 132, 4, 8, '#3f9a58'], [103, 130, 4, 10, '#2f7a45'], [100, 128, 3, 5, '#4fb36a']]} />
    </g>
  );
}

/** Scene 2 — dramatic foreground close-up: Maya smiling, holding her phone (HTML DevBrief summary) toward the viewer. */
export function MayaPhoneCloseScene({ mood, working }) {
  const bokeh = [
    [30, 40, 14, '#ffcf7a', 0.25],
    [80, 120, 10, '#ffd9a0', 0.2],
    [330, 50, 16, '#ffe6b0', 0.25],
    [380, 130, 12, '#f59e0b', 0.2],
    [120, 30, 8, '#fff1c8', 0.3],
    [300, 110, 6, '#fde68a', 0.35],
    [10, 160, 18, '#f59e0b', 0.16],
    [360, 190, 10, '#fef3c7', 0.2],
  ];
  const p = heroPhone;
  const sc = p.screen;
  return (
    <g>
      <Rects
        r={[
          [-60, 0, 520, 60, '#e88a5c'],
          [-60, 60, 520, 50, '#ef9a66'],
          [-60, 110, 520, 50, '#f4ae74'],
          [-60, 160, 520, 65, '#f7c286'],
        ]}
      />
      {bokeh.map(([x, y, r, c, o], i) => (
        <circle key={i} className="bulb-flicker" cx={x} cy={y} r={r} fill={c} opacity={o} style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
      {/* motion "aha" lines */}
      <Rects r={[[206, 58, 8, 2, '#fff7e0'], [212, 50, 2, 6, '#fff7e0'], [200, 70, 6, 2, '#fff7e0']]} />
      <MayaPortrait x={262} y={242} mood={mood} working={working} free />
      {/* foreground phone + hand */}
      <g>
        <Rects
          r={[
            [p.x, p.y, p.w, p.h, O],
            [p.x + 2, p.y + 2, p.w - 4, p.h - 4, '#3a4a66'],
            [p.x + 2, p.y + 2, 2, p.h - 4, '#5a6e94'],
            [sc.x - 1, sc.y - 1, sc.w + 2, sc.h + 2, '#0f172a'],
            [sc.x, sc.y, sc.w, sc.h, '#eef7ff'],
            [sc.x, sc.y, sc.w, 3, '#cfe6ff'],
            [p.x + 26, p.y + 6, 10, 2, '#0f172a'],
          ]}
        />
        <rect x={sc.x} y={sc.y} width={sc.w} height={sc.h} fill="#7fd0ff" opacity={0.1} className="bulb-flicker" />
        <Rects
          r={[
            [p.x - 6, 150, 10, 9, O],
            [p.x - 5, 151, 9, 7, '#f0c2a0'],
            [p.x - 6, 162, 10, 9, O],
            [p.x - 5, 163, 9, 7, '#f0c2a0'],
            [p.x - 6, 174, 10, 9, O],
            [p.x - 5, 175, 9, 7, '#e3ad8a'],
            [p.x - 6, 186, 10, 9, O],
            [p.x - 5, 187, 9, 7, '#e3ad8a'],
            [p.x - 14, 196, 26, 30, O],
            [p.x - 13, 197, 24, 28, '#d39577'],
            [p.x + p.w - 6, 178, 12, 26, O],
            [p.x + p.w - 5, 179, 10, 24, '#f0c2a0'],
            [p.x + p.w - 5, 179, 10, 2, '#fad8bd'],
          ]}
        />
      </g>
      <Sparkles
        pts={[
          [p.x + p.w + 12, 112, 0],
          [p.x - 10, 120, 500, '#ffffff'],
        ]}
      />
    </g>
  );
}

/** Scene 3 — mid-shot: pickup counter, Maya tapping her phone beside glowing action pills (HTML). */
export function MayaPickupScene({ mood, done, working }) {
  const cup = (x, y, sleeve) => [
    [x - 1, y - 1, 12, 19, O],
    [x, y, 10, 17, '#fffaf0'],
    [x, y + 6, 10, 6, sleeve],
    [x + 2, y + 8, 6, 2, '#fffaf0'],
    [x - 1, y - 3, 12, 3, '#e5e7eb'],
  ];
  const jar = (x, y, c) => [
    [x - 1, y - 1, 12, 15, O],
    [x, y, 10, 13, '#e8eef0'],
    [x + 1, y + 4, 8, 8, c],
    [x, y - 3, 10, 3, '#5e371f'],
  ];
  return (
    <g>
      <Rects r={[[-60, 0, 520, 110, '#f1d9b0'], [-60, 0, 520, 6, '#d9b88a'], [-60, 108, 520, 3, '#5e371f']]} />
      <rect x={-60} y={111} width={520} height={114} fill="url(#ap-wood)" />
      <polygon points="-20,0 70,0 210,225 90,225" fill="#ffe2a0" opacity="0.14" />
      <DustMotes motes={[[40, 50, 0], [70, 90, 1.5], [100, 130, 3], [130, 160, 2.2], [60, 120, 4]]} />
      {/* jar shelf */}
      <Rects
        r={[
          [236, 58, 120, 4, '#5e371f'],
          [236, 58, 120, 1, '#a0663c'],
          ...jar(244, 44, '#7a2e2a'),
          ...jar(262, 44, '#b84a3a'),
          ...jar(280, 44, '#8a9a4a'),
          ...jar(298, 44, '#c07a3e'),
          ...jar(316, 44, '#5a7a3a'),
          [236, 92, 120, 4, '#5e371f'],
          [236, 92, 120, 1, '#a0663c'],
          ...cup(250, 74, '#b5835a'),
          ...cup(266, 74, '#2e6a45'),
          ...cup(282, 74, '#c06d40'),
        ]}
      />
      <PendantLamp x={150} y={22} />
      <PendantLamp x={300} y={10} delay={0.8} />
      <Pothos x={20} y={0} len={60} />
      {/* pastry + pickup counter */}
      <Rects
        r={[
          [186, 149, 190, 7, O],
          [187, 150, 188, 5, '#5e371f'],
          [187, 150, 188, 1, '#a0663c'],
          [250, 118, 100, 32, O],
          [251, 119, 98, 30, '#cfe9ee'],
          [251, 119, 98, 2, '#ffffff'],
          [256, 130, 14, 6, '#e0a24a'],
          [274, 130, 14, 6, '#d08f3a'],
          [292, 130, 14, 6, '#7a3e22'],
          [310, 130, 14, 6, '#e0a24a'],
          [328, 130, 14, 6, '#f4d3a0'],
          [256, 141, 86, 2, '#9fc6cf'],
          ...cup(352, 132, '#2e6a45'),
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
            [140, 118, 300],
            [198, 92, 600, '#3b82f6'],
          ]}
        />
      )}
    </g>
  );
}

/** Scene 4 — wide + wall board: café roadmap & weekly digest (labels are HTML overlays). */
export function MayaRoadmapScene({ mood, done, working, narrow }) {
  const b = roadmapBoard(narrow);
  const barX = b.x + 9;
  const barW = b.w - 18;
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
      {/* framed roadmap board */}
      <Rects
        r={[
          [b.x, b.y, b.w, b.h, O],
          [b.x + 1, b.y + 1, b.w - 2, b.h - 2, '#7a4a2a'],
          [b.x + 1, b.y + 1, b.w - 2, 2, '#a0663c'],
          [b.x + 6, b.y + 6, b.w - 12, b.h - 12, '#fbf5e6'],
          [b.x + 6, b.y + 6, b.w - 12, 13, '#2e6a45'],
          [barX - 1, b.y + 37, barW + 2, 9, O],
          [barX, b.y + 38, barW, 7, '#e5dccb'],
          // timeline below the bar
          [barX + 2, b.y + 56, 2, 30, '#94a3b8'],
          [barX, b.y + 54, 6, 6, '#22c55e'],
          [barX, b.y + 68, 6, 6, '#f97316'],
          [barX, b.y + 82, 6, 6, '#94a3b8'],
          [barX + 10, b.y + 56, 36, 2, '#cbd5e1'],
          [barX + 10, b.y + 70, 30, 2, '#cbd5e1'],
          [barX + 10, b.y + 84, 26, 2, '#cbd5e1'],
          [b.x + 4, b.y + 4, 3, 3, '#dc2626'],
          [b.x + b.w - 7, b.y + 4, 3, 3, '#dc2626'],
        ]}
      />
      {done ? (
        <g>
          <rect x={barX - 2} y={b.y + 35} width={barW + 4} height={13} fill="#4ade80" opacity={0.25} className="bulb-flicker" />
          <rect x={barX} y={b.y + 38} width={Math.round(barW * 0.85)} height={7} fill="#22c55e" className="bar-grow" style={{ transformBox: 'fill-box', transformOrigin: 'left' }} />
          <rect x={barX} y={b.y + 38} width={Math.round(barW * 0.85)} height={1} fill="#86efac" className="bar-grow" style={{ transformBox: 'fill-box', transformOrigin: 'left' }} />
        </g>
      ) : (
        <rect x={barX} y={b.y + 38} width={Math.round(barW * 0.85)} height={7} fill="#94a3b8" opacity={0.55} />
      )}
      {/* weekly digest card (pinned) */}
      {!narrow && (
        <Rects
          r={[
            [digestCard.x, digestCard.y, digestCard.w, digestCard.h, O],
            [digestCard.x + 1, digestCard.y + 1, digestCard.w - 2, digestCard.h - 2, '#fffaf0'],
            [digestCard.x + 1, digestCard.y + 1, digestCard.w - 2, 14, done ? '#d1fae5' : '#f1f5f9'],
            [digestCard.x + 5, digestCard.y + 22, 34, 2, '#cbd5e1'],
            [digestCard.x + 5, digestCard.y + 28, 28, 2, '#cbd5e1'],
            [digestCard.x + 5, digestCard.y + 34, 32, 2, '#cbd5e1'],
            [digestCard.x + 5, digestCard.y + 44, 18, 10, done ? '#dbeafe' : '#f1f5f9'],
            [digestCard.x + 27, digestCard.y + 46, 12, 6, done ? '#34d399' : '#e2e8f0'],
            [digestCard.x + 20, digestCard.y - 2, 6, 4, '#dc2626'],
          ]}
        />
      )}
      <PendantLamp x={180} y={14} />
      <EdisonBulb x={352} y={20} delay={0.9} />
      <Monstera x={104} y={180} />
      <MayaSprite x={narrow ? 150 : 156} y={194} mood={mood} working={working} />
      {done && (
        <Sparkles
          pts={[
            [barX + barW - 6, b.y + 30, 0],
            [b.x + b.w + 4, b.y + 56, 400, '#86efac'],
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
    let cx = x + Math.floor(r2() * 3) * 3;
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

function Keyboard({ x, y, w, keys = 14, rgb = '#22d3ee' }) {
  const cols = keys;
  const kw = Math.floor((w - 4) / cols);
  const r = [
    [x, y, w, 12, O],
    [x + 1, y + 1, w - 2, 10, '#22202f'],
  ];
  for (let row = 0; row < 3; row += 1) for (let c = 0; c < cols - (row === 2 ? 3 : 0); c += 1) r.push([x + 2 + c * kw + (row === 2 ? kw : 0), y + 2 + row * 3, kw - 1, 2, '#3a3852']);
  r.push([x + 2 + kw * 3, y + 8, kw * 6, 2, '#3a3852']);
  return (
    <g>
      <Rects r={r} />
      <rect className="rgb-cycle" x={x + 1} y={y + 11} width={w - 2} height={1} fill={rgb} />
    </g>
  );
}

/** Scene 1 — wide establishing shot: Alex at his desk, chin on hand, midnight skyline + dual monitors. */
export function AlexStudioScene({ mood, done, working }) {
  return (
    <g>
      <rect x={-60} y={0} width={520} height={200} fill="#1b1838" />
      <rect x={300} y={20} width={160} height={130} fill="url(#ap-panel)" />
      <Rects r={[[18, 12, 284, 102, O]]} />
      <Skyline x0={20} x1={300} y0={14} y1={112} />
      <Rects r={[[112, 14, 3, 98, '#0d0b1e'], [206, 14, 3, 98, '#0d0b1e'], [18, 112, 284, 4, '#2a2650'], [18, 112, 284, 1, '#3d3870']]} />
      {/* potted plant on the sill */}
      <Rects r={[[40, 98, 12, 14, O], [41, 102, 10, 10, '#7a4a3a'], [42, 90, 3, 10, '#2f7a45'], [46, 88, 3, 12, '#3f9a58']]} />
      {/* desk lamp */}
      <polygon points="330,118 346,118 372,151 300,151" fill="#ffcf7a" opacity="0.12" />
      <Rects r={[[352, 146, 14, 4, '#3a3550'], [357, 122, 2, 24, '#5a5480'], [338, 112, 18, 7, O], [339, 113, 16, 5, '#e0a63a'], [339, 113, 16, 1, '#ffd27a']]} />
      {/* gaming chair back */}
      <Rects r={[[140, 104, 40, 50, O], [141, 105, 38, 48, '#2a2645'], [143, 107, 34, 6, '#3b3866'], [158, 113, 4, 40, '#1f1c38']]} />
      {/* monitors on the desk */}
      <Rects
        r={[
          [205, 101, 68, 46, O],
          [206, 102, 66, 44, '#1f1c38'],
          [209, 105, 60, 38, '#0f1426'],
          [236, 146, 6, 4, '#2a2645'],
          [277, 101, 68, 46, O],
          [278, 102, 66, 44, '#1f1c38'],
          [281, 105, 60, 38, working || done ? '#1d3fa8' : '#0f1426'],
          [308, 146, 6, 4, '#2a2645'],
        ]}
      />
      <CodeLines x={212} y={108} w={56} rows={8} />
      {working || done ? (
        <Rects r={[[285, 110, 40, 3, '#ffffff'], [285, 117, 30, 2, '#bfdbfe'], [285, 122, 34, 2, '#bfdbfe'], [285, 127, 24, 2, '#bfdbfe']]} />
      ) : (
        <CodeLines x={284} y={108} w={54} rows={8} />
      )}
      <rect x={205} y={101} width={140} height={46} fill="#38bdf8" opacity={0.05} className="anime-shimmer" />
      <AlexSprite x={160} y={192} mood={mood} working={working} />
      {/* desk in front of him (he's seated) */}
      <Rects r={[[100, 149, 292, 7, O], [101, 150, 290, 5, '#3a3550'], [101, 150, 290, 1, '#5a5480'], [110, 156, 4, 46, '#2a2645'], [380, 156, 4, 46, '#2a2645']]} />
      <Keyboard x={176} y={140} w={52} keys={12} />
      <Rects r={[[236, 144, 8, 6, O], [237, 145, 6, 4, '#3a3852']]} />
      <Rects r={[[322, 139, 10, 11, O], [323, 140, 8, 9, '#e8e6f0'], [331, 142, 3, 4, '#e8e6f0'], [324, 140, 6, 1, '#5b3a24']]} />
      <Steam x={325} y={130} />
      <rect x={-60} y={184} width={520} height={41} fill="url(#ap-darkfloor)" />
      <rect x={-60} y={184} width={520} height={1} fill="#2e2a50" />
      <Rects r={[[100, 156, 292, 28, '#24203d'], [100, 156, 292, 1, '#0e0c20']]} />
    </g>
  );
}

/** Scene 2 — over-the-shoulder close-up: Alex (seen from behind) facing the monitor running the AI Council (HTML panel). */
export function AlexCouncilCloseScene({ mood, working, narrow }) {
  const m = councilMonitor(narrow);
  const a = alexBackPos(narrow);
  return (
    <g>
      <Rects r={[[-60, 0, 520, 225, '#2a1f5a'], [-60, 0, 520, 60, '#211a4a'], [-60, 160, 520, 65, '#352a6e']]} />
      <rect x={300} y={0} width={160} height={180} fill="url(#ap-panel)" opacity={0.7} />
      {/* speaker */}
      <Rects r={[[m.x + m.w + 8, 120, 22, 44, O], [m.x + m.w + 9, 121, 20, 42, '#22202f'], [m.x + m.w + 13, 128, 12, 12, '#3a3852'], [m.x + m.w + 15, 146, 8, 8, '#3a3852']]} />
      {/* monitor */}
      <Rects
        r={[
          [m.x, m.y, m.w, m.h, O],
          [m.x + 2, m.y + 2, m.w - 4, m.h - 4, '#1a1830'],
          [m.x + 6, m.y + 6, m.w - 12, m.h - 18, '#e8f1ff'],
          [m.x + 6, m.y + 6, m.w - 12, 7, '#cdd9ee'],
          [m.x + 9, m.y + 8, 3, 3, '#f87171'],
          [m.x + 14, m.y + 8, 3, 3, '#fbbf24'],
          [m.x + 19, m.y + 8, 3, 3, '#4ade80'],
          [m.x + m.w / 2 - 6, m.y + m.h, 12, 14, '#2a2645'],
          [m.x + m.w / 2 - 22, m.y + m.h + 12, 44, 4, '#2a2645'],
        ]}
      />
      <rect x={m.x + 6} y={m.y + 6} width={m.w - 12} height={m.h - 18} fill="#a5d8ff" opacity={0.06} className="anime-shimmer" />
      <Keyboard x={m.x + m.w / 2 - 40} y={208} w={80} keys={16} rgb="#a78bfa" />
      <AlexBackPortrait x={a.x} y={a.y} mood={mood} working={working} scale={a.scale} />
    </g>
  );
}

/** Scene 3 — dynamic angle: Alex typing on a glowing mechanical keyboard, server racks pulsing behind him. */
export function AlexServerScene({ mood, done, working }) {
  const rack = (x) => (
    <g key={x}>
      <Rects
        r={[
          [x, 14, 54, 176, O],
          [x + 2, 16, 50, 172, '#1d1b33'],
          [x + 2, 16, 4, 172, '#2c2a48'],
          ...Array.from({ length: 8 }, (_, i) => [
            [x + 8, 22 + i * 20, 38, 16, '#25233f'],
            [x + 8, 22 + i * 20, 38, 1, '#34315a'],
            [x + 25, 27 + i * 20, 18, 1, '#1a1830'],
            [x + 25, 30 + i * 20, 18, 1, '#1a1830'],
          ]).flat(),
        ]}
      />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i}>
          <rect className="led-blink" x={x + 11} y={27 + i * 20} width={3} height={2} fill="#4ade80" style={{ animationDelay: `${(i + x) * 0.13}s` }} />
          <rect className="led-blink" x={x + 16} y={27 + i * 20} width={3} height={2} fill="#22d3ee" style={{ animationDelay: `${0.3 + i * 0.15}s` }} />
          <rect className="led-blink" x={x + 11} y={31 + i * 20} width={3} height={2} fill="#10b981" style={{ animationDelay: `${0.6 + i * 0.12}s` }} />
        </g>
      ))}
    </g>
  );
  // ECG-style webhook pulse (pixel steps), revealed left→right when the push fires.
  const wave = [];
  const shape = [0, 0, 0, -2, 0, 3, -10, 12, -4, 0, 0, 0, -2, 0, 0];
  for (let i = 0; i < 52; i += 1) wave.push([214 + i * 2, 130 + (shape[i % shape.length] || 0), 2, 2, '#5eead4']);
  return (
    <g>
      <rect x={-60} y={0} width={520} height={200} fill="#16142e" />
      <rect x={-60} y={20} width={180} height={150} fill="url(#ap-panel)" />
      {/* gaming chair */}
      <Rects r={[[118, 70, 104, 130, O], [120, 72, 100, 126, '#22203a'], [124, 76, 92, 8, '#2f2c52']]} />
      {rack(250)}
      {rack(312)}
      {/* side monitor edge */}
      <Rects r={[[372, 60, 40, 120, O], [374, 62, 36, 116, '#0f1426'], [376, 66, 30, 2, '#22d3ee', { opacity: 0.4 }]]} />
      <rect x={-60} y={184} width={520} height={41} fill="url(#ap-darkfloor)" />
      <AlexPortrait x={160} y={226} mood={mood} working={working} free />
      {/* desk + glowing mechanical keyboard + typing hands (kept above the action button) */}
      <Rects r={[[40, 172, 380, 60, O], [41, 173, 378, 58, '#2e2a48'], [41, 173, 378, 1, '#4a4570']]} />
      <rect x={96} y={160} width={140} height={16} fill="#22d3ee" opacity={0.18} className="anime-shimmer" />
      <Keyboard x={100} y={162} w={130} keys={24} />
      <g className={working ? 'anime-work' : 'anime-type'}>
        <Rects r={[[118, 152, 24, 14, O], [119, 153, 22, 12, '#383e4d'], [124, 162, 16, 8, '#f0c9a4'], [124, 162, 16, 1, '#f8dcc0']]} />
      </g>
      <g className={working ? 'anime-work' : 'anime-type'} style={{ animationDelay: '0.16s' }}>
        <Rects r={[[180, 152, 24, 14, O], [181, 153, 22, 12, '#383e4d'], [182, 162, 16, 8, '#f0c9a4'], [182, 162, 16, 1, '#f8dcc0']]} />
      </g>
      {done && (
        <g>
          <rect x={196} y={163} width={10} height={4} fill="#5eead4" className="bulb-flicker" />
          <g className="wave-sweep">
            <Rects r={wave} />
          </g>
          <g className="packet-zip" style={{ '--up': '0px', '--dx': '104px', '--dy': '-30px' }}>
            <rect x={198} y={156} width={10} height={10} fill="#22d3ee" opacity={0.35} />
            <rect x={201} y={159} width={4} height={4} fill="#cffafe" />
          </g>
        </g>
      )}
    </g>
  );
}

/** Scene 4 — split-screen finale: Maya in her sunlit café (left), Alex in his studio (right), DevBrief banner between. */
export function AlexSplitFinaleScene({ narrow }) {
  const p = splitPos(narrow);
  const cut = narrow ? [212, 188] : [224, 176];
  return (
    <g>
      {/* café half */}
      <rect x={-60} y={0} width={520} height={225} fill="url(#ap-brick)" />
      <CafeWindow x={narrow ? 128 : 20} y={30} w={56} h={70} />
      <polygon points={`${narrow ? 128 : 20},30 ${narrow ? 184 : 76},30 ${narrow ? 230 : 170},225 ${narrow ? 150 : 70},225`} fill="#ffe2a0" opacity="0.16" />
      <PendantLamp x={narrow ? 150 : 70} y={12} />
      <PendantLamp x={narrow ? 186 : 160} y={20} delay={0.6} />
      <rect x={-60} y={180} width={520} height={45} fill="url(#ap-wood)" />
      {/* studio half (diagonal cut) */}
      <polygon points={`${cut[0]},0 460,0 460,225 ${cut[1]},225`} fill="#1b1838" />
      <g clipPath="url(#ap-split-clip)">
        <Skyline x0={narrow ? 220 : 250} x1={narrow ? 300 : 380} y0={16} y1={100} />
        <rect x={-60} y={184} width={520} height={41} fill="url(#ap-darkfloor)" />
      </g>
      <clipPath id="ap-split-clip">
        <polygon points={`${cut[0]},0 460,0 460,225 ${cut[1]},225`} />
      </clipPath>
      <polygon points={`${cut[0] - 3},0 ${cut[0] + 3},0 ${cut[1] + 3},225 ${cut[1] - 3},225`} fill="#fffaf0" />
      <polygon points={`${cut[0] - 1},0 ${cut[0] + 1},0 ${cut[1] + 1},225 ${cut[1] - 1},225`} fill={O} />
      <MayaPortrait x={p.maya.x} y={p.maya.y} mood="speech" scale={p.maya.scale} />
      <AlexPortrait x={p.alex.x} y={p.alex.y} mood="speech" scale={p.alex.scale} />
      <Sparkles
        pts={[
          [200, 70, 0],
          [narrow ? 180 : 170, 40, 500, '#ffffff'],
          [narrow ? 222 : 236, 52, 900, '#86efac'],
        ]}
      />
    </g>
  );
}
