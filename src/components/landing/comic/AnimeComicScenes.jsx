import { Maya, MayaCounterHands, Alex, AlexOverShoulder, AlexTypingArms, ComicCharacterDefs } from '@/components/landing/comic/ComicCharacters';
import { PixelArt } from '@/components/landing/comic/PixelArt';
import { m2Phone, m4Board, m4Bar, m4Digest, d2Screen, d4Banner } from '@/components/landing/comic/comicLayout';

/**
 * The 8 storyboard panels as smooth, cel-shaded vector comic art (800 × 450 world, see comicLayout.js).
 * Lighting belongs to the world, not the page theme: Maya's café is always golden hour, Alex's studio always midnight.
 * Every scene receives `mood` ('thought' | 'speech'), `done` and `working`.
 */
const CAFE_INK = '#3a2418';
const HAND_INK = '#2c1a26';
// [centre y, half width, fingertip x] for the four fingers wrapping the phone's left edge (index at the top).
const M2_FINGERS = [
  [198, 11, 168],
  [240, 11.5, 170],
  [282, 11, 168],
  [321, 9.5, 164],
];
const NIGHT_INK = '#0d1122';
const BX = -900;
const BW = 2600;
const BY = -500;
const BH = 1500;

export function SceneDefs() {
  return (
    <defs>
      <ComicCharacterDefs />
      <pattern id="cm-brick" width="64" height="32" patternUnits="userSpaceOnUse">
        <rect width="64" height="32" fill="#a7654a" />
        <rect x="1.5" y="1.5" width="29" height="13" rx="3" fill="#c97a54" />
        <rect x="33.5" y="1.5" width="29" height="13" rx="3" fill="#bd6e49" />
        <rect x="-14.5" y="17.5" width="29" height="13" rx="3" fill="#c27450" />
        <rect x="17.5" y="17.5" width="29" height="13" rx="3" fill="#cf845c" />
        <rect x="49.5" y="17.5" width="29" height="13" rx="3" fill="#b8694a" />
        <rect x="4" y="3" width="14" height="2" rx="1" fill="#e2a079" opacity=".6" />
        <rect x="21" y="19" width="12" height="2" rx="1" fill="#e2a079" opacity=".6" />
      </pattern>
      <pattern id="cm-planks" width="90" height="40" patternUnits="userSpaceOnUse">
        <rect width="90" height="40" fill="#8a5432" />
        <rect width="2" height="40" fill="#5f3720" />
        <path d="M10,12 C30,9 50,15 80,11 M14,28 C34,25 54,31 84,27" fill="none" stroke="#9c6440" strokeWidth="2" strokeLinecap="round" />
      </pattern>
      <pattern id="cm-floor" width="120" height="30" patternUnits="userSpaceOnUse">
        <rect width="120" height="30" fill="#b9824f" />
        <rect y="28" width="120" height="2" fill="#94633a" />
        <rect x="70" width="2" height="28" fill="#94633a" />
      </pattern>
      <linearGradient id="cm-cafe-wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f6dfb4" />
        <stop offset="1" stopColor="#ecc68f" />
      </linearGradient>
      <linearGradient id="cm-sunset" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#e9785a" />
        <stop offset="0.55" stopColor="#f3a16c" />
        <stop offset="1" stopColor="#fbd08f" />
      </linearGradient>
      <linearGradient id="cm-window-day" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffe9b8" />
        <stop offset="1" stopColor="#ffc879" />
      </linearGradient>
      <linearGradient id="cm-night-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#0b1030" />
        <stop offset="0.6" stopColor="#1b2257" />
        <stop offset="1" stopColor="#3a2e78" />
      </linearGradient>
      <linearGradient id="cm-studio-wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#1a1f3d" />
        <stop offset="1" stopColor="#242a52" />
      </linearGradient>
      <linearGradient id="cm-purple-wall" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#2a2160" />
        <stop offset="1" stopColor="#5a3891" />
      </linearGradient>
      <linearGradient id="cm-screen-code" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#0f1a33" />
        <stop offset="1" stopColor="#13284a" />
      </linearGradient>
      <linearGradient id="cm-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" stopOpacity=".55" />
        <stop offset="1" stopColor="#d6f1ff" stopOpacity=".2" />
      </linearGradient>
      <linearGradient id="cm-silver" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#eef1f6" />
        <stop offset="1" stopColor="#b5bcc9" />
      </linearGradient>
      <linearGradient id="cm-alu" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f5f7fb" />
        <stop offset="0.35" stopColor="#dde2ea" />
        <stop offset="0.62" stopColor="#c4cad5" />
        <stop offset="1" stopColor="#9ba3b2" />
      </linearGradient>
      <linearGradient id="cm-alu-deck" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#e9edf3" />
        <stop offset="1" stopColor="#a9b1bf" />
      </linearGradient>
      <radialGradient id="cm-emblem">
        <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
        <stop offset="0.55" stopColor="#eaf4ff" stopOpacity=".75" />
        <stop offset="1" stopColor="#cfe3ff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="cm-lamp-glow">
        <stop offset="0" stopColor="#fff2c2" stopOpacity=".95" />
        <stop offset="1" stopColor="#ffd68a" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="cm-cyan-glow">
        <stop offset="0" stopColor="#7ff6ff" stopOpacity=".9" />
        <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
      </radialGradient>
      <clipPath id="cm-split-studio">
        <polygon points="440,-500 1700,-500 1700,1000 360,1000" />
      </clipPath>
    </defs>
  );
}

/* ------------------------------------------------------------ props ------------------------------------------------------------ */
function PendantLamp({ x, y, ink = CAFE_INK, delay = 0 }) {
  return (
    <g>
      <path d={`M${x},${BY} V${y}`} stroke="#3b2a22" strokeWidth="2" />
      <circle cx={x} cy={y + 36} r="110" fill="url(#cm-lamp-glow)" className="comic-glow" style={{ animationDelay: `${delay}s` }} />
      <polygon points={`${x - 22},${y + 30} ${x + 22},${y + 30} ${x + 90},${y + 260} ${x - 90},${y + 260}`} fill="#fff1c4" opacity=".1" />
      <path d={`M${x - 28},${y + 32} C${x - 26},${y + 6} ${x + 26},${y + 6} ${x + 28},${y + 32} Z`} fill="#3f4a44" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d={`M${x - 20},${y + 22} C${x - 16},${y + 12} ${x - 4},${y + 10} ${x + 4},${y + 11}`} fill="none" stroke="#6b7a72" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx={x} cy={y + 33} rx="11" ry="5" fill="#fff6d8" />
    </g>
  );
}

function Steam({ x, y, n = 3, color = '#ffffff' }) {
  return Array.from({ length: n }, (_, i) => (
    <path
      key={i}
      className="comic-steam"
      d={`M${x + i * 7},${y} c-6,-8 6,-14 0,-22 c-5,-7 4,-12 1,-18`}
      fill="none"
      stroke={color}
      strokeWidth="3"
      strokeLinecap="round"
      opacity=".75"
      style={{ animationDelay: `${i * 0.9}s` }}
    />
  ));
}

function Sparkle({ x, y, r = 10, delay = 0, color = '#fff6c2' }) {
  return (
    <path
      className="comic-sparkle"
      d={`M${x},${y - r} C${x + r * 0.15},${y - r * 0.15} ${x + r * 0.15},${y - r * 0.15} ${x + r},${y} C${x + r * 0.15},${y + r * 0.15} ${x + r * 0.15},${y + r * 0.15} ${x},${y + r} C${x - r * 0.15},${y + r * 0.15} ${x - r * 0.15},${y + r * 0.15} ${x - r},${y} C${x - r * 0.15},${y - r * 0.15} ${x - r * 0.15},${y - r * 0.15} ${x},${y - r} Z`}
      fill={color}
      style={{ animationDelay: `${delay}s` }}
    />
  );
}

function CafeWindow({ x, y, w, h, ink = CAFE_INK }) {
  return (
    <g>
      <rect x={x - 8} y={y - 8} width={w + 16} height={h + 16} rx="6" fill="#7a4a2c" stroke={ink} strokeWidth="2" />
      <rect x={x} y={y} width={w} height={h} rx="3" fill="url(#cm-window-day)" />
      <circle cx={x + w * 0.65} cy={y + h * 0.3} r={Math.min(w, h) * 0.14} fill="#fff6dc" opacity=".9" />
      <path d={`M${x},${y + h * 0.82} C${x + w * 0.3},${y + h * 0.7} ${x + w * 0.6},${y + h * 0.78} ${x + w},${y + h * 0.68} V${y + h} H${x} Z`} fill="#e9a96b" opacity=".6" />
      <rect x={x + w / 2 - 3} y={y} width="6" height={h} fill="#7a4a2c" />
      <rect x={x} y={y + h / 2 - 3} width={w} height="6" fill="#7a4a2c" />
      <rect x={x - 14} y={y + h + 6} width={w + 28} height="10" rx="4" fill="#8b5a36" stroke={ink} strokeWidth="2" />
    </g>
  );
}

function Chalkboard({ x, y, w, h, ink = CAFE_INK }) {
  const rows = Math.floor((h - 30) / 16);
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="6" fill="#6e4528" stroke={ink} strokeWidth="2" />
      <rect x={x + 7} y={y + 7} width={w - 14} height={h - 14} rx="3" fill="#2b3a33" />
      <path d={`M${x + 16},${y + 22} H${x + w * 0.55}`} stroke="#f8fafc" strokeWidth="3.5" strokeLinecap="round" />
      {Array.from({ length: rows }, (_, i) => (
        <g key={i}>
          <path d={`M${x + 16},${y + 40 + i * 16} H${x + w * (0.48 + (i % 3) * 0.08)}`} stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" opacity=".85" />
          <path d={`M${x + w - 34},${y + 40 + i * 16} H${x + w - 18}`} stroke="#fde68a" strokeWidth="2" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

function EspressoMachine({ x, y, ink = CAFE_INK }) {
  return (
    <g>
      <rect x={x} y={y} width="130" height="92" rx="10" fill="url(#cm-silver)" stroke={ink} strokeWidth="2.2" />
      <rect x={x + 6} y={y + 6} width="118" height="16" rx="5" fill="#c99a45" stroke={ink} strokeWidth="1.6" />
      <circle cx={x + 65} cy={y + 40} r="12" fill="#f8f4ea" stroke={ink} strokeWidth="1.8" />
      <path d={`M${x + 65},${y + 40} l0,-8 M${x + 65},${y + 40} l6,4`} stroke="#d14343" strokeWidth="1.8" strokeLinecap="round" />
      {[24, 106].map((dx) => (
        <g key={dx}>
          <rect x={x + dx - 12} y={y + 56} width="24" height="10" rx="4" fill="#4b5563" stroke={ink} strokeWidth="1.6" />
          <path d={`M${x + dx - 8},${y + 74} h16 l-2,14 h-12 z`} fill="#fffaf0" stroke={ink} strokeWidth="1.6" strokeLinejoin="round" />
          <Steam x={x + dx - 6} y={y + 72} n={2} />
        </g>
      ))}
      <rect x={x + 10} y={y + 8} width="5" height="80" rx="2.5" fill="#ffffff" opacity=".5" />
    </g>
  );
}

function PastryCase({ x, y, w, h, ink = CAFE_INK }) {
  const breads = ['#e0a24a', '#c9803a', '#efc27a', '#b86a32', '#e5b064'];
  const per = Math.floor((w - 20) / 34);
  return (
    <g>
      <path d={`M${x},${y + h} V${y + 26} C${x},${y + 6} ${x + 14},${y} ${x + 30},${y} H${x + w} V${y + h} Z`} fill="url(#cm-glass)" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
      <rect x={x + 6} y={y + h * 0.52} width={w - 12} height="4" rx="2" fill="#b8a48a" />
      {[0.46, 0.9].map((fy, row) =>
        Array.from({ length: per }, (_, i) => (
          <ellipse key={`${row}-${i}`} cx={x + 24 + i * 34} cy={y + h * fy - 7} rx="13" ry="8" fill={breads[(i + row * 2) % breads.length]} stroke={ink} strokeWidth="1.4" />
        )),
      )}
      <path d={`M${x + 16},${y + 10} C${x + 12},${y + 30} ${x + 12},${y + h - 20} ${x + 16},${y + h - 8}`} fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity=".55" />
      <rect x={x - 4} y={y + h} width={w + 8} height="8" rx="3" fill="#6b4024" stroke={ink} strokeWidth="1.8" />
    </g>
  );
}

function Monstera({ x, y, s = 1, ink = '#1d3a26' }) {
  const leaf = (rot, len, col) => (
    <g transform={`rotate(${rot})`}>
      <path d={`M0,0 C${-len * 0.45},${-len * 0.25} ${-len * 0.4},${-len * 0.9} 0,${-len} C${len * 0.4},${-len * 0.9} ${len * 0.45},${-len * 0.25} 0,0 Z`} fill={col} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d={`M0,-4 V${-len * 0.92}`} stroke={ink} strokeWidth="1.4" opacity=".5" />
      <path d={`M${-len * 0.28},${-len * 0.5} l${len * 0.12},${len * 0.06} M${len * 0.28},${-len * 0.62} l${-len * 0.12},${len * 0.06}`} stroke="#bde5c3" strokeWidth="3" strokeLinecap="round" opacity=".55" />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {leaf(-50, 78, '#2f7a45')}
      {leaf(40, 72, '#3c9256')}
      {leaf(-12, 96, '#36884e')}
      {leaf(14, 70, '#2a6e3e')}
      <path d="M-30,0 H30 L24,56 H-24 Z" fill="#c26b3f" stroke="#4a2414" strokeWidth="2" strokeLinejoin="round" />
      <rect x="-34" y="-4" width="68" height="12" rx="4" fill="#d47a4a" stroke="#4a2414" strokeWidth="2" />
    </g>
  );
}

function Stool({ x, y, ink = CAFE_INK }) {
  return (
    <g>
      <path d={`M${x - 26},${y + 8} L${x - 30},${y + 140} M${x + 26},${y + 8} L${x + 30},${y + 140}`} stroke="#4a3022" strokeWidth="6" strokeLinecap="round" />
      <path d={`M${x - 28},${y + 70} H${x + 28}`} stroke="#4a3022" strokeWidth="5" strokeLinecap="round" />
      <ellipse cx={x} cy={y} rx="38" ry="12" fill="#a86b3c" stroke={ink} strokeWidth="2" />
      <ellipse cx={x - 8} cy={y - 3} rx="20" ry="4" fill="#c88a55" />
    </g>
  );
}

function Cup({ x, y, ink = CAFE_INK, steam = true }) {
  return (
    <g>
      <ellipse cx={x} cy={y + 2} rx="22" ry="5" fill="#f4ede2" stroke={ink} strokeWidth="1.6" />
      <path d={`M${x - 13},${y - 20} h26 l-3,20 h-20 z`} fill="#fffaf2" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
      <path d={`M${x + 13},${y - 15} c9,0 9,10 -1,10`} fill="none" stroke={ink} strokeWidth="1.8" />
      <ellipse cx={x} cy={y - 20} rx="13" ry="3" fill="#7a4524" />
      {steam && <Steam x={x - 6} y={y - 24} n={2} />}
    </g>
  );
}

function TakeawayCup({ x, y, ink = CAFE_INK }) {
  return (
    <g>
      <path d={`M${x - 14},${y - 46} h28 l-4,46 h-20 z`} fill="#fbf4e8" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
      <path d={`M${x - 13},${y - 32} h26 l-1.5,16 h-23 z`} fill="#2f7d4c" />
      <rect x={x - 17} y={y - 54} width="34" height="9" rx="3" fill="#e7e1d6" stroke={ink} strokeWidth="1.6" />
    </g>
  );
}

function Laptop({ x, y, ink = '#1f2430', glow = false }) {
  // Aluminium unibody seen from the front-left: the lid faces Maya, its back (with emblem) faces the viewer.
  return (
    <g>
      <ellipse cx={x + 6} cy={y + 2} rx="96" ry="5.5" fill="#3a2418" opacity=".3" />
      {glow && <ellipse cx={x + 24} cy={y - 96} rx="84" ry="34" fill="#9fd4ff" opacity=".3" className="comic-glow" />}
      {/* thin tapered lower deck resting flush on the counter */}
      <path d={`M${x - 78},${y} L${x + 72},${y} L${x + 94},${y - 9} L${x - 50},${y - 9} Z`} fill="url(#cm-alu-deck)" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
      <path d={`M${x - 74},${y - 1.6} H${x + 70}`} stroke="#ffffff" strokeWidth="1.2" opacity=".7" />
      <rect x={x - 72} y={y - 0.5} width="12" height="3" rx="1.5" fill="#1f2430" />
      <rect x={x + 56} y={y - 0.5} width="12" height="3" rx="1.5" fill="#1f2430" />
      {/* unibody lid with rounded top corners and specular edge */}
      <path
        d={`M${x - 66},${y - 7} L${x - 70},${y - 84} Q${x - 70},${y - 90} ${x - 64},${y - 90} L${x + 58},${y - 94} Q${x + 64},${y - 94} ${x + 64},${y - 88} L${x + 66},${y - 7} Z`}
        fill="url(#cm-alu)"
        stroke={ink}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d={`M${x - 68.2},${y - 78} L${x - 68.2},${y - 84.5} Q${x - 68.2},${y - 88.4} ${x - 63.8},${y - 88.4} L${x + 58},${y - 92.4}`} fill="none" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity=".9" />
      <path d={`M${x + 62.6},${y - 86} L${x + 64.4},${y - 12}`} fill="none" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity=".45" />
      <path d={`M${x - 40},${y - 86} L${x + 30},${y - 14}`} stroke="#ffffff" strokeWidth="10" opacity=".12" strokeLinecap="round" />
      {/* recessed hinge seam */}
      <rect x={x - 66} y={y - 12} width="132" height="5" rx="2.5" fill="#3b4150" />
      <rect x={x - 62} y={y - 11.2} width="124" height="1.2" rx=".6" fill="#6b7385" />
      {/* backlit minimalist emblem */}
      <circle cx={x - 2} cy={y - 52} r="16" fill="url(#cm-emblem)" className="comic-glow" />
      <path d={`M${x - 2},${y - 60} C${x + 5},${y - 60} ${x + 6},${y - 50} ${x - 2},${y - 44} C${x - 10},${y - 50} ${x - 9},${y - 60} ${x - 2},${y - 60} Z`} fill="#ffffff" stroke="#c7d2e2" strokeWidth="1.2" />
    </g>
  );
}

/* ------------------------------------------------------------ MAYA ------------------------------------------------------------ */
/** Panel 1 — wide establishing shot: the corner café counter, Maya puzzled at her laptop. */
export function MayaCafeScene({ mood, working }) {
  return (
    <g>
      <rect x={BX} y={BY} width={BW} height={BH} fill="url(#cm-cafe-wall)" />
      <rect x={BX} y={BY} width={1360} height={830} fill="url(#cm-brick)" />
      <rect x={456} y={BY} width="16" height={830} fill="#8b5a36" stroke={CAFE_INK} strokeWidth="2" />
      <CafeWindow x={652} y={40} w={130} h={200} />
      <polygon points="652,40 782,40 620,450 380,450" fill="#fff0c4" opacity=".16" />
      <Chalkboard x={30} y={26} w={112} h={116} />
      <Chalkboard x={152} y={26} w={100} h={96} />
      <g>
        <rect x={280} y={118} width={170} height="9" rx="3" fill="#7a4a2c" stroke={CAFE_INK} strokeWidth="1.8" />
        {[300, 334, 368].map((cx) => (
          <path key={cx} d={`M${cx - 12},${118} h24 l-3,-20 h-18 z`} fill="#fbf6ee" stroke={CAFE_INK} strokeWidth="1.6" strokeLinejoin="round" />
        ))}
        <rect x={398} y={88} width="34" height="30" rx="4" fill="#3a2e28" stroke={CAFE_INK} strokeWidth="1.6" />
        <path d="M404,98 h20 M404,106 h14" stroke="#e5e7eb" strokeWidth="2" strokeLinecap="round" />
      </g>
      <PendantLamp x={330} y={-10} />
      <PendantLamp x={580} y={-30} delay={1.1} />
      {/* back counter + espresso machine */}
      <rect x={BX} y={252} width={1100} height="12" fill="#6e4126" stroke={CAFE_INK} strokeWidth="2" />
      <EspressoMachine x={40} y={160} />
      <rect x={182} y={212} width="34" height="40" rx="6" fill="#2d2d33" stroke={CAFE_INK} strokeWidth="1.8" />
      <Maya x={420} y={196} s={0.62} pose="counter" mood={mood} />
      {/* front counter */}
      <rect x={BX} y={326} width={BW} height="14" rx="3" fill="#a46a3e" stroke={CAFE_INK} strokeWidth="2.2" />
      <rect x={BX} y={340} width={BW} height={700} fill="url(#cm-planks)" />
      <rect x={BX} y={340} width={BW} height="8" fill="#5f3720" opacity=".5" />
      <PastryCase x={486} y={238} w={176} h={86} />
      <MayaCounterHands x={420} y={196} s={0.62} />
      <Laptop x={306} y={326} glow={working} />
      <TakeawayCup x={232} y={326} />
      <Cup x={190} y={326} />
      <g>
        <path d="M118,326 L112,280 L158,280 L152,326 Z" fill="#c9a476" stroke={CAFE_INK} strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="135" cy="302" r="8" fill="#7a3e22" />
      </g>
      <Stool x={300} y={392} />
      <Stool x={560} y={392} />
    </g>
  );
}

/** Panel 2 — dramatic foreground close-up: Maya smiling, holding her phone up to the viewer, warm bokeh behind. */
export function MayaPhoneCloseScene({ mood }) {
  const p = m2Phone;
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  const bokeh = [
    [80, 60, 40, '#ffe4a8', 0.4],
    [700, 70, 52, '#fff1c8', 0.35],
    [760, 300, 34, '#ffd28a', 0.35],
    [420, 30, 22, '#fff6dc', 0.5],
    [60, 330, 60, '#ffbf73', 0.25],
    [380, 400, 28, '#ffe0a0', 0.3],
  ];
  return (
    <g>
      <rect x={BX} y={BY} width={BW} height={BH} fill="url(#cm-sunset)" />
      {bokeh.map(([x, y, r, c, o], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={c} opacity={o} className="comic-glow" style={{ animationDelay: `${i * 0.5}s` }} />
      ))}
      <Maya x={548} y={170} s={1.72} pose="none" mood={mood === 'thought' ? 'speech' : mood} />
      {/* impact lines */}
      <g stroke="#fff8e6" strokeWidth="4" strokeLinecap="round" opacity=".9">
        <path d="M352,96 L372,78" />
        <path d="M360,124 L388,116" />
        <path d="M344,70 L352,48" />
      </g>
      <Sparkle x={380} y={160} r={12} />
      <Sparkle x={120} y={70} r={9} delay={0.8} />
      {/* foreground phone in hand (drawn in the phone's own tilted frame) */}
      <g transform={`rotate(${p.rot} ${cx} ${cy})`}>
        <rect x={p.x - 6} y={p.y - 6} width={p.w + 12} height={p.h + 12} rx="34" fill="#9fdcff" opacity=".35" className="comic-glow" />
      </g>
      {/* hand + forearm are pixel art like the characters; the phone itself stays a smooth prop */}
      <PixelArt x={150} y={290} w={300} h={430} cell={5} ink={HAND_INK}>
        <g transform={`rotate(${p.rot} ${cx} ${cy})`}>
          {/* forearm from the sleeve cuff, tapering wrist, heel of the palm behind the phone's lower-right corner */}
          <path d="M244,640 C250,580 260,520 266,472 L342,466 C346,520 356,580 366,640 Z" fill="#fcdcc4" stroke={HAND_INK} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M326,470 C332,530 340,580 350,640 L366,640 C356,580 346,520 342,466 Z" fill="#f0b996" />
          <path d="M262,476 C246,456 222,446 196,438 C176,430 168,400 172,370 L320,330 C344,346 358,382 356,414 C354,440 348,458 342,468 Z" fill="#fcdcc4" stroke={HAND_INK} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M214,440 C250,454 296,456 334,442" fill="none" stroke="#f0b996" strokeWidth="5" strokeLinecap="round" />
          <path d="M204,600 C218,560 240,548 262,546 L350,546 C374,556 390,580 396,620 L396,700 L204,700 Z" fill="#fbf7ef" stroke={HAND_INK} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M232,566 C268,558 330,558 380,570" fill="none" stroke="#e7dfd1" strokeWidth="5" strokeLinecap="round" />
        </g>
      </PixelArt>
      <g transform={`rotate(${p.rot} ${cx} ${cy})`}>
        {/* phone */}
        <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="28" fill="#2f3a52" stroke="#151826" strokeWidth="3" />
        <rect x={p.x + 4} y={p.y + 4} width="5" height={p.h - 40} rx="2.5" fill="#5d6e96" />
        <rect x={p.screen.x} y={p.screen.y} width={p.screen.w} height={p.screen.h} rx="14" fill="url(#cm-phone-screen)" />
        <rect x={cx - 22} y={p.y + 12} width="44" height="7" rx="3.5" fill="#151826" />
        <rect x={cx - 26} y={p.y + p.h - 26} width="52" height="10" rx="5" fill="#475569" />
      </g>
      <PixelArt x={90} y={150} w={300} h={300} cell={5} ink={HAND_INK}>
        <g transform={`rotate(${p.rot} ${cx} ${cy})`}>
          {/* four fingers wrapping the left bezel, each with a soft shadow on the phone */}
          {M2_FINGERS.map(([c, h, tip]) => {
            const d = `M150,${c - h} C140,${c - h - 1} 128,${c - h * 0.62} 126,${c} C128,${c + h * 0.62} 140,${c + h + 1} 150,${c + h} L${tip - 6},${c + h * 0.78} C${tip - 1},${c + h * 0.7} ${tip + 2},${c + h * 0.3} ${tip + 2},${c} C${tip + 2},${c - h * 0.4} ${tip - 1},${c - h * 0.8} ${tip - 6},${c - h * 0.85} Z`;
            return (
              <g key={c}>
                <path d={d} transform="translate(3 4)" fill="#0b1020" opacity=".28" />
                <path d={d} fill="#fcdcc4" stroke={HAND_INK} strokeWidth="2.4" strokeLinejoin="round" />
                <path d={`M128,${c + h * 0.3} C134,${c + h * 0.75} 142,${c + h * 0.9} 149,${c + h * 0.92}`} fill="none" stroke="#f0b996" strokeWidth="3" strokeLinecap="round" />
                <path d={`M150,${c - h + 1.5} C147,${c - 4} 147,${c + 4} 150,${c + h - 1.5}`} fill="none" stroke={HAND_INK} strokeWidth="1.3" opacity=".55" />
                <path d={`M${tip - 4},${c - h * 0.45} C${tip - 1},${c - h * 0.35} ${tip},${c - h * 0.1} ${tip - 0.5},${c + h * 0.05}`} fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
              </g>
            );
          })}
          {/* opposable thumb: thenar webbing from the palm, resting over the right bezel */}
          <path d="M358,420 C362,384 354,346 338,318 C332,306 318,302 312,310 C306,318 311,330 318,340 C326,356 330,384 326,414 Z" transform="translate(3 4)" fill="#0b1020" opacity=".25" />
          <path d="M358,420 C362,384 354,346 338,318 C332,306 318,302 312,310 C306,318 311,330 318,340 C326,356 330,384 326,414 Z" fill="#fcdcc4" stroke={HAND_INK} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M342,334 C350,354 352,380 350,404" fill="none" stroke="#f0b996" strokeWidth="5" strokeLinecap="round" />
          <path d="M314,313 C312,319 316,325 322,323 C326,321 326,315 322,311 C319,309 316,310 314,313 Z" fill="#ffe6d6" stroke={HAND_INK} strokeWidth="1" />
          <path d="M322,344 C326,346 330,346 334,343" fill="none" stroke={HAND_INK} strokeWidth="1.3" opacity=".5" />
        </g>
      </PixelArt>
    </g>
  );
}

/** Panel 3 — three-quarter mid-shot: Maya tapping her phone beside the pickup counter, floating action cards. */
export function MayaPickupScene({ mood, done, working }) {
  const jar = (x, c) => (
    <g key={x}>
      <rect x={x} y={70} width="34" height="40" rx="8" fill="#eef4f2" stroke={CAFE_INK} strokeWidth="1.8" />
      <rect x={x + 4} y={84} width="26" height="22" rx="5" fill={c} />
      <rect x={x - 2} y={62} width="38" height="10" rx="3" fill="#7a4a2c" stroke={CAFE_INK} strokeWidth="1.6" />
    </g>
  );
  return (
    <g>
      <rect x={BX} y={BY} width={BW} height={BH} fill="url(#cm-cafe-wall)" />
      <rect x={BX} y={300} width={BW} height={700} fill="url(#cm-floor)" />
      <polygon points="-60,-40 120,-40 420,450 120,450" fill="#fff4cf" opacity=".22" />
      <PendantLamp x={150} y={-40} />
      <PendantLamp x={760} y={-60} delay={0.9} />
      <rect x={460} y={108} width={1200} height="10" rx="3" fill="#7a4a2c" stroke={CAFE_INK} strokeWidth="1.8" />
      {[480, 530, 580, 630, 680, 730].map((x, i) => jar(x, ['#7a2e2a', '#c0503e', '#93a24f', '#c47a3e', '#5a7a3a', '#8a3a46'][i]))}
      {/* pickup counter */}
      <rect x={470} y={298} width={1300} height="14" rx="3" fill="#a46a3e" stroke={CAFE_INK} strokeWidth="2.2" />
      <rect x={470} y={312} width={1300} height={700} fill="url(#cm-planks)" />
      <PastryCase x={520} y={226} w={236} h={70} />
      <g>
        <path d="M778,298 L772,250 L812,250 L806,298 Z" fill="#fbf4e8" stroke={CAFE_INK} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M773,264 h38 l-1,16 h-36 z" fill="#2f7d4c" />
      </g>
      <Maya x={290} y={170} s={1.05} pose="tap" mood={mood} />
      {(working || done) && (
        <g>
          <path d="M318,330 C360,280 400,230 440,180" fill="none" stroke="#fde68a" strokeWidth="3" strokeDasharray="4 10" strokeLinecap="round" className="comic-dash" />
          <circle cx="306" cy="350" r="30" fill="url(#cm-lamp-glow)" className="comic-glow" />
        </g>
      )}
      <Sparkle x={420} y={290} r={11} />
      <Sparkle x={430} y={120} r={8} delay={0.6} />
      {done && (
        <>
          <Sparkle x={712} y={150} r={12} delay={0.2} color="#bbf7d0" />
          <Sparkle x={724} y={214} r={9} delay={0.9} color="#bbf7d0" />
        </>
      )}
    </g>
  );
}

/** Panel 4 — wide with wall board: framed café roadmap (85% bar) + pinned weekly digest, greenery, Maya beaming. */
export function MayaRoadmapScene({ mood, done }) {
  const b = m4Board;
  const bar = m4Bar;
  const d = m4Digest;
  return (
    <g>
      <rect x={BX} y={BY} width={BW} height={BH} fill="url(#cm-cafe-wall)" />
      <rect x={BX} y={330} width={BW} height="10" fill="#7a4a2c" />
      <rect x={BX} y={340} width={BW} height={700} fill="url(#cm-floor)" />
      <rect x={-300} y={240} width={420} height={100} fill="url(#cm-brick)" />
      <CafeWindow x={668} y={50} w={120} h={180} />
      <polygon points="668,50 788,50 760,450 560,450" fill="#fff1c4" opacity=".14" />
      {/* background café tables */}
      <g opacity=".75">
        <rect x={700} y={276} width="120" height="10" rx="4" fill="#8a5432" stroke={CAFE_INK} strokeWidth="1.6" />
        <rect x={754} y={286} width="10" height="60" fill="#5f3720" />
        <path d="M680,262 v80 M680,300 h24 v42" fill="none" stroke="#5f3720" strokeWidth="6" strokeLinecap="round" />
      </g>
      <PendantLamp x={640} y={-30} />
      {/* framed roadmap board */}
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="10" fill="#7a4a2c" stroke={CAFE_INK} strokeWidth="2.4" />
      <rect x={b.x + 10} y={b.y + 10} width={b.w - 20} height={b.h - 20} rx="5" fill="#fffaf0" />
      <circle cx={b.x + 18} cy={b.y + 18} r="4" fill="#dc2626" />
      <circle cx={b.x + b.w - 18} cy={b.y + 18} r="4" fill="#dc2626" />
      <rect x={bar.x} y={bar.y} width={bar.w} height={bar.h} rx={bar.h / 2} fill="#e7dfcf" stroke={CAFE_INK} strokeWidth="1.4" />
      {done ? (
        <rect key="fill" className="comic-bar" x={bar.x} y={bar.y} width={bar.w * 0.85} height={bar.h} rx={bar.h / 2} fill="#22c55e" />
      ) : (
        <rect x={bar.x} y={bar.y} width={bar.w * 0.85} height={bar.h} rx={bar.h / 2} fill="#94a3b8" opacity=".35" />
      )}
      <g>
        <path d={`M${b.x + 34},${b.y + 132} V${b.y + 222}`} stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
        {[
          [132, '#22c55e'],
          [176, '#f97316'],
          [220, '#94a3b8'],
        ].map(([dy, c]) => (
          <g key={dy}>
            <circle cx={b.x + 34} cy={b.y + dy} r="7" fill={c} stroke={CAFE_INK} strokeWidth="1.4" />
            <path d={`M${b.x + 50},${b.y + dy - 3} H${b.x + 150} M${b.x + 50},${b.y + dy + 5} H${b.x + 120}`} stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />
          </g>
        ))}
      </g>
      <g transform={`rotate(4 ${d.x + d.w / 2} ${d.y + d.h / 2})`}>
        <rect x={d.x} y={d.y} width={d.w} height={d.h} rx="4" fill="#ffffff" stroke={CAFE_INK} strokeWidth="1.8" />
        <rect x={d.x} y={d.y} width={d.w} height="30" rx="4" fill={done ? '#dcfce7' : '#f1f5f9'} />
        {[44, 56, 68, 80, 92].map((dy) => (
          <path key={dy} d={`M${d.x + 12},${d.y + dy} H${d.x + d.w - 16 - (dy % 24)}`} stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
        ))}
        <circle cx={d.x + d.w / 2} cy={d.y - 2} r="5" fill="#dc2626" />
      </g>
      <Monstera x={66} y={360} s={1.1} />
      <Maya x={566} y={180} s={1.05} pose="down" mood={done ? 'joy' : mood} />
      {done && (
        <>
          <Sparkle x={bar.x + bar.w * 0.85} y={bar.y - 14} r={12} />
          <Sparkle x={448} y={120} r={9} delay={0.6} color="#bbf7d0" />
        </>
      )}
    </g>
  );
}

/* ------------------------------------------------------------ ALEX ------------------------------------------------------------ */
const SKYLINE = [
  [-20, 200, 60],
  [44, 150, 50],
  [98, 220, 44],
  [146, 170, 62],
  [212, 120, 46],
  [262, 196, 58],
  [324, 160, 44],
  [372, 210, 60],
];
const STARS = [
  [40, 50],
  [96, 92],
  [140, 40],
  [190, 74],
  [236, 36],
  [300, 60],
  [352, 96],
  [70, 120],
  [262, 110],
];

function NightWindow({ x, y, w, h, ink = NIGHT_INK }) {
  return (
    <g>
      <rect x={x - 10} y={y - 10} width={w + 20} height={h + 20} rx="8" fill="#2c3360" stroke={ink} strokeWidth="2.2" />
      <svg x={x} y={y} width={w} height={h} viewBox={`0 0 ${w} ${h}`} overflow="hidden">
        <rect width={w} height={h} fill="url(#cm-night-sky)" />
        <circle cx={w * 0.8} cy={h * 0.18} r="16" fill="#fef3c7" />
        <circle cx={w * 0.8 + 6} cy={h * 0.18 - 4} r="14" fill="#1b2257" />
        {STARS.map(([sx, sy], i) => (
          <circle key={i} cx={(sx / 400) * w} cy={(sy / 300) * h * 0.7} r="1.6" fill="#ffffff" className="comic-glow" style={{ animationDelay: `${i * 0.35}s` }} />
        ))}
        {SKYLINE.map(([bx, top, bw], i) => {
          const X = (bx / 400) * w;
          const T = (top / 300) * h;
          const W = (bw / 400) * w;
          return (
            <g key={i}>
              <rect x={X} y={T} width={W} height={h - T} fill={i % 2 ? '#141a3d' : '#0f1432'} />
              {Array.from({ length: Math.floor((h - T - 12) / 16) }, (_, r) =>
                Array.from({ length: Math.max(1, Math.floor((W - 8) / 12)) }, (_, c) =>
                  (r * 3 + c + i) % 3 === 0 ? <rect key={`${r}-${c}`} x={X + 6 + c * 12} y={T + 10 + r * 16} width="5" height="7" rx="1" fill={(r + i) % 4 ? '#ffd27a' : '#7fe7ff'} opacity=".85" /> : null,
                ),
              )}
            </g>
          );
        })}
      </svg>
      <rect x={x + w / 2 - 4} y={y} width="8" height={h} fill="#2c3360" />
      <rect x={x - 18} y={y + h + 6} width={w + 36} height="12" rx="4" fill="#323a6c" stroke={ink} strokeWidth="2" />
    </g>
  );
}

function CodeLines({ x, y, w, rows, seed = 1 }) {
  const cols = ['#c792ea', '#89ddff', '#c3e88d', '#f78c6c', '#ffcb6b', '#64748b'];
  return Array.from({ length: rows }, (_, i) => {
    const indent = ((i * 7 + seed) % 4) * 8;
    const len = 30 + ((i * 37 + seed * 13) % Math.max(10, w - indent - 30));
    return <path key={i} d={`M${x + indent},${y + i * 11} h${Math.min(len, w - indent)}`} stroke={cols[(i + seed) % cols.length]} strokeWidth="4" strokeLinecap="round" />;
  });
}

function Monitor({ x, y, w, h, ink = NIGHT_INK, seed = 1, lit = false }) {
  return (
    <g>
      <rect x={x - 10} y={y - 10} width={w + 20} height={h + 20} rx="18" fill="#60a5fa" opacity=".18" className="comic-glow" />
      <rect x={x} y={y} width={w} height={h} rx="8" fill="#1a1f33" stroke={ink} strokeWidth="2.4" />
      <rect x={x + 6} y={y + 6} width={w - 12} height={h - 12} rx="4" fill={lit ? '#1d4ed8' : 'url(#cm-screen-code)'} />
      {lit ? (
        <g>
          <rect x={x + 18} y={y + 20} width={w * 0.5} height="8" rx="4" fill="#ffffff" />
          <rect x={x + 18} y={y + 38} width={w * 0.7} height="5" rx="2.5" fill="#bfdbfe" />
          <rect x={x + 18} y={y + 50} width={w * 0.6} height="5" rx="2.5" fill="#bfdbfe" />
        </g>
      ) : (
        <CodeLines x={x + 16} y={y + 18} w={w - 32} rows={Math.floor((h - 30) / 11)} seed={seed} />
      )}
      <path d={`M${x + w / 2 - 8},${y + h} h16 l6,28 h-28 z`} fill="#2a2f4a" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <rect x={x + w / 2 - 30} y={y + h + 26} width="60" height="8" rx="4" fill="#2a2f4a" stroke={ink} strokeWidth="2" />
    </g>
  );
}

function Keyboard({ x, y, w, ink = NIGHT_INK, glow = '#22d3ee' }) {
  const keys = Math.floor((w - 16) / 15);
  return (
    <g>
      <path d={`M${x + 10},${y} H${x + w - 10} L${x + w},${y + 26} H${x} Z`} fill="#1f2333" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
      {[0, 1].map((r) => (
        <path key={r} d={`M${x + 14 + r * 4},${y + 8 + r * 9} H${x + w - 14 - r * 4}`} stroke="#3a4060" strokeWidth="5" strokeDasharray={`${keys > 0 ? 11 : 0} 4`} strokeLinecap="round" />
      ))}
      <path d={`M${x + 4},${y + 27} H${x + w - 4}`} stroke={glow} strokeWidth="2.5" strokeLinecap="round" className="comic-glow" />
    </g>
  );
}

/** Panel 5 — wide establishing shot: midnight dev studio, Alex chin-on-hand before dual code monitors. */
export function AlexStudioScene({ mood, done, working }) {
  const lit = working || done;
  return (
    <g>
      <rect x={BX} y={BY} width={BW} height={BH} fill="url(#cm-studio-wall)" />
      <NightWindow x={-10} y={30} w={380} h={250} />
      <g transform="translate(40 300)">
        <path d="M-14,0 h28 l-4,24 h-20 z" fill="#8a5a46" stroke={NIGHT_INK} strokeWidth="1.8" />
        <path d="M0,0 C-10,-14 -16,-26 -10,-36 M0,0 C6,-16 14,-24 20,-30 M0,0 C0,-14 2,-26 4,-40" fill="none" stroke="#3f9a58" strokeWidth="5" strokeLinecap="round" />
      </g>
      <rect x={BX} y={380} width={BW} height={600} fill="#121630" />
      {/* chair */}
      <path d="M236,170 C236,140 386,140 386,170 L392,350 H230 Z" fill="#2a2f4a" stroke={NIGHT_INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M260,170 C262,156 360,156 362,170 L364,340 H258 Z" fill="#343a5c" />
      <Alex x={312} y={222} s={0.66} pose="chin" mood={mood} />
      {/* desk */}
      <rect x={150} y={330} width={1400} height="14" rx="4" fill="#3b3550" stroke={NIGHT_INK} strokeWidth="2.2" />
      <rect x={160} y={344} width={1380} height={700} fill="#272238" />
      <rect x={160} y={344} width={1380} height="6" fill="#1a1628" />
      <Monitor x={430} y={170} w={150} h={112} seed={2} />
      <Monitor x={596} y={170} w={150} h={112} seed={5} lit={lit} />
      <Keyboard x={420} y={302} w={150} />
      <ellipse cx="600" cy="318" rx="14" ry="8" fill="#2a2f4a" stroke={NIGHT_INK} strokeWidth="1.8" />
      <g>
        <rect x={764} y={282} width="30" height="36" rx="5" fill="#e8e6f0" stroke={NIGHT_INK} strokeWidth="1.8" />
        <path d="M794,290 c12,0 12,18 0,18" fill="none" stroke={NIGHT_INK} strokeWidth="2" />
        <Steam x={770} y={278} n={2} color="#cbd5ff" />
      </g>
    </g>
  );
}

/** Panel 6 — over-the-shoulder close-up: Alex in profile facing the monitor running the 3-agent AI Council. */
export function AlexCouncilCloseScene({ mood }) {
  const sc = d2Screen;
  return (
    <g>
      <rect x={BX} y={BY} width={BW} height={BH} fill="url(#cm-purple-wall)" />
      <circle cx={280} cy={190} r={300} fill="#8b5cf6" opacity=".12" />
      <rect x={sc.x - 26} y={sc.y - 26} width={sc.w + 52} height={sc.h + 52} rx="30" fill="#a5d8ff" opacity=".2" className="comic-glow" />
      <rect x={sc.x - 16} y={sc.y - 16} width={sc.w + 32} height={sc.h + 32} rx="18" fill="#1a1d2e" stroke={NIGHT_INK} strokeWidth="2.6" />
      <rect x={sc.x} y={sc.y} width={sc.w} height={sc.h} rx="8" fill="#eef5ff" />
      <rect x={sc.x} y={sc.y} width={sc.w} height="22" rx="8" fill="#dbe6f6" />
      {['#f87171', '#fbbf24', '#4ade80'].map((c, i) => (
        <circle key={c} cx={sc.x + 14 + i * 14} cy={sc.y + 11} r="4.5" fill={c} />
      ))}
      <path d={`M${sc.x + sc.w / 2 - 14},${sc.y + sc.h + 16} h28 l10,70 h-48 z`} fill="#2a2f4a" stroke={NIGHT_INK} strokeWidth="2.2" strokeLinejoin="round" />
      <g>
        <rect x={500} y={270} width="44" height="90" rx="10" fill="#1f2333" stroke={NIGHT_INK} strokeWidth="2.2" />
        <circle cx={522} cy={296} r="10" fill="#2f3550" stroke={NIGHT_INK} strokeWidth="1.6" />
        <circle cx={522} cy={330} r="14" fill="#2f3550" stroke={NIGHT_INK} strokeWidth="1.6" />
      </g>
      <Keyboard x={150} y={414} w={300} glow="#a78bfa" />
      <AlexOverShoulder x={640} y={172} s={1.62} mood={mood} />
    </g>
  );
}

/** Panel 7 — dynamic angle: Alex typing before glowing server racks; the push sends a cyan pulse to the servers. */
export function AlexServerScene({ mood, done, working }) {
  const rack = (x) => (
    <g key={x}>
      <rect x={x} y={-40} width="124" height="480" rx="12" fill="#1b1f36" stroke={NIGHT_INK} strokeWidth="2.4" />
      {Array.from({ length: 11 }, (_, i) => (
        <g key={i}>
          <rect x={x + 12} y={-24 + i * 40} width="100" height="30" rx="5" fill="#252a47" stroke="#0f1326" strokeWidth="1.4" />
          <path d={`M${x + 52},${-14 + i * 40} h48 M${x + 52},${-6 + i * 40} h48`} stroke="#151a30" strokeWidth="3" strokeLinecap="round" />
          <circle className="comic-led" cx={x + 22} cy={-10 + i * 40} r="3" fill="#4ade80" style={{ animationDelay: `${(i * 0.37 + x / 100) % 1.3}s` }} />
          <circle className="comic-led" cx={x + 32} cy={-10 + i * 40} r="3" fill="#22d3ee" style={{ animationDelay: `${(i * 0.21 + 0.4) % 1.3}s` }} />
          <circle cx={x + 42} cy={-10 + i * 40} r="3" fill="#10b981" opacity=".6" />
        </g>
      ))}
    </g>
  );
  const pulse = 'M420,250 L470,250 L484,214 L500,292 L516,226 L528,250 L640,250';
  return (
    <g>
      <rect x={BX} y={BY} width={BW} height={BH} fill="#141a33" />
      <circle cx={640} cy={200} r={260} fill="#22d3ee" opacity=".07" />
      {rack(536)}
      {rack(672)}
      <rect x={BX} y={440} width={BW} height={600} fill="#10142a" />
      {/* chair back */}
      <path d="M190,150 C190,100 410,100 410,150 L418,460 H182 Z" fill="#232843" stroke={NIGHT_INK} strokeWidth="2.4" strokeLinejoin="round" />
      <Alex x={300} y={128} s={1} pose="type" mood={mood} />
      {/* desk edge + keyboard (foreground) */}
      <rect x={-400} y={438} width={1400} height={700} rx="8" fill="#2c2843" stroke={NIGHT_INK} strokeWidth="2.4" />
      <ellipse cx={300} cy={452} rx={170} ry={20} fill="#22d3ee" opacity=".16" className="comic-glow" />
      <Keyboard x={164} y={424} w={272} />
      <AlexTypingArms x={300} y={128} s={1} typing={working || !done} />
      {done && (
        <g>
          <circle cx={346} cy={436} r={36} fill="url(#cm-cyan-glow)" />
          <path d="M346,430 C360,360 390,300 420,250" fill="none" stroke="#67e8f9" strokeWidth="3.5" strokeDasharray="10 8" strokeLinecap="round" className="comic-dash" />
          <path d={pulse} pathLength="1" fill="none" stroke="#22d3ee" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" opacity=".25" className="comic-wave" />
          <path d={pulse} pathLength="1" fill="none" stroke="#a5f3fc" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" className="comic-wave" />
          <path d="M628,236 L652,250 L628,264" fill="none" stroke="#a5f3fc" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" className="comic-pop" style={{ animationDelay: '0.9s' }} />
          <circle cx={660} cy={250} r={30} fill="url(#cm-cyan-glow)" className="comic-glow" />
        </g>
      )}
    </g>
  );
}

/** Panel 8 — split-screen finale: Maya in her sunlit café (left), Alex thumbs-up in his studio (right). */
export function AlexSplitFinaleScene() {
  const bn = d4Banner;
  return (
    <g>
      {/* café half */}
      <rect x={BX} y={BY} width={BW} height={BH} fill="url(#cm-cafe-wall)" />
      <rect x={BX} y={330} width={BW} height={700} fill="url(#cm-floor)" />
      <CafeWindow x={40} y={50} w={110} h={170} />
      <polygon points="40,50 150,50 360,450 120,450" fill="#fff1c4" opacity=".16" />
      <PendantLamp x={190} y={-40} />
      <PendantLamp x={330} y={-20} delay={0.7} />
      {/* studio half behind a diagonal cut */}
      <g clipPath="url(#cm-split-studio)">
        <rect x={BX} y={BY} width={BW} height={BH} fill="url(#cm-studio-wall)" />
        <NightWindow x={480} y={40} w={300} h={200} />
        <rect x={BX} y={330} width={BW} height={700} fill="#121630" />
        <Monitor x={676} y={236} w={130} h={86} seed={3} />
      </g>
      <Maya x={226} y={190} s={1.06} pose="twoHand" mood="joy" />
      <g clipPath="url(#cm-split-studio)">
        <Alex x={588} y={190} s={1.06} pose="thumbs" mood="speech" />
      </g>
      <polygon points="434,-500 446,-500 366,1000 354,1000" fill="#fffaf0" />
      <path d="M440,-500 L360,1000" stroke={NIGHT_INK} strokeWidth="3" />
      {/* DevBrief bridge banner (its text is an HTML overlay) */}
      <rect x={bn.x - 6} y={bn.y - 6} width={bn.w + 12} height={bn.h + 12} rx="22" fill="#ffffff" opacity=".35" className="comic-glow" />
      <rect x={bn.x} y={bn.y} width={bn.w} height={bn.h} rx="18" fill="#ffffff" stroke={NIGHT_INK} strokeWidth="3" />
      <Sparkle x={200} y={70} r={12} />
      <Sparkle x={640} y={60} r={10} delay={0.7} color="#a5f3fc" />
      <Sparkle x={420} y={130} r={9} delay={1.3} />
    </g>
  );
}
