import { MayaMid, MayaPortrait, AlexMid, AlexPortrait, AlexBack } from '@/components/landing/pixel/AnimePixelCharacters';
import { heroPhone, actionPills, roadmapBoard, digestCard, councilMonitor, finaleBanner } from '@/components/landing/pixel/sceneLayout';

/**
 * Cutscene-grade anime pixel environments, one per storyboard panel, on a 400 × 160 world (see sceneLayout.js).
 * Lighting is part of the world: the café is always golden hour and the studio always midnight, whatever the page
 * theme. Characters are integer pixel matrices placed on top of these layers. Every scene receives `mood`
 * ('thought' | 'speech'), `done` and `working`.
 */
const O = '#161326';
const BX = -320; // backdrop extents
const BW = 1600;
const BY = -100;

function Rects({ r }) {
  return r.map(([x, y, w, h, fill, extra], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={fill} {...extra} />);
}

/** Full-width horizontal band of the backdrop. */
function Band({ y0, y1, fill }) {
  return <rect x={BX} y={y0} width={BW} height={y1 - y0} fill={fill} />;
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
      <clipPath id="ap-split-clip">
        <polygon points="251,-100 1280,-100 1280,260 169,260" />
      </clipPath>
    </defs>
  );
}

/* ------------------------------------------------------------------ shared props ------------------------------------------------------------------ */
function PendantLamp({ x, y, delay = 0 }) {
  return (
    <g>
      <rect x={x} y={BY} width={1} height={y - BY} fill="#2a1d18" />
      <g className="bulb-flicker" style={{ animationDelay: `${delay}s` }}>
        <polygon points={`${x - 8},${y + 8} ${x + 9},${y + 8} ${x + 28},${y + 64} ${x - 27},${y + 64}`} fill="#ffd98a" opacity={0.1} />
        <rect x={x - 6} y={y + 6} width={13} height={5} fill="#ffe7a8" opacity={0.5} />
      </g>
      <Rects r={[[x - 7, y, 15, 7, O], [x - 6, y + 1, 13, 5, '#3a4048'], [x - 6, y + 1, 13, 1, '#5a626e'], [x - 2, y + 6, 5, 2, '#fff2c0']]} />
    </g>
  );
}

function EdisonBulb({ x, y, delay = 0 }) {
  return (
    <g>
      <rect x={x} y={BY} width={1} height={y - BY} fill="#2a1d18" />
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

/** A few grey "text" lines drawn inside a pixel screen (the readable text is an HTML overlay where space allows). */
function ScreenLines({ x, y, w, rows, gap = 6, color = '#94a3b8' }) {
  return <Rects r={Array.from({ length: rows }, (_, i) => [x, y + i * gap, Math.round(w * (i % 3 === 2 ? 0.6 : i % 2 ? 0.85 : 1)), 2, color])} />;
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
        [x + w * 0.55, y + h * 0.16, 12, 12, '#fff2c8'],
        [x + w * 0.55 - 4, y + h * 0.16 - 4, 20, 20, '#fff2c8', { opacity: 0.35 }],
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
  return <Rects r={[[x - 11, y, 22, 5, O], [x - 10, y + 1, 20, 3, '#8a5530'], [x - 10, y + 1, 20, 1, '#b07848'], [x - 2, y + 5, 4, 40, '#3a2a20'], [x - 8, y + 22, 16, 2, '#3a2a20']]} />;
}

function EspressoMachine({ x, y }) {
  return (
    <Rects
      r={[
        [x, y, 48, 44, O],
        [x + 1, y + 3, 46, 6, '#c79a3c'],
        [x + 1, y + 3, 46, 1, '#e8c06a'],
        [x + 3, y + 9, 42, 34, '#c9ced6'],
        [x + 3, y + 9, 4, 34, '#eef1f5'],
        [x + 39, y + 9, 6, 34, '#8c939e'],
        [x + 9, y + 25, 9, 5, '#3a3f48'],
        [x + 30, y + 25, 9, 5, '#3a3f48'],
        [x + 10, y + 35, 7, 7, '#fffaf0'],
        [x + 31, y + 35, 7, 7, '#fffaf0'],
        [x + 11, y + 36, 5, 2, '#7a4a2a'],
        [x + 32, y + 36, 5, 2, '#7a4a2a'],
        [x + 19, y + 12, 9, 9, O],
        [x + 20, y + 13, 7, 7, '#f6efe0'],
        [x + 23, y + 14, 1, 3, '#dc2626'],
        [x + 24, y + 16, 2, 1, '#dc2626'],
      ]}
    />
  );
}

function PastryCase({ x, y, w = 84 }) {
  const items = ['#e0a24a', '#d08f3a', '#7a3e22', '#e0a24a', '#f4d3a0', '#e8b5c8', '#c06d40'];
  const r = [
    [x, y, w, 38, O],
    [x + 1, y + 1, w - 2, 36, '#cfe9ee'],
    [x + 1, y + 1, w - 2, 2, '#ffffff'],
    [x + 1, y + 18, w - 2, 2, '#9fc6cf'],
    [x + 10, y + 3, 1, 32, '#ffffff', { opacity: 0.6 }],
  ];
  for (let i = 0; i * 16 + 6 < w - 12; i += 1) {
    r.push([x + 5 + i * 16, y + 10, 12, 6, items[i % items.length]], [x + 6 + i * 16, y + 9, 10, 2, '#f8d9a8']);
    r.push([x + 5 + i * 16, y + 27, 12, 7, items[(i + 3) % items.length]]);
  }
  return <Rects r={r} />;
}

function Cup({ x, y, sleeve }) {
  return <Rects r={[[x - 1, y - 1, 12, 19, O], [x, y, 10, 17, '#fffaf0'], [x, y + 6, 10, 6, sleeve], [x + 2, y + 8, 6, 2, '#fffaf0'], [x - 1, y - 3, 12, 3, '#e5e7eb']]} />;
}

/* ================================================================== MAYA ================================================================== */
/** Scene 1 — wide establishing shot: Maya behind the café counter, puzzled at her laptop. */
export function MayaCafeScene({ mood, working }) {
  return (
    <g>
      <rect x={BX} y={BY} width={BW} height={214} fill="url(#ap-brick)" />
      <CafeWindow x={20} y={14} w={70} h={74} />
      <polygon points="20,14 90,14 236,160 108,160" fill="#ffe2a0" opacity="0.16" />
      <polygon points="44,14 66,14 170,160 126,160" fill="#fff1c8" opacity="0.12" />
      <DustMotes motes={[[52, 40, 0], [70, 72, 1.2], [100, 104, 2.4], [86, 52, 3.1], [124, 128, 0.6], [140, 92, 4], [62, 112, 2], [112, 64, 5]]} />
      {/* chalkboard menu */}
      <Rects
        r={[
          [140, 10, 60, 48, O],
          [141, 11, 58, 46, '#6b4428'],
          [145, 15, 50, 38, '#233029'],
          [149, 19, 20, 2, '#f8fafc'],
          [149, 25, 28, 1, '#e5e7eb'],
          [149, 30, 22, 1, '#e5e7eb'],
          [149, 35, 26, 1, '#e5e7eb'],
          [149, 40, 18, 1, '#e5e7eb'],
          [183, 25, 7, 1, '#fde047'],
          [183, 30, 7, 1, '#fde047'],
          [183, 35, 7, 1, '#fde047'],
          [178, 42, 10, 7, '#f9a8d4'],
          [149, 47, 18, 1, '#93c5fd'],
        ]}
      />
      {/* cup shelf */}
      <Rects
        r={[
          [296, 50, 84, 4, '#5e371f'],
          [296, 50, 84, 1, '#a0663c'],
          [302, 40, 10, 10, '#f1e8d6'],
          [312, 43, 3, 4, '#f1e8d6'],
          [320, 40, 10, 10, '#f1e8d6'],
          [330, 43, 3, 4, '#f1e8d6'],
          [340, 36, 10, 14, '#c9d6de'],
          [354, 32, 12, 18, '#2f7a45'],
          [355, 30, 10, 3, '#3f9a58'],
        ]}
      />
      <PendantLamp x={118} y={-2} />
      <PendantLamp x={334} y={-6} delay={1.2} />
      <EdisonBulb x={242} y={2} delay={0.7} />
      <EspressoMachine x={226} y={69} />
      <Steam x={236} y={92} />
      <Steam x={257} y={92} />
      <PastryCase x={282} y={75} w={84} />
      <MayaMid x={196} y={136} mood={mood} working={working} />
      {/* counter + laptop (its screen lights up while DevBrief works) */}
      <Rects
        r={[
          [BX, 112, BW, 6, O],
          [BX, 113, BW, 4, '#5e371f'],
          [BX, 113, BW, 1, '#a0663c'],
          [140, 108, 32, 4, O],
          [141, 109, 30, 2, '#9aa3b0'],
          [144, 89, 26, 20, O],
          [145, 90, 24, 18, '#c9ced6'],
          [147, 92, 20, 14, working ? '#2563eb' : '#0f1426'],
          [149, 94, 8, 1, '#c792ea'],
          [151, 97, 12, 1, '#89ddff'],
          [151, 100, 9, 1, '#f78c6c'],
          [149, 103, 14, 1, '#c3e88d'],
          [94, 102, 10, 11, O],
          [95, 103, 8, 9, '#fffaf0'],
          [95, 106, 8, 3, '#b5835a'],
          [107, 98, 14, 15, O],
          [108, 99, 12, 13, '#c9a476'],
          [111, 103, 6, 4, '#7a3e22'],
          [72, 98, 14, 14, O],
          [73, 102, 12, 10, '#e8dcc6'],
          [74, 94, 4, 8, '#3f9a58'],
          [79, 92, 4, 10, '#2f7a45'],
        ]}
      />
      <rect x={BX} y={118} width={BW} height={142} fill="url(#ap-wood)" />
      <Rects r={[[100, 118, 2, 142, '#5e371f'], [180, 118, 2, 142, '#5e371f'], [260, 118, 2, 142, '#5e371f'], [340, 118, 2, 142, '#5e371f']]} />
      <BarStool x={150} y={136} />
      <BarStool x={258} y={136} />
    </g>
  );
}

/** Scene 2 — dramatic foreground close-up: Maya smiling, holding her phone toward the viewer against café bokeh. */
export function MayaPhoneCloseScene({ mood, working }) {
  const bokeh = [
    [40, 28, 12, '#ffcf7a', 0.25],
    [86, 98, 9, '#ffd9a0', 0.2],
    [360, 26, 14, '#ffe6b0', 0.25],
    [384, 104, 10, '#f59e0b', 0.2],
    [150, 16, 7, '#fff1c8', 0.3],
    [340, 84, 6, '#fde68a', 0.35],
    [12, 136, 16, '#f59e0b', 0.16],
    [374, 148, 9, '#fef3c7', 0.2],
  ];
  const p = heroPhone;
  const sc = p.screen;
  return (
    <g>
      <Band y0={BY} y1={20} fill="#e88a5c" />
      <Band y0={20} y1={60} fill="#ef9a66" />
      <Band y0={60} y1={100} fill="#f4ae74" />
      <Band y0={100} y1={260} fill="#f7c286" />
      {bokeh.map(([x, y, r, c, o], i) => (
        <circle key={i} className="bulb-flicker" cx={x} cy={y} r={r} fill={c} opacity={o} style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
      <Rects r={[[198, 20, 8, 2, '#fff7e0'], [204, 12, 2, 6, '#fff7e0'], [192, 30, 6, 2, '#fff7e0']]} />
      <MayaPortrait x={262} y={164} mood={mood} working={working} free />
      {/* foreground phone + hand */}
      <Rects
        r={[
          [p.x, p.y, p.w, p.h, O],
          [p.x + 2, p.y + 2, p.w - 4, p.h - 4, '#3a4a66'],
          [p.x + 2, p.y + 2, 2, p.h - 4, '#5a6e94'],
          [sc.x - 1, sc.y - 1, sc.w + 2, sc.h + 2, '#0f172a'],
          [sc.x, sc.y, sc.w, sc.h, '#eef7ff'],
          [sc.x, sc.y, sc.w, 3, '#cfe6ff'],
          [p.x + 25, p.y + 6, 10, 2, '#0f172a'],
          [sc.x + 4, sc.y + 8, 22, 3, '#1d4ed8'],
        ]}
      />
      <ScreenLines x={sc.x + 4} y={sc.y + 16} w={sc.w - 8} rows={9} gap={6} color="#64748b" />
      <rect x={sc.x} y={sc.y} width={sc.w} height={sc.h} fill="#7fd0ff" opacity={0.08} className="bulb-flicker" />
      <Rects
        r={[
          [p.x - 6, 80, 10, 9, O],
          [p.x - 5, 81, 9, 7, '#f0c2a0'],
          [p.x - 6, 92, 10, 9, O],
          [p.x - 5, 93, 9, 7, '#f0c2a0'],
          [p.x - 6, 104, 10, 9, O],
          [p.x - 5, 105, 9, 7, '#e3ad8a'],
          [p.x - 6, 116, 10, 9, O],
          [p.x - 5, 117, 9, 7, '#e3ad8a'],
          [p.x - 14, 128, 26, 40, O],
          [p.x - 13, 129, 24, 38, '#d39577'],
          [p.x + p.w - 6, 104, 12, 26, O],
          [p.x + p.w - 5, 105, 10, 24, '#f0c2a0'],
          [p.x + p.w - 5, 105, 10, 2, '#fad8bd'],
        ]}
      />
      <Sparkles
        pts={[
          [p.x + p.w + 12, 40, 0],
          [p.x - 10, 50, 500, '#ffffff'],
        ]}
      />
    </g>
  );
}

/** Scene 3 — three-quarter mid-shot: Maya tapping her phone beside the pickup counter, glowing action badges. */
export function MayaPickupScene({ mood, done, working }) {
  const jar = (x, y, c) => [
    [x - 1, y - 1, 12, 15, O],
    [x, y, 10, 13, '#e8eef0'],
    [x + 1, y + 4, 8, 8, c],
    [x, y - 3, 10, 3, '#5e371f'],
  ];
  return (
    <g>
      <Band y0={BY} y1={88} fill="#f1d9b0" />
      <Band y0={88} y1={91} fill="#5e371f" />
      <rect x={BX} y={91} width={BW} height={169} fill="url(#ap-wood)" />
      <polygon points="-30,-20 60,-20 200,160 80,160" fill="#ffe2a0" opacity="0.14" />
      <DustMotes motes={[[40, 30, 0], [66, 70, 1.5], [96, 110, 3], [124, 140, 2.2], [56, 100, 4]]} />
      {/* jar + cup shelves */}
      <Rects
        r={[
          [230, 24, 136, 4, '#5e371f'],
          [230, 24, 136, 1, '#a0663c'],
          ...jar(238, 10, '#7a2e2a'),
          ...jar(256, 10, '#b84a3a'),
          ...jar(274, 10, '#8a9a4a'),
          ...jar(292, 10, '#c07a3e'),
          ...jar(310, 10, '#5a7a3a'),
          ...jar(328, 10, '#7a2e2a'),
        ]}
      />
      <PendantLamp x={176} y={-14} />
      <PendantLamp x={354} y={-20} delay={0.8} />
      <Pothos x={18} y={-30} len={70} />
      {/* glowing action badges (readable labels are drawn over them on wide screens) */}
      {actionPills.map((b, i) => (
        <g key={i}>
          <rect x={b.x - 3} y={b.y - 3} width={b.w + 6} height={b.h + 6} fill={done ? '#86efac' : '#fde047'} opacity={0.3} className="bulb-flicker" style={{ animationDelay: `${i * 0.5}s` }} />
          <Rects r={[[b.x, b.y, b.w, b.h, done ? '#166534' : '#92400e'], [b.x + 1, b.y + 1, b.w - 2, b.h - 2, done ? '#dcfce7' : '#fef3c7'], [b.x + 6, b.y + 6, b.w - 16, 3, done ? '#22c55e' : '#d97706']]} />
        </g>
      ))}
      {/* pickup counter with pastry case + cups */}
      <PastryCase x={250} y={80} w={92} />
      <Cup x={350} y={96} sleeve="#2e6a45" />
      <Rects r={[[196, 112, 190, 7, O], [197, 113, 188, 5, '#5e371f'], [197, 113, 188, 1, '#a0663c']]} />
      <rect x={198} y={119} width={188} height={141} fill="url(#ap-wood)" />
      <Rects r={[[198, 119, 188, 3, '#3e2414', { opacity: 0.5 }], [196, 119, 2, 141, O]]} />
      <Monstera x={56} y={148} />
      <MayaMid x={140} y={168} mood={mood} working={working} scale={2} />
      {done && (
        <PixelChecks
          pts={[
            [186, 92, 0],
            [104, 70, 300],
            [196, 40, 600, '#3b82f6'],
          ]}
        />
      )}
    </g>
  );
}

/** Scene 4 — wide + wall board: framed café roadmap (85% bar) and weekly digest beside potted plants. */
export function MayaRoadmapScene({ mood, done, working }) {
  const b = roadmapBoard;
  const barX = b.x + 9;
  const barW = b.w - 18;
  const d = digestCard;
  return (
    <g>
      <rect x={BX} y={BY} width={BW} height={212} fill="url(#ap-brick)" />
      <Band y0={112} y1={140} fill="#6e4126" />
      <Band y0={112} y1={114} fill="#3e2414" />
      <rect x={BX} y={140} width={BW} height={120} fill="url(#ap-tiles)" />
      <Band y0={139} y1={140} fill={O} />
      <CafeWindow x={14} y={10} w={52} h={64} />
      <polygon points="14,10 66,10 170,140 80,140" fill="#ffe2a0" opacity="0.14" />
      <DustMotes motes={[[40, 40, 0], [70, 80, 1.6], [96, 118, 3.2], [116, 96, 2]]} />
      {/* framed roadmap board */}
      <Rects
        r={[
          [b.x, b.y, b.w, b.h, O],
          [b.x + 1, b.y + 1, b.w - 2, b.h - 2, '#7a4a2a'],
          [b.x + 1, b.y + 1, b.w - 2, 2, '#a0663c'],
          [b.x + 6, b.y + 6, b.w - 12, b.h - 12, '#fbf5e6'],
          [b.x + 6, b.y + 6, b.w - 12, 13, '#2e6a45'],
          [barX + 2, b.y + 25, 50, 2, '#94a3b8'],
          [barX - 1, b.y + 35, barW + 2, 10, O],
          [barX, b.y + 36, barW, 8, '#e5dccb'],
          [barX + 2, b.y + 56, 2, 28, '#94a3b8'],
          [barX, b.y + 53, 6, 6, '#22c55e'],
          [barX, b.y + 66, 6, 6, '#f97316'],
          [barX, b.y + 79, 6, 6, '#94a3b8'],
          [barX + 10, b.y + 55, 40, 2, '#cbd5e1'],
          [barX + 10, b.y + 68, 32, 2, '#cbd5e1'],
          [barX + 10, b.y + 81, 28, 2, '#cbd5e1'],
          [b.x + 4, b.y + 4, 3, 3, '#dc2626'],
          [b.x + b.w - 7, b.y + 4, 3, 3, '#dc2626'],
        ]}
      />
      {done ? (
        <g>
          <rect x={barX - 2} y={b.y + 33} width={barW + 4} height={14} fill="#4ade80" opacity={0.25} className="bulb-flicker" />
          <rect x={barX} y={b.y + 36} width={Math.round(barW * 0.85)} height={8} fill="#22c55e" className="bar-grow" style={{ transformBox: 'fill-box', transformOrigin: 'left' }} />
          <rect x={barX} y={b.y + 36} width={Math.round(barW * 0.85)} height={1} fill="#86efac" className="bar-grow" style={{ transformBox: 'fill-box', transformOrigin: 'left' }} />
        </g>
      ) : (
        <rect x={barX} y={b.y + 36} width={Math.round(barW * 0.85)} height={8} fill="#94a3b8" opacity={0.55} />
      )}
      {/* pinned weekly digest */}
      <Rects
        r={[
          [d.x, d.y, d.w, d.h, O],
          [d.x + 1, d.y + 1, d.w - 2, d.h - 2, '#fffaf0'],
          [d.x + 1, d.y + 1, d.w - 2, 13, done ? '#d1fae5' : '#f1f5f9'],
          [d.x + 5, d.y + 20, 36, 2, '#cbd5e1'],
          [d.x + 5, d.y + 26, 30, 2, '#cbd5e1'],
          [d.x + 5, d.y + 32, 34, 2, '#cbd5e1'],
          [d.x + 5, d.y + 42, 18, 10, done ? '#dbeafe' : '#f1f5f9'],
          [d.x + 27, d.y + 44, 14, 6, done ? '#34d399' : '#e2e8f0'],
          [d.x + 21, d.y - 2, 6, 4, '#dc2626'],
        ]}
      />
      <PendantLamp x={150} y={-12} />
      <EdisonBulb x={356} y={-4} delay={0.9} />
      <Monstera x={46} y={140} />
      <Monstera x={378} y={140} />
      <MayaMid x={128} y={168} mood={mood} working={working} scale={2} />
      {done && (
        <Sparkles
          pts={[
            [barX + barW - 8, b.y + 28, 0],
            [d.x + d.w + 4, d.y + 30, 400, '#86efac'],
            [170, 40, 700],
          ]}
        />
      )}
    </g>
  );
}

/* ================================================================== ALEX ================================================================== */
function makeSkyline(seed, top, bottom) {
  const r = seeded(seed);
  const buildings = Array.from({ length: 30 }, (_, i) => {
    const w = 10 + Math.floor(r() * 14);
    const x = -40 + i * 22 + Math.floor(r() * 6);
    const y = top + Math.floor(r() * (bottom - top) * 0.55);
    const windows = [];
    for (let yy = y + 4; yy < bottom - 2; yy += 5) {
      for (let xx = x + 2; xx < x + w - 2; xx += 4) if (r() > 0.62) windows.push([xx, yy, r() > 0.7 ? '#7fe7ff' : '#ffd27a', r() > 0.85]);
    }
    return { x, w, y, shade: i % 2 ? '#15123a' : '#0f0d2a', windows };
  });
  const stars = Array.from({ length: 40 }, () => [Math.floor(r() * 520) - 40, Math.floor(r() * (top - 2)), r() * 4]);
  return { buildings, stars };
}
const CITY = makeSkyline(42, 30, 84);

/** Starry midnight skyline clipped to a window opening [x0, x1] × [y0, y1]. */
function Skyline({ x0, x1, y0, y1, neonX = null }) {
  const inside = (x, w) => x + w > x0 && x < x1;
  return (
    <g>
      <Rects
        r={[
          [x0, y0, x1 - x0, 18, '#0f0c2e'],
          [x0, y0 + 18, x1 - x0, 20, '#1a1448'],
          [x0, y0 + 38, x1 - x0, 16, '#2a1d63'],
          [x0, y0 + 54, x1 - x0, y1 - y0 - 54, '#3d2474'],
        ]}
      />
      {CITY.stars
        .filter(([x, y]) => x > x0 && x < x1 && y + y0 < y1)
        .map(([x, y, d], i) => (
          <rect key={i} className="star-twinkle" x={x} y={y0 + y} width={1} height={1} fill="#ffffff" style={{ animationDelay: `${d}s` }} />
        ))}
      {CITY.buildings
        .filter((b) => inside(b.x, b.w))
        .map((b, i) => (
          <g key={i}>
            <rect x={Math.max(b.x, x0)} y={b.y} width={Math.min(b.x + b.w, x1) - Math.max(b.x, x0)} height={y1 - b.y} fill={b.shade} />
            {b.windows
              .filter(([x]) => x > x0 && x < x1 - 1)
              .map(([x, y, c, tw], j) => (
                <rect key={j} className={tw ? 'star-twinkle' : undefined} x={x} y={y} width={2} height={2} fill={c} opacity={0.85} />
              ))}
          </g>
        ))}
      {neonX != null && (
        <g>
          <Rects r={[[neonX, y0 + 14, 16, y1 - y0 - 14, '#0b0920'], [neonX + 7, y0 + 6, 2, 8, '#475569']]} />
          <rect className="led-blink" x={neonX + 7} y={y0 + 4} width={2} height={2} fill="#f87171" />
          <rect className="neon-flicker" x={neonX + 2} y={y0 + 20} width={12} height={20} fill="#ff4fd8" opacity={0.85} />
          <rect className="neon-flicker" x={neonX - 2} y={y0 + 16} width={20} height={28} fill="#ff4fd8" opacity={0.15} style={{ animationDelay: '0.3s' }} />
          <rect x={neonX + 3} y={y0 + 48} width={10} height={3} fill="#22d3ee" opacity={0.9} />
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
  const kw = Math.floor((w - 4) / keys);
  const r = [
    [x, y, w, 12, O],
    [x + 1, y + 1, w - 2, 10, '#22202f'],
  ];
  for (let row = 0; row < 3; row += 1) for (let c = 0; c < keys - (row === 2 ? 3 : 0); c += 1) r.push([x + 2 + c * kw + (row === 2 ? kw : 0), y + 2 + row * 3, kw - 1, 2, '#3a3852']);
  r.push([x + 2 + kw * 3, y + 8, kw * 6, 2, '#3a3852']);
  return (
    <g>
      <Rects r={r} />
      <rect className="rgb-cycle" x={x + 1} y={y + 11} width={w - 2} height={1} fill={rgb} />
    </g>
  );
}

function Monitor({ x, y, w, h, on, children }) {
  return (
    <g>
      <Rects r={[[x, y, w, h, O], [x + 1, y + 1, w - 2, h - 2, '#1f1c38'], [x + 3, y + 3, w - 6, h - 6, on ? '#1d3fa8' : '#0f1426'], [x + w / 2 - 3, y + h, 6, 6, '#2a2645']]} />
      {children}
    </g>
  );
}

/** Scene 1 — wide establishing shot: midnight dev studio, Alex thinking at his desk before dual monitors. */
export function AlexStudioScene({ mood, done, working }) {
  const lit = working || done;
  return (
    <g>
      <Band y0={BY} y1={260} fill="#1b1838" />
      <rect x={300} y={BY} width={980} height={212} fill="url(#ap-panel)" />
      <Rects r={[[8, 2, 294, 86, O]]} />
      <Skyline x0={10} x1={300} y0={4} y1={86} neonX={210} />
      <Rects r={[[104, 4, 3, 82, '#0d0b1e'], [204, 4, 3, 82, '#0d0b1e'], [8, 86, 294, 4, '#2a2650'], [8, 86, 294, 1, '#3d3870']]} />
      <Rects r={[[30, 74, 12, 12, O], [31, 77, 10, 9, '#7a4a3a'], [32, 66, 3, 10, '#2f7a45'], [36, 64, 3, 12, '#3f9a58']]} />
      {/* desk lamp */}
      <polygon points="344,86 360,86 386,112 316,112" fill="#ffcf7a" opacity="0.12" />
      <Rects r={[[364, 108, 14, 4, '#3a3550'], [369, 86, 2, 22, '#5a5480'], [350, 80, 18, 7, O], [351, 81, 16, 5, '#e0a63a'], [351, 81, 16, 1, '#ffd27a']]} />
      {/* gaming chair back */}
      <Rects r={[[128, 74, 44, 46, O], [129, 75, 42, 44, '#2a2645'], [131, 77, 38, 6, '#3b3866'], [148, 83, 4, 36, '#1f1c38']]} />
      <Monitor x={190} y={58} w={66} h={46} on={false}>
        <CodeLines x={196} y={64} w={56} rows={9} />
      </Monitor>
      <Monitor x={262} y={58} w={66} h={46} on={lit}>
        {lit ? <Rects r={[[270, 66, 40, 3, '#ffffff'], [270, 73, 30, 2, '#bfdbfe'], [270, 78, 34, 2, '#bfdbfe'], [270, 83, 24, 2, '#bfdbfe']]} /> : <CodeLines x={268} y={64} w={56} rows={9} />}
      </Monitor>
      <rect x={190} y={58} width={138} height={46} fill="#38bdf8" opacity={0.05} className="anime-shimmer" />
      <AlexMid x={150} y={136} mood={mood} working={working} />
      {/* desk in front of him */}
      <Rects r={[[96, 111, 296, 7, O], [97, 112, 294, 5, '#3a3550'], [97, 112, 294, 1, '#5a5480'], [97, 118, 294, 32, '#24203d'], [97, 118, 294, 1, '#0e0c20'], [104, 150, 4, 110, '#2a2645'], [380, 150, 4, 110, '#2a2645']]} />
      <Keyboard x={166} y={100} w={52} keys={12} />
      <Rects r={[[226, 104, 8, 6, O], [227, 105, 6, 4, '#3a3852']]} />
      <Rects r={[[300, 99, 10, 12, O], [301, 100, 8, 10, '#e8e6f0'], [309, 102, 3, 4, '#e8e6f0'], [302, 100, 6, 1, '#5b3a24']]} />
      <Steam x={303} y={90} />
      <rect x={BX} y={150} width={BW} height={110} fill="url(#ap-darkfloor)" />
      <Band y0={150} y1={151} fill="#2e2a50" />
    </g>
  );
}

/** Scene 2 — over-the-shoulder close-up: Alex (glasses in profile) facing the monitor running the 3-agent AI Council. */
export function AlexCouncilCloseScene({ mood, working }) {
  const m = councilMonitor;
  const sc = m.screen;
  return (
    <g>
      <Band y0={BY} y1={30} fill="#211a4a" />
      <Band y0={30} y1={120} fill="#2a1f5a" />
      <Band y0={120} y1={260} fill="#352a6e" />
      <rect x={300} y={BY} width={980} height={260} fill="url(#ap-panel)" opacity={0.7} />
      <Rects r={[[m.x, m.y, m.w, m.h, O], [m.x + 2, m.y + 2, m.w - 4, m.h - 4, '#1a1830'], [sc.x, sc.y, sc.w, sc.h, '#e8f1ff'], [sc.x, sc.y, sc.w, 7, '#cdd9ee'], [sc.x + 3, sc.y + 2, 3, 3, '#f87171'], [sc.x + 8, sc.y + 2, 3, 3, '#fbbf24'], [sc.x + 13, sc.y + 2, 3, 3, '#4ade80']]} />
      {/* pixel council UI (the readable version is an HTML overlay on wide screens) */}
      <Rects
        r={[
          [sc.x + 8, sc.y + 14, 70, 4, '#1e293b'],
          [sc.x + 8, sc.y + 26, 36, 11, '#166534'],
          [sc.x + 9, sc.y + 27, 34, 9, '#dcfce7'],
          [sc.x + 48, sc.y + 26, 46, 11, '#166534'],
          [sc.x + 49, sc.y + 27, 44, 9, '#dcfce7'],
          [sc.x + 98, sc.y + 26, 42, 11, '#166534'],
          [sc.x + 99, sc.y + 27, 40, 9, '#dcfce7'],
          [sc.x + 8, sc.y + 44, 44, 11, '#92400e'],
          [sc.x + 9, sc.y + 45, 42, 9, '#fef3c7'],
          [sc.x + 60, sc.y + 44, 40, 11, '#166534'],
          [sc.x + 61, sc.y + 45, 38, 9, '#86efac'],
        ]}
      />
      <ScreenLines x={sc.x + 8} y={sc.y + 66} w={sc.w - 20} rows={5} gap={7} color="#64748b" />
      <rect x={sc.x} y={sc.y} width={sc.w} height={sc.h} fill="#a5d8ff" opacity={0.06} className="anime-shimmer" />
      <Rects r={[[m.x + m.w / 2 - 6, m.y + m.h, 12, 14, '#2a2645'], [m.x + m.w / 2 - 24, m.y + m.h + 12, 48, 4, '#2a2645']]} />
      <Keyboard x={m.x + m.w / 2 - 44} y={150} w={88} keys={18} rgb="#a78bfa" />
      <AlexBack x={290} y={172} mood={mood} working={working} scale={2} />
    </g>
  );
}

/** Scene 3 — dynamic angle: Alex typing on a glowing mechanical keyboard before blinking server racks. */
export function AlexServerScene({ mood, done, working }) {
  const rack = (x) => (
    <g key={x}>
      <Rects
        r={[
          [x, -20, 54, 160, O],
          [x + 2, -18, 50, 156, '#1d1b33'],
          [x + 2, -18, 4, 156, '#2c2a48'],
          ...Array.from({ length: 8 }, (_, i) => [
            [x + 8, -12 + i * 18, 38, 14, '#25233f'],
            [x + 8, -12 + i * 18, 38, 1, '#34315a'],
            [x + 25, -8 + i * 18, 18, 1, '#1a1830'],
            [x + 25, -5 + i * 18, 18, 1, '#1a1830'],
          ]).flat(),
        ]}
      />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i}>
          <rect className="led-blink" x={x + 11} y={-8 + i * 18} width={3} height={2} fill="#4ade80" style={{ animationDelay: `${(i + x) * 0.13}s` }} />
          <rect className="led-blink" x={x + 16} y={-8 + i * 18} width={3} height={2} fill="#22d3ee" style={{ animationDelay: `${0.3 + i * 0.15}s` }} />
          <rect className="led-blink" x={x + 11} y={-4 + i * 18} width={3} height={2} fill="#10b981" style={{ animationDelay: `${0.6 + i * 0.12}s` }} />
        </g>
      ))}
    </g>
  );
  // ECG-style webhook pulse (whole-pixel steps), revealed left→right when the push fires.
  const shape = [0, 0, 0, -2, 0, 3, -10, 12, -4, 0, 0, 0, -2, 0, 0];
  const wave = Array.from({ length: 64 }, (_, i) => [212 + i * 2, 96 + (shape[i % shape.length] || 0), 2, 2, '#5eead4']);
  return (
    <g>
      <Band y0={BY} y1={260} fill="#16142e" />
      <rect x={BX} y={BY} width={420} height={250} fill="url(#ap-panel)" />
      <Rects r={[[84, 20, 132, 140, O], [86, 22, 128, 138, '#22203a'], [90, 26, 120, 8, '#2f2c52']]} />
      {rack(244)}
      {rack(304)}
      <Rects r={[[364, 30, 40, 100, O], [366, 32, 36, 96, '#0f1426'], [368, 36, 30, 2, '#22d3ee', { opacity: 0.4 }]]} />
      <rect x={BX} y={140} width={BW} height={120} fill="url(#ap-darkfloor)" />
      <AlexPortrait x={150} y={170} mood={mood} working={working} free />
      {/* desk + glowing mechanical keyboard + typing hands */}
      <Rects r={[[40, 136, 400, 124, O], [41, 137, 398, 123, '#2e2a48'], [41, 137, 398, 1, '#4a4570']]} />
      <rect x={84} y={124} width={140} height={16} fill="#22d3ee" opacity={0.18} className="anime-shimmer" />
      <Keyboard x={88} y={126} w={132} keys={24} />
      <g className={working ? 'anime-work' : 'anime-type'}>
        <Rects r={[[106, 116, 24, 14, O], [107, 117, 22, 12, '#383e4d'], [112, 126, 16, 8, '#f0c9a4'], [112, 126, 16, 1, '#f8dcc0']]} />
      </g>
      <g className={working ? 'anime-work' : 'anime-type'} style={{ animationDelay: '0.16s' }}>
        <Rects r={[[170, 116, 24, 14, O], [171, 117, 22, 12, '#383e4d'], [172, 126, 16, 8, '#f0c9a4'], [172, 126, 16, 1, '#f8dcc0']]} />
      </g>
      {done && (
        <g>
          <rect x={196} y={127} width={10} height={4} fill="#5eead4" className="bulb-flicker" />
          <g className="wave-sweep">
            <Rects r={wave} />
          </g>
          <g className="packet-zip" style={{ '--up': '0px', '--dx': '120px', '--dy': '-36px' }}>
            <rect x={196} y={120} width={10} height={10} fill="#22d3ee" opacity={0.35} />
            <rect x={199} y={123} width={4} height={4} fill="#cffafe" />
          </g>
        </g>
      )}
    </g>
  );
}

/** Scene 4 — split-screen anime finale: Maya in her sunlit café (left), Alex in his midnight studio (right). */
export function AlexSplitFinaleScene() {
  const bn = finaleBanner;
  return (
    <g>
      {/* café half */}
      <rect x={BX} y={BY} width={BW} height={240} fill="url(#ap-brick)" />
      <rect x={BX} y={140} width={BW} height={120} fill="url(#ap-wood)" />
      <CafeWindow x={24} y={10} w={52} h={64} />
      <polygon points="24,10 76,10 180,160 70,160" fill="#ffe2a0" opacity="0.16" />
      <PendantLamp x={80} y={-10} />
      <PendantLamp x={176} y={-4} delay={0.6} />
      {/* studio half behind a diagonal cut */}
      <polygon points="251,-100 1280,-100 1280,260 169,260" fill="#1b1838" />
      <g clipPath="url(#ap-split-clip)">
        <Skyline x0={170} x1={640} y0={4} y1={84} neonX={392} />
        <Rects r={[[170, 84, 470, 4, '#2a2650'], [170, 84, 470, 1, '#3d3870']]} />
        <rect x={BX} y={140} width={BW} height={120} fill="url(#ap-darkfloor)" />
      </g>
      <MayaPortrait x={134} y={168} mood="speech" scale={2} />
      <AlexPortrait x={290} y={168} mood="speech" scale={2} />
      <polygon points="248,-100 254,-100 172,260 166,260" fill="#fffaf0" />
      <polygon points="250,-100 252,-100 170,260 168,260" fill={O} />
      {/* DevBrief bridge banner (text is HTML on wide screens) */}
      <Rects r={[[bn.x, bn.y, bn.w, bn.h, O], [bn.x + 1, bn.y + 1, bn.w - 2, bn.h - 2, '#fffaf0'], [bn.x + 8, bn.y + 8, 24, 4, '#1d4ed8'], [bn.x + 36, bn.y + 8, bn.w - 48, 4, '#64748b']]} />
      <Sparkles
        pts={[
          [210, 20, 0],
          [176, 50, 500, '#ffffff'],
          [246, 40, 900, '#86efac'],
        ]}
      />
    </g>
  );
}
