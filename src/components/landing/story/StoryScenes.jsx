import { PixelSprite } from '@/components/landing/story/PixelSprite';

/**
 * Pixel-art scenes for the landing story, all on a 320 × 200 grid (rendered with shape-rendering="crispEdges").
 * Focal content sits inside x 90–230 (what a 375px phone shows) and y 60–200 (what wide desktops show).
 * Each scene receives `done` (its DevBrief action fired) and `working` (the action is animating).
 */

/** [x, y, w, h, fill, extraProps?] tuples → rects. */
function Rects({ r }) {
  return r.map(([x, y, w, h, fill, extra], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={fill} {...extra} />);
}

function PixelCheck({ x, y, delay = 0, color = '#22c55e' }) {
  return (
    <g className="pixel-rise" style={{ animationDelay: `${delay}ms` }}>
      <g transform={`translate(${x} ${y}) scale(2)`}>
        <Rects r={[[0, 2, 1, 1, color], [1, 3, 1, 1, color], [2, 2, 1, 1, color], [3, 1, 1, 1, color], [4, 0, 1, 1, color]]} />
      </g>
    </g>
  );
}

function Sparkle({ x, y, delay = 0, color = '#fde047' }) {
  return (
    <g className="pixel-rise" style={{ animationDelay: `${delay}ms` }}>
      <Rects r={[[x - 1, y - 3, 2, 6, color], [x - 3, y - 1, 6, 2, color]]} />
    </g>
  );
}

function Steam({ x, y }) {
  return [0, 1, 2].map((i) => (
    <rect key={i} className="pixel-steam" x={x + i * 3} y={y} width={2} height={3} fill="#ffffff" style={{ animationDelay: `${i * 0.7}s` }} />
  ));
}

const STARS = [
  [14, 12], [40, 30], [66, 8], [92, 24], [120, 10], [150, 30], [178, 14], [206, 6], [236, 26], [262, 12], [290, 30], [308, 8],
];

/** Shared patterns (rendered once per SVG). */
export function SceneDefs() {
  return (
    <defs>
      <pattern id="px-checker" width="16" height="16" patternUnits="userSpaceOnUse">
        <rect width="16" height="16" fill="#f8fafc" />
        <rect width="8" height="8" fill="#cbd5e1" />
        <rect x="8" y="8" width="8" height="8" fill="#cbd5e1" />
      </pattern>
      <pattern id="px-brick" width="16" height="8" patternUnits="userSpaceOnUse">
        <rect width="16" height="8" fill="#b45309" />
        <rect y="3" width="16" height="1" fill="#92400e" />
        <rect y="7" width="16" height="1" fill="#92400e" />
        <rect x="7" width="1" height="3" fill="#92400e" />
        <rect x="15" y="4" width="1" height="3" fill="#92400e" />
      </pattern>
      <pattern id="px-planks" width="40" height="10" patternUnits="userSpaceOnUse">
        <rect width="40" height="10" fill="#1e293b" />
        <rect y="9" width="40" height="1" fill="#0f172a" />
        <rect x="26" width="1" height="9" fill="#0f172a" />
      </pattern>
    </defs>
  );
}

/* ================================ Maya ================================ */

/** Scene 1 — wide shot: Corner Café counter. */
export function MayaCafe({ done, working }) {
  return (
    <g>
      <Rects
        r={[
          [0, 0, 320, 166, '#f2cf9b'],
          [0, 0, 320, 6, '#e3b06f'],
          // window
          [18, 56, 56, 52, '#8a4b1c'],
          [22, 60, 48, 44, '#7dd3fc'],
          [22, 84, 48, 20, '#bae6fd'],
          [56, 66, 8, 8, '#fde047'],
          [45, 60, 2, 44, '#8a4b1c'],
          [22, 81, 48, 2, '#8a4b1c'],
          // menu board
          [96, 60, 52, 40, '#7c3f12'],
          [99, 63, 46, 34, '#1f2937'],
          [104, 68, 26, 2, '#f8fafc'],
          [104, 74, 20, 2, '#f8fafc'],
          [104, 80, 30, 2, '#f8fafc'],
          [104, 86, 16, 2, '#f8fafc'],
          [136, 68, 4, 2, '#fbbf24'],
          [136, 80, 4, 2, '#fbbf24'],
          // pendant lamps
          [170, 0, 1, 34, '#57534e'],
          [164, 34, 13, 5, '#0f766e'],
          [167, 39, 7, 2, '#fde68a'],
          [262, 0, 1, 30, '#57534e'],
          [256, 30, 13, 5, '#0f766e'],
          [259, 35, 7, 2, '#fde68a'],
          // espresso machine
          [184, 126, 30, 38, '#64748b'],
          [184, 123, 30, 4, '#94a3b8'],
          [194, 138, 10, 4, '#334155'],
          [196, 146, 6, 6, '#ffffff'],
          [208, 130, 3, 3, '#ef4444'],
          [184, 158, 30, 6, '#475569'],
        ]}
      />
      <Steam x={195} y={115} />
      <PixelSprite who="maya" x={144} y={178} mood={done ? 'happy' : 'worried'} working={working} />
      {/* counter + laptop */}
      <Rects
        r={[
          [40, 164, 240, 4, '#7c4a1e'],
          [40, 168, 240, 2, '#5b3412'],
          [150, 163, 24, 2, '#475569'],
          [152, 149, 20, 14, '#1f2937'],
          ...(done
            ? [[154, 151, 16, 10, '#2563eb'], [156, 153, 12, 1, '#ffffff'], [156, 156, 8, 1, '#ffffff'], [156, 159, 10, 1, '#bfdbfe']]
            : [[154, 151, 16, 10, '#0f172a'], [156, 153, 9, 1, '#4ade80'], [156, 156, 12, 1, '#f87171'], [156, 159, 7, 1, '#4ade80']]),
        ]}
      />
      <rect x={40} y={170} width={240} height={18} fill="url(#px-brick)" />
      <rect x={0} y={188} width={320} height={12} fill="url(#px-checker)" />
      <Rects r={[[286, 172, 14, 16, '#c2410c'], [284, 170, 18, 3, '#9a3412'], [292, 152, 2, 18, '#16a34a'], [286, 156, 6, 3, '#22c55e'], [294, 150, 6, 3, '#22c55e'], [288, 162, 4, 3, '#16a34a']]} />
      {done && (
        <>
          <Sparkle x={162} y={142} />
          <Sparkle x={176} y={136} delay={300} color="#60a5fa" />
          <Sparkle x={150} y={134} delay={600} />
        </>
      )}
    </g>
  );
}

/** Scene 2 — close-up: Maya's phone beside the glowing POS terminal. */
export function MayaPhoneClose({ done }) {
  return (
    <g>
      <Rects
        r={[
          [0, 0, 320, 200, '#e9c08a'],
          [20, 30, 24, 24, '#f2d3a4'],
          [250, 40, 30, 30, '#f2d3a4'],
          [60, 20, 14, 14, '#f7dfb8'],
          [280, 110, 18, 18, '#f7dfb8'],
          [14, 120, 20, 20, '#f2d3a4'],
          // counter surface
          [0, 166, 320, 34, '#8b5a2b'],
          [0, 164, 320, 3, '#6b3f1c'],
          // POS terminal
          [190, 156, 12, 10, '#475569'],
          [180, 164, 32, 3, '#334155'],
          [164, 98, 64, 60, '#1e293b'],
          [170, 104, 52, 46, done ? '#0f172a' : '#22d3ee'],
          ...(done
            ? [[170, 104, 52, 4, '#1e293b']]
            : [[170, 104, 52, 8, '#67e8f9'], [176, 118, 30, 4, '#0e7490'], [176, 126, 22, 4, '#0e7490'], [176, 134, 34, 4, '#0e7490']]),
          [216, 152, 6, 3, '#f59e0b'],
          // phone
          [100, 98, 40, 76, '#111827'],
          [104, 104, 32, 62, done ? '#ecfdf5' : '#e0f2fe'],
          [114, 100, 12, 2, '#374151'],
          ...(done
            ? [[108, 110, 24, 4, '#10b981'], [108, 118, 18, 3, '#94a3b8'], [108, 124, 22, 3, '#94a3b8'], [114, 136, 2, 2, '#10b981'], [116, 138, 2, 2, '#10b981'], [118, 140, 2, 2, '#10b981'], [120, 138, 2, 2, '#10b981'], [122, 136, 2, 2, '#10b981'], [124, 134, 2, 2, '#10b981'], [126, 132, 2, 2, '#10b981']]
            : [[108, 110, 24, 3, '#475569'], [108, 116, 20, 3, '#94a3b8'], [108, 122, 24, 3, '#94a3b8'], [108, 128, 14, 3, '#94a3b8'], [108, 138, 24, 10, '#cbd5e1']]),
          // hands + sleeves
          [92, 132, 12, 30, '#b9774a'],
          [102, 126, 6, 10, '#b9774a'],
          [134, 136, 12, 26, '#b9774a'],
          [132, 132, 6, 6, '#b9774a'],
          [88, 160, 22, 40, '#fef3c7'],
          [130, 160, 22, 40, '#fef3c7'],
          [88, 160, 22, 3, '#e7d7a8'],
          [130, 160, 22, 3, '#e7d7a8'],
        ]}
      />
    </g>
  );
}

/** Scene 3 — mid-shot: mobile pickup shelf + one-tap sign-off. */
export function MayaPickup({ done, working }) {
  const bag = (x, y) => [
    [x, y, 12, 18, '#d6b27c'],
    [x, y, 12, 3, '#b8925c'],
    [x + 4, y + 7, 4, 4, '#15803d'],
  ];
  return (
    <g>
      <Rects
        r={[
          [0, 0, 320, 200, '#f5d9ae'],
          [0, 0, 320, 6, '#e3b06f'],
          [0, 150, 320, 3, '#e3b06f'],
          // pickup sign
          [176, 58, 48, 12, '#15803d'],
          [196, 61, 8, 6, '#ffffff'],
          [198, 59, 4, 2, '#ffffff'],
          // shelf unit
          [168, 72, 64, 96, '#7c4a1e'],
          [172, 76, 56, 88, '#a0652e'],
          [172, 104, 56, 3, '#5b3412'],
          [172, 134, 56, 3, '#5b3412'],
          ...bag(176, 86),
          ...bag(194, 86),
          ...bag(212, 86),
          ...bag(180, 116),
          [200, 122, 8, 12, '#ffffff'],
          [199, 120, 10, 3, '#e5e7eb'],
          ...bag(212, 116),
          // pickup counter
          [150, 166, 110, 34, '#7c4a1e'],
          [150, 164, 110, 3, '#5b3412'],
          [158, 174, 94, 2, '#5b3412'],
          // plant
          [40, 150, 16, 24, '#c2410c'],
          [46, 128, 4, 22, '#16a34a'],
          [38, 132, 8, 4, '#22c55e'],
          [50, 126, 8, 4, '#22c55e'],
        ]}
      />
      <PixelSprite who="maya" x={120} y={200} scale={3} mood={done ? 'happy' : 'worried'} working={working} phone phoneGlow={done} />
      {done && (
        <>
          <PixelCheck x={150} y={128} />
          <PixelCheck x={98} y={120} delay={350} />
          <PixelCheck x={190} y={100} delay={700} />
          <PixelCheck x={136} y={108} delay={1000} color="#3b82f6" />
        </>
      )}
    </g>
  );
}

/** Scene 4 — wide shot + wall board: café roadmap & weekly digest. */
export function MayaRoadmap({ done, working }) {
  return (
    <g>
      <Rects
        r={[
          [0, 0, 320, 176, '#f2cf9b'],
          [0, 0, 320, 6, '#e3b06f'],
          // roadmap board
          [150, 64, 104, 76, '#7c3f12'],
          [154, 68, 96, 68, '#e7c79b'],
          [154, 68, 96, 3, '#d6b27c'],
          [158, 70, 3, 3, '#dc2626'],
          [243, 70, 3, 3, '#dc2626'],
          [162, 80, 80, 8, '#fef3c7'],
          [162, 80, 80, 8, '#10b981'],
          [162, 98, 80, 8, '#fef3c7'],
          [162, 116, 80, 8, '#fef3c7'],
          [162, 116, 10, 8, '#94a3b8'],
          ...(done ? [] : [[162, 98, 32, 8, '#94a3b8']]),
          // weekly digest card
          [264, 78, 40, 54, '#ffffff'],
          [264, 78, 40, 8, done ? '#10b981' : '#cbd5e1'],
          [268, 92, 30, 2, '#cbd5e1'],
          [268, 98, 24, 2, '#cbd5e1'],
          [268, 104, 28, 2, '#cbd5e1'],
          [268, 116, 16, 8, done ? '#dbeafe' : '#f1f5f9'],
          // window left
          [22, 64, 46, 46, '#8a4b1c'],
          [26, 68, 38, 38, '#7dd3fc'],
          [44, 68, 2, 38, '#8a4b1c'],
          // floor
          [0, 176, 320, 2, '#94a3b8'],
        ]}
      />
      {done && (
        <g key="fill">
          <rect x={162} y={98} width={68} height={8} fill="#3b82f6" className="bar-grow" style={{ transformBox: 'fill-box', transformOrigin: 'left' }} />
        </g>
      )}
      <rect x={0} y={178} width={320} height={22} fill="url(#px-checker)" />
      <PixelSprite who="maya" x={116} y={186} mood={done ? 'happy' : 'worried'} working={working} phone phoneGlow={done} />
      {done && (
        <>
          <Sparkle x={236} y={94} />
          <Sparkle x={250} y={110} delay={400} color="#60a5fa" />
        </>
      )}
    </g>
  );
}

/* ================================ Alex ================================ */

/** Scene 1 — wide shot: midnight dev studio. */
export function AlexStudio({ done, working }) {
  return (
    <g>
      <Rects
        r={[
          [0, 0, 320, 182, '#1e1b4b'],
          [0, 0, 320, 36, '#17153b'],
          // big window
          [98, 38, 128, 60, '#334155'],
          [102, 42, 120, 52, '#1e3a8a'],
          [102, 74, 120, 20, '#312e81'],
          [196, 48, 9, 9, '#fef9c3'],
          [199, 47, 7, 7, '#1e3a8a'],
          [161, 42, 2, 52, '#334155'],
          // shelf left
          [24, 96, 54, 3, '#475569'],
          [28, 82, 6, 14, '#f472b6'],
          [36, 84, 5, 12, '#22d3ee'],
          [43, 80, 6, 16, '#a78bfa'],
          [60, 88, 10, 8, '#fbbf24'],
          // mini rack right
          [262, 104, 32, 78, '#0b1220'],
          [266, 112, 24, 8, '#1e293b'],
          [266, 126, 24, 8, '#1e293b'],
          [266, 140, 24, 8, '#1e293b'],
          // desk glow + desk
          [128, 104, 96, 36, '#22d3ee', { opacity: 0.08 }],
          [126, 140, 112, 5, '#475569'],
          [130, 145, 4, 37, '#334155'],
          [230, 145, 4, 37, '#334155'],
          // monitors
          [136, 106, 38, 30, '#334155'],
          [138, 108, 34, 26, '#0b1220'],
          [178, 106, 38, 30, '#334155'],
          [180, 108, 34, 26, done ? '#2563eb' : '#0b1220'],
          [153, 136, 4, 4, '#334155'],
          [195, 136, 4, 4, '#334155'],
          [141, 112, 18, 2, '#4ade80'],
          [141, 117, 12, 2, '#f87171'],
          [141, 122, 24, 2, '#4ade80'],
          [141, 127, 10, 2, '#94a3b8'],
          ...(done
            ? [[184, 113, 24, 2, '#ffffff'], [184, 118, 18, 2, '#ffffff'], [184, 123, 22, 2, '#bfdbfe'], [184, 128, 12, 2, '#bfdbfe']]
            : [[183, 112, 20, 2, '#4ade80'], [183, 117, 26, 2, '#4ade80'], [183, 122, 14, 2, '#f87171'], [183, 127, 22, 2, '#4ade80']]),
          // mug
          [220, 132, 8, 8, '#f1f5f9'],
          [228, 134, 2, 4, '#f1f5f9'],
          [221, 132, 6, 1, '#78350f'],
        ]}
      />
      {STARS.filter(([x, y]) => x > 102 && x < 220 && y > 0).map(([x, y], i) => (
        <rect key={x} className="led-blink" x={x} y={44 + (y % 40)} width={1} height={1} fill="#ffffff" style={{ animationDelay: `${i * 0.35}s` }} />
      ))}
      {[0, 1, 2].map((i) => (
        <rect key={i} className="led-blink" x={270} y={115 + i * 14} width={2} height={2} fill={i === 1 ? '#fbbf24' : '#4ade80'} style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
      <Steam x={220} y={124} />
      <rect x={0} y={182} width={320} height={18} fill="url(#px-planks)" />
      <PixelSprite who="alex" x={108} y={186} mood={done ? 'happy' : 'worried'} working={working} />
      {done && (
        <>
          <Sparkle x={198} y={104} color="#93c5fd" />
          <Sparkle x={212} y={100} delay={400} />
        </>
      )}
    </g>
  );
}

/** Scene 2 — close-up: ultrawide monitor running the 3-agent AI Council. */
export function AlexCouncilClose({ done }) {
  const diff = [
    [66, 82, 34, '#4ade80'],
    [66, 88, 22, '#f87171'],
    [66, 94, 40, '#4ade80'],
    [66, 100, 28, '#94a3b8'],
    [66, 106, 36, '#4ade80'],
    [66, 112, 18, '#f87171'],
    [66, 118, 30, '#4ade80'],
    [66, 124, 40, '#4ade80'],
    [66, 130, 24, '#94a3b8'],
    [66, 136, 34, '#4ade80'],
    [66, 142, 16, '#f87171'],
    [66, 148, 32, '#4ade80'],
    [66, 154, 26, '#4ade80'],
  ];
  return (
    <g>
      <Rects
        r={[
          [0, 0, 320, 200, '#111827'],
          [40, 60, 240, 130, '#22d3ee', { opacity: 0.05 }],
          [54, 66, 212, 120, '#334155'],
          [58, 70, 204, 112, '#0b1220'],
          [150, 186, 20, 8, '#334155'],
          [126, 192, 68, 8, '#1f2937'],
          [112, 70, 1, 112, '#1e293b'],
          ...diff.map(([x, y, w, c]) => [x, y, w, 2, c]),
          [232, 74, 4, 4, done ? '#10b981' : '#f59e0b'],
          [240, 74, 4, 4, '#334155'],
          [248, 74, 4, 4, '#334155'],
        ]}
      />
    </g>
  );
}

/** Scene 3 — mid-shot: blinking server rack + webhook packet to Maya's phone. */
export function AlexServer({ done, working }) {
  return (
    <g>
      <Rects
        r={[
          [0, 0, 320, 182, '#0f172a'],
          [0, 0, 320, 30, '#0b1220'],
          // rack
          [158, 60, 48, 124, '#334155'],
          [160, 62, 44, 120, '#0b1220'],
          ...[0, 1, 2, 3, 4, 5].flatMap((i) => [
            [164, 68 + i * 18, 36, 14, '#1e293b'],
            [182, 72 + i * 18, 14, 2, '#334155'],
            [182, 76 + i * 18, 10, 2, '#334155'],
          ]),
          // cable to the phone
          [181, 48, 2, 12, '#475569'],
          [181, 48, 35, 2, '#475569'],
          [214, 48, 2, 22, '#475569'],
          // Maya's phone
          [206, 70, 18, 30, '#475569'],
          [208, 72, 14, 26, done ? '#10b981' : '#1e293b'],
          ...(done ? [[210, 84, 2, 2, '#ffffff'], [212, 86, 2, 2, '#ffffff'], [214, 84, 2, 2, '#ffffff'], [216, 82, 2, 2, '#ffffff'], [218, 80, 2, 2, '#ffffff']] : []),
          [212, 100, 6, 2, '#475569'],
          // side wall decor
          [40, 70, 40, 30, '#1e293b'],
          [44, 74, 32, 22, '#0b1220'],
          [48, 80, 18, 2, '#22d3ee'],
          [48, 86, 12, 2, '#22d3ee'],
          [260, 120, 30, 62, '#1e293b'],
        ]}
      />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i}>
          <rect className="led-blink" x={168} y={73 + i * 18} width={3} height={3} fill="#4ade80" style={{ animationDelay: `${i * 0.23}s` }} />
          <rect className="led-blink" x={174} y={73 + i * 18} width={3} height={3} fill="#fbbf24" style={{ animationDelay: `${0.5 + i * 0.17}s` }} />
        </g>
      ))}
      <rect x={0} y={182} width={320} height={18} fill="url(#px-planks)" />
      <PixelSprite who="alex" x={118} y={206} scale={3} mood={done ? 'happy' : 'worried'} working={working} />
      {done && (
        <g className="packet-zip" style={{ '--up': '-10px', '--dx': '33px', '--dy': '18px' }}>
          <rect x={178} y={54} width={8} height={8} fill="#22d3ee" opacity={0.35} />
          <rect x={180} y={56} width={4} height={4} fill="#a5f3fc" />
        </g>
      )}
    </g>
  );
}

/** Scene 4 — close-up: DevBrief ticket board (the request ticket itself is an HTML overlay). */
export function AlexTicketBoard({ done }) {
  return (
    <g>
      <Rects
        r={[
          [0, 0, 320, 200, '#111827'],
          [74, 60, 184, 130, '#334155'],
          [76, 62, 180, 126, '#1e293b'],
          [76, 62, 180, 10, '#0f172a'],
          [82, 66, 3, 3, '#f87171'],
          [88, 66, 3, 3, '#fbbf24'],
          [94, 66, 3, 3, '#4ade80'],
          [86, 78, 74, 104, '#0f172a'],
          [92, 84, 62, 14, '#fbbf24'],
          [96, 89, 34, 2, '#78350f'],
          [92, 160, 62, 14, '#a78bfa'],
          [96, 165, 30, 2, '#4c1d95'],
          // commit rail
          [217, 78, 2, 104, '#475569'],
          [214, 88, 8, 8, '#64748b'],
          [214, 120, 8, 8, done ? '#10b981' : '#22d3ee'],
          [214, 152, 8, 8, '#64748b'],
          ...(done ? [[210, 116, 16, 16, '#10b981', { opacity: 0.25 }]] : []),
        ]}
      />
    </g>
  );
}
