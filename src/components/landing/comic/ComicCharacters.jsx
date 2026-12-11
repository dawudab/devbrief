/**
 * Highly detailed anime characters for the comic story stage: drawn as cel-shaded SVG, rendered as pixel art through
 * <PixelArt> (the scenes around them stay smooth vector).
 *
 * Local coordinates: head centre at (0, 0), chin at y≈67, shoulders at y≈105, torso continuing well below the frame
 * (scenes crop it with counters, desks or the stage edge). Place with `x`, `y` (head centre) and `s` (scale).
 * Motion is CSS only: `.comic-breathe` (body), `.comic-blink` (each eye), `.comic-sway` (hair locks), `.comic-glint`.
 */
import { limbPath, endAngle, pixelCell } from '@/components/landing/comic/comicAnatomy';
import { PixelArt } from '@/components/landing/comic/PixelArt';

/**
 * Wraps a character drawn at (x, y, s) in a pixel-art layer. `l`, `r`, `t`, `b` are its local extents (left, right,
 * top, bottom); the torso runs to local y = 700 so tall phone framings never show a cut.
 */
function Sprite({ x, y, s, l, r, t, b = 700, ink, children }) {
  return (
    <PixelArt x={x - l * s} y={y - t * s} w={(l + r) * s} h={(t + b) * s} cell={pixelCell(s)} ink={ink}>
      {children}
    </PixelArt>
  );
}

const SKIN = '#fcdcc4';
const SKIN_SH = '#f0b996';
const BLUSH = '#f59a9c';

const MAYA = { ink: '#2c1a26', hair: '#4d2337', hairHi: '#7d3d59', hairSh: '#2f1222', iris: 'url(#cm-iris-maya)', pupil: '#3a160c' };
const ALEX = { ink: '#151a2c', hair: '#1d2344', hairHi: '#3b4a8f', hairSh: '#0f1329', iris: 'url(#cm-iris-alex)', pupil: '#0e1530' };

/** Gradients shared by every character; render once inside each scene <svg>. */
export function ComicCharacterDefs() {
  return (
    <>
      <linearGradient id="cm-iris-maya" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#4a1c0c" />
        <stop offset="0.55" stopColor="#a1501e" />
        <stop offset="1" stopColor="#f0a040" />
      </linearGradient>
      <linearGradient id="cm-iris-alex" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#141a3c" />
        <stop offset="0.6" stopColor="#3a4f9a" />
        <stop offset="1" stopColor="#7fb2ff" />
      </linearGradient>
      <linearGradient id="cm-phone-screen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f3fbff" />
        <stop offset="1" stopColor="#cfeaff" />
      </linearGradient>
    </>
  );
}

/** Smooth tapered limb (shoulder → elbow → wrist) with a cel-shaded side and an optional sleeve cuff. */
function Limb({ pts, w, fill, shade, ink, cuff }) {
  const [wx, wy] = pts[pts.length - 1];
  const ang = endAngle(pts);
  const cw = w[w.length - 1] + 5;
  return (
    <g>
      <path d={limbPath(pts, w)} fill={fill} stroke={ink} strokeWidth="2.3" strokeLinejoin="round" />
      <path d={limbPath(pts, w.map((v) => v * 0.36), -0.3)} fill={shade} opacity=".75" />
      {cuff && (
        <g transform={`translate(${wx} ${wy}) rotate(${ang})`}>
          <rect x="-9" y={-cw / 2} width="10" height={cw} rx="4" fill={cuff} stroke={ink} strokeWidth="2" />
        </g>
      )}
    </g>
  );
}

/* Hand shapes, drawn with the wrist at (0, 0) and the hand extending towards +y (fingers down). */
const HAND_RELAXED =
  'M-8,0 C-10,6 -12,14 -12,21 C-12.5,29 -11.5,36 -9,39.5 C-7.5,41.5 -5.5,41 -5,38.5 C-4.6,42 -2.8,44 -0.4,44 C2.2,44 3.4,42 3.6,39 C4.3,41.6 6,42.4 7.6,41.4 C9.4,40.2 9.8,37 9.8,34 C10.6,35.6 12,35.4 12.4,33.4 C13,28 12.6,21 11.6,16 C10.6,10 9.6,5 8,0 Z';

const HANDS = {
  /** Back of a relaxed hand: four tapered fingers together, thumb along the side. */
  relaxed: (ink) => (
    <g>
      <path d="M9,5 C14.5,8.5 18.5,14.5 18,20.5 C17.6,24.6 14.4,25.4 13.2,22.6 C12.4,19 11.4,15 9.6,12 Z" fill={SKIN} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d={HAND_RELAXED} fill={SKIN} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M-11,14 C-11.6,22 -11,30 -9,36" fill="none" stroke={SKIN_SH} strokeWidth="3" strokeLinecap="round" opacity=".85" />
      <path d="M-5,38.4 C-5.2,33 -5.4,29 -5.6,25 M3.6,39 C3.6,33 3.4,29 3.2,25 M9.8,34 C9.6,30 9.2,27 8.8,24" fill="none" stroke={ink} strokeWidth="1.3" strokeLinecap="round" opacity=".65" />
      <path d="M-9,21 C-4,23.5 4,23.5 10,20.5" fill="none" stroke={SKIN_SH} strokeWidth="1.6" strokeLinecap="round" />
    </g>
  ),
  /** Loose fist seen from the front (curled fingers), thumb folded across: for resting a chin. */
  fist: (ink) => (
    <g>
      <path d="M-11,0 C-13,8 -14,16 -13.4,24 C-12.8,30.5 -9,33.5 -4,33.5 L6,33.5 C11,33.5 13.8,29.6 13.8,24 C14,16 13,8 11,0 Z" fill={SKIN} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M-12.6,19 C-6,21 6,21 13.4,18" fill="none" stroke={ink} strokeWidth="1.4" opacity=".6" />
      <path d="M-6,20.5 V32 M0.5,21 V33 M7,20.5 V32" stroke={ink} strokeWidth="1.3" strokeLinecap="round" opacity=".55" />
      <path d="M12,7 C7,11 1,13.5 -5,13.5 C-8,13.5 -8.6,10.6 -6,10 C-1,9.5 4,8 9,4 Z" fill={SKIN} stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M-12,8 C-12.6,14 -12.6,20 -11.6,26" fill="none" stroke={SKIN_SH} strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  /** Thumbs-up: origin at the fist's centre, thumb pointing up (-y), wrist at y ≈ +19. */
  thumbsUp: (ink) => (
    <g>
      <path d="M-14,-8 C-16,0 -16,12 -12,17 C-7,21 7,21 11,16 C14.5,11 15,-2 12,-8 C8,-12 -10,-12 -14,-8 Z" fill={SKIN} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M-13.6,-1 C-6,0.5 2,0.5 10.5,-1.5 M-13.6,6 C-6,7.5 2,7.5 11.5,5 M-12.4,12.4 C-6,13.6 2,13.6 10,11.4" fill="none" stroke={ink} strokeWidth="1.4" strokeLinecap="round" opacity=".6" />
      <path d="M11,-6 C13,0 13,8 10.6,14" fill="none" stroke={SKIN_SH} strokeWidth="3" strokeLinecap="round" />
      <path d="M-6,-9 C-8,-22 -6,-34 0,-37 C6,-39 9,-33 8,-25 C7.5,-19 7,-14 7,-9.5 Z" fill={SKIN} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M-0.4,-35.2 C-2,-32 -1,-29 2,-29 C4.6,-29 5.4,-32 4,-35 C2.6,-36.6 0.6,-36.6 -0.4,-35.2 Z" fill="#ffe6d6" stroke={ink} strokeWidth="0.9" />
    </g>
  ),
  /** Index finger extended (tapping a screen), other fingers curled. */
  point: (ink) => (
    <g>
      <path d="M9,6 C13,9 14.6,14 13.8,18 C13.2,20.6 10.6,20.6 10,18.6" fill={SKIN} stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M-10,0 C-12,8 -12.4,16 -10.6,22 C-8.4,27.6 4,28 7.6,23 C10.4,18 10.6,8 9,0 Z" fill={SKIN} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M-9.6,20 C-6,23 -1,23 3,21 M-3.6,23.4 V27" fill="none" stroke={ink} strokeWidth="1.3" strokeLinecap="round" opacity=".6" />
      <path d="M3,18 C3.2,28 4,37 4.8,44 C5.3,47.6 9.7,47.6 10,44 C10.4,36 10.4,27 10,18 Z" fill={SKIN} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d="M4.2,31 C6,32 8,32 9.8,31" fill="none" stroke={SKIN_SH} strokeWidth="1.2" />
      <ellipse cx="7.4" cy="43.4" rx="1.9" ry="2.5" fill="#ffe6d6" />
    </g>
  ),
  /** A single thumb pressed on the front of something (phone grip): base at (0,0), pointing -y. */
  thumb: (ink) => (
    <g>
      <path d="M-5,2 C-6,-5 -5.4,-12 -3.4,-15.6 C-1.8,-18.4 2.6,-18.4 4,-15.6 C5.6,-12 5.8,-5 5,2 Z" fill={SKIN} stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
      <ellipse cx="0.3" cy="-13.6" rx="2" ry="2.6" fill="#ffe6d6" />
      <path d="M-3.6,-4 C-1.5,-3 1.5,-3 3.8,-4" fill="none" stroke={SKIN_SH} strokeWidth="1.2" />
    </g>
  ),
};

/** Places a hand: `rot` turns the +y pointing hand, `flip` mirrors it (other hand), `sy` foreshortens it. */
function Hand({ kind = 'relaxed', x, y, rot = 0, k = 1, sy = 1, flip = false, ink, className, style }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${flip ? -k : k} ${k * sy})`}>
      <g className={className} style={style}>
        {HANDS[kind](ink)}
      </g>
    </g>
  );
}

/* ------------------------------------------------------------ faces ------------------------------------------------------------ */
const FACE = 'M-50,-30 C-52,0 -48,22 -36,40 C-24,56 -10,66 0,67 C10,66 24,56 36,40 C48,22 52,0 50,-30 C48,-72 -48,-72 -50,-30 Z';

/** One anime eye, drawn as the viewer-left eye; the right one is mirrored. */
function Eye({ c, kind }) {
  if (kind === 'closed') {
    return <path d="M-14,4 C-8,-6 8,-6 14,4" fill="none" stroke={c.ink} strokeWidth="3.4" strokeLinecap="round" />;
  }
  return (
    <g className="comic-blink">
      <path d="M-15,-3 C-11,-12 9,-14 14,-6 C15,2 13,9 9,12 C2,15 -9,14 -13,9 C-15,5 -16,0 -15,-3 Z" fill="#ffffff" />
      <ellipse cx="1" cy="1.5" rx="9.5" ry="11" fill={c.iris} />
      <ellipse cx="1" cy="3" rx="4.6" ry="6.4" fill={c.pupil} />
      <ellipse cx="1" cy="8" rx="5.5" ry="3" fill="#ffffff" opacity=".22" />
      <circle cx="-3" cy="-3" r="3.6" fill="#ffffff" />
      <circle cx="5" cy="6.5" r="1.6" fill="#ffffff" />
      {kind === 'tired' && <path d="M-18,-16 L18,-16 L18,-2 C6,-4 -6,-4 -18,-1 Z" fill={SKIN} />}
      <path d={kind === 'tired' ? 'M-17,-1 C-6,-4 6,-4 17,-2' : 'M-17,0 C-14,-10 -4,-15 6,-14 C11,-13 15,-9 17,-5'} fill="none" stroke={c.ink} strokeWidth="3.6" strokeLinecap="round" />
      <path d="M-17,0 L-21,-3.5" stroke={c.ink} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M-11,12 C-4,15 5,14 10,11" fill="none" stroke={c.ink} strokeWidth="1.3" opacity=".55" strokeLinecap="round" />
    </g>
  );
}

const BROWS = {
  puzzled: ['M-36,-22 C-30,-27 -20,-27 -12,-23', 'M12,-28 C18,-30 28,-28 35,-22'],
  happy: ['M-35,-25 C-28,-31 -18,-31 -11,-27', 'M11,-27 C18,-31 28,-31 35,-25'],
  tired: ['M-36,-19 C-29,-22 -19,-22 -12,-20', 'M12,-20 C19,-22 29,-22 36,-19'],
};
const MOUTHS = {
  open: (ink) => (
    <g>
      <path d="M-10,37 C-6,48 6,48 10,37 C4,39.5 -4,39.5 -10,37 Z" fill="#83303a" stroke={ink} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M-5,43.5 C-2,46.5 3,46.5 5,43.5 C2,41.5 -2,41.5 -5,43.5 Z" fill="#ec7b83" />
    </g>
  ),
  grin: (ink) => (
    <g>
      <path d="M-13,35 C-7,48 7,48 13,35 C5,37.5 -5,37.5 -13,35 Z" fill="#ffffff" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M-9,41.5 C-3,44 3,44 9,41.5" fill="none" stroke="#d9cfd6" strokeWidth="1.2" />
    </g>
  ),
  smile: (ink) => <path d="M-8,39 C-3,43.5 3,43.5 8,39" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />,
  puzzled: (ink) => <path d="M-7,42 C-4,40 -1,40.5 2,42 C4,43 6,42.5 8,41" fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />,
  flat: (ink) => <path d="M-6,42 C-2,41 2,41 6,42" fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />,
};

function Face({ c, eyes = 'open', brows = 'happy', mouth = 'smile', sweat = false }) {
  const [bl, br] = BROWS[brows];
  return (
    <g>
      <ellipse cx="-50" cy="8" rx="7" ry="11" fill={SKIN} stroke={c.ink} strokeWidth="2" />
      <ellipse cx="50" cy="8" rx="7" ry="11" fill={SKIN} stroke={c.ink} strokeWidth="2" />
      <path d={FACE} fill={SKIN} stroke={c.ink} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M-50,-30 C-30,-12 30,-12 50,-30 L50,-12 C30,-2 -30,-2 -50,-12 Z" fill={SKIN_SH} opacity=".55" />
      <path d="M34,8 C40,26 34,40 22,52 C30,38 34,24 34,8 Z" fill={SKIN_SH} opacity=".6" />
      <ellipse cx="-29" cy="25" rx="9" ry="4" fill={BLUSH} opacity=".45" />
      <ellipse cx="29" cy="25" rx="9" ry="4" fill={BLUSH} opacity=".45" />
      <g transform="translate(-23 5)">
        <Eye c={c} kind={eyes} />
      </g>
      <g transform="translate(23 5) scale(-1 1)">
        <Eye c={c} kind={eyes} />
      </g>
      <path d={bl} fill="none" stroke={c.hairSh} strokeWidth="2.8" strokeLinecap="round" />
      <path d={br} fill="none" stroke={c.hairSh} strokeWidth="2.8" strokeLinecap="round" />
      <path d="M1,19 C-1,24 -2,27 1.5,28" fill="none" stroke={c.ink} strokeWidth="1.4" strokeLinecap="round" opacity=".7" />
      {MOUTHS[mouth](c.ink)}
      {sweat && <path d="M44,-22 C48,-14 50,-10 46,-6 C42,-4 40,-10 44,-22 Z" fill="#bfe8ff" stroke={c.ink} strokeWidth="1.4" />}
    </g>
  );
}

/* ------------------------------------------------------------ Maya ------------------------------------------------------------ */
function MayaHairBack({ rim }) {
  const c = MAYA;
  return (
    <g>
      <path
        d="M-60,-40 C-66,-98 66,-98 60,-40 C66,-8 70,30 74,62 C76,80 70,94 60,100 C62,88 58,80 52,78 C56,90 50,100 40,104 C44,90 44,72 42,52 L-42,52 C-44,72 -44,90 -40,104 C-50,100 -56,90 -52,78 C-58,80 -62,88 -60,100 C-70,94 -76,80 -74,62 C-70,30 -66,-8 -60,-40 Z"
        fill={c.hairSh}
        stroke={c.ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {rim && <path d="M-66,-30 C-70,10 -72,50 -72,72" fill="none" stroke={rim} strokeWidth="3" strokeLinecap="round" opacity=".8" />}
    </g>
  );
}

function MayaHairFront({ rim }) {
  const c = MAYA;
  return (
    <g>
      <g className="comic-sway">
        <path d="M-56,-12 C-63,20 -62,52 -52,80 C-50,62 -46,40 -45,16 Z" fill={c.hair} stroke={c.ink} strokeWidth="2.2" strokeLinejoin="round" />
      </g>
      <g className="comic-sway" style={{ animationDelay: '-2.2s' }}>
        <path d="M56,-12 C63,20 62,52 52,80 C50,62 46,40 45,16 Z" fill={c.hair} stroke={c.ink} strokeWidth="2.2" strokeLinejoin="round" />
      </g>
      <path
        d="M-58,-22 C-66,-74 -30,-96 4,-94 C40,-92 66,-70 60,-22 C58,-8 56,4 54,14 C50,2 46,-8 40,-14 C40,-4 36,6 30,12 C30,-2 26,-14 20,-22 C16,-10 8,-2 -2,2 C2,-8 2,-18 -2,-26 C-8,-14 -18,-6 -30,-2 C-24,-10 -22,-18 -22,-24 C-30,-14 -40,-6 -50,-2 C-50,6 -52,20 -56,34 C-60,20 -60,-4 -58,-22 Z"
        fill={c.hair}
        stroke={c.ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M-40,-64 C-20,-75 20,-75 40,-64 C30,-62 20,-60 14,-55 L10,-62 L4,-55 L-2,-62 L-8,-55 C-18,-60 -30,-62 -40,-64 Z" fill={c.hairHi} opacity=".85" />
      <path d="M-30,-40 C-26,-30 -24,-22 -22,-14 M12,-44 C16,-34 18,-26 20,-20" fill="none" stroke={c.hairSh} strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
      {rim && <path d="M-46,-80 C-58,-70 -64,-50 -62,-30" fill="none" stroke={rim} strokeWidth="3" strokeLinecap="round" opacity=".85" />}
    </g>
  );
}

function MayaTorso() {
  const ink = MAYA.ink;
  return (
    <g>
      <path d="M-13,52 L-13,88 C-6,94 6,94 13,88 L13,52 Z" fill={SKIN} stroke={ink} strokeWidth="2" />
      <path d="M-13,56 C-6,68 6,68 13,56 L13,70 C6,76 -6,76 -13,70 Z" fill={SKIN_SH} />
      <path
        d="M-14,80 C-34,84 -62,90 -76,104 C-88,118 -90,150 -92,700 L92,700 C90,150 88,118 76,104 C62,90 34,84 14,80 C8,92 -8,92 -14,80 Z"
        fill="#fbf7ef"
        stroke={ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M58,94 C80,106 86,130 88,170 L90,700 L70,700 C72,300 70,150 58,94 Z" fill="#e7dfd1" />
      <path d="M-38,118 L38,118 C40,200 42,300 46,700 L-46,700 C-42,300 -40,200 -38,118 Z" fill="#2f7d4c" stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M18,118 L38,118 C40,200 42,300 46,700 L28,700 Z" fill="#246640" />
      <path d="M-40,120 L-33,120 L-13,85 L-20,83 Z M40,120 L33,120 L13,85 L20,83 Z" fill="#2f7d4c" stroke={ink} strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="-24" y="182" width="48" height="30" rx="6" fill="none" stroke="#1d5634" strokeWidth="2" />
      <circle cx="0" cy="142" r="7" fill="#efdfae" stroke="#1d5634" strokeWidth="1.6" />
      <path d="M-3,142 l2.2,2.2 4,-4.4" fill="none" stroke="#2f7d4c" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
}

const TEE = '#fbf7ef';
function Sleeve({ side, ink }) {
  // Short tee sleeve; side = -1 (viewer-left) or 1.
  return <path transform={`scale(${side} 1)`} d="M-74,102 C-90,110 -100,128 -102,150 L-74,156 C-74,140 -72,124 -66,112 Z" fill={TEE} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />;
}

/** Phone held in a hand: local origin at the phone centre. */
export function Phone({ x, y, rot = 0, w = 34, h = 62, glow = true, ink = '#1b1b2a' }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      {glow && <rect x={-w / 2 - 8} y={-h / 2 - 8} width={w + 16} height={h + 16} rx="14" fill="#9fdcff" opacity=".35" className="comic-glow" />}
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="7" fill="#2b3346" stroke={ink} strokeWidth="2.2" />
      <rect x={-w / 2 + 3} y={-h / 2 + 5} width={w - 6} height={h - 10} rx="4" fill="url(#cm-phone-screen)" />
      <rect x={-w / 2 + 7} y={-h / 2 + 11} width={w * 0.5} height="3" rx="1.5" fill="#2563eb" />
      <rect x={-w / 2 + 7} y={-h / 2 + 18} width={w - 14} height="2.4" rx="1.2" fill="#94a3b8" />
      <rect x={-w / 2 + 7} y={-h / 2 + 23} width={w - 18} height="2.4" rx="1.2" fill="#94a3b8" />
      <rect x={-w / 2 + 7} y={h / 2 - 18} width={w - 14} height="8" rx="4" fill="#22c55e" />
    </g>
  );
}

/**
 * Maya. `pose`: 'counter' (hands resting on the counter), 'tap' (cradling her phone, index tapping), 'down' (arms
 * relaxed at her sides), 'twoHand' (two-hand phone grip at chest height), 'none' (arms out of frame).
 * `mood`: 'thought' | 'speech' | 'joy'.
 */
export function Maya({ x, y, s = 1, pose = 'down', mood = 'thought', rim = '#ffc477' }) {
  const ink = MAYA.ink;
  const face =
    mood === 'joy'
      ? { eyes: 'closed', brows: 'happy', mouth: 'open' }
      : mood === 'speech'
        ? { eyes: 'open', brows: 'happy', mouth: 'open' }
        : { eyes: 'open', brows: 'puzzled', mouth: 'puzzled', sweat: true };
  const W = [23, 17, 12.5];
  const arm = (pts) => <Limb pts={pts} w={W} fill={SKIN} shade={SKIN_SH} ink={ink} />;
  return (
    <Sprite x={x} y={y} s={s} l={130} r={130} t={102} ink={ink}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <g className="comic-breathe">
          <MayaHairBack rim={rim} />
          <MayaTorso />
          {pose === 'down' && (
            <>
              {arm([[-84, 118], [-100, 204], [-94, 284]])}
              {arm([[84, 118], [100, 204], [94, 284]])}
              <Hand x={-94} y={282} rot={6} k={0.95} ink={ink} />
              <Hand x={94} y={282} rot={-6} k={0.95} flip ink={ink} />
            </>
          )}
          <Face c={MAYA} {...face} />
          <MayaHairFront rim={rim} />
          {pose === 'counter' && (
            <>
              {arm(COUNTER_ARMS[0])}
              {arm(COUNTER_ARMS[1])}
            </>
          )}
          {pose === 'tap' && (
            <>
              {arm([[84, 118], [100, 198], [46, 214]])}
              <Hand x={46} y={212} rot={144} k={0.95} flip ink={ink} />
              <Phone x={18} y={176} rot={-14} />
              <Hand kind="thumb" x={40} y={196} rot={-27} k={0.95} ink={ink} />
              {arm([[-84, 118], [-102, 192], [-26, 200]])}
              <Hand kind="point" x={-26} y={199} rot={-123} k={0.95} flip ink={ink} />
            </>
          )}
          {pose === 'twoHand' && (
            <>
              {arm([[-84, 118], [-104, 196], [-30, 180]])}
              {arm([[84, 118], [104, 196], [30, 180]])}
              <Hand x={-30} y={179} rot={-139} k={0.95} ink={ink} />
              <Hand x={30} y={179} rot={139} k={0.95} flip ink={ink} />
              <Phone x={0} y={146} w={38} h={66} />
              <Hand kind="thumb" x={-17} y={170} rot={24} k={0.95} ink={ink} />
              <Hand kind="thumb" x={17} y={170} rot={-24} k={0.95} flip ink={ink} />
            </>
          )}
          {pose !== 'none' && (
            <>
              <Sleeve side={-1} ink={ink} />
              <Sleeve side={1} ink={ink} />
            </>
          )}
        </g>
      </g>
    </Sprite>
  );
}

const COUNTER_ARMS = [
  [[-84, 118], [-104, 172], [-64, 204]],
  [[84, 118], [104, 172], [64, 204]],
];

/** Maya's wrists + relaxed hands resting on the counter edge: drawn after the counter (same x/y/s as <Maya>). */
export function MayaCounterHands({ x, y, s = 1 }) {
  const ink = MAYA.ink;
  return (
    <Sprite x={x} y={y} s={s} l={100} r={100} t={-150} b={260} ink={ink}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <g className="comic-breathe">
          {COUNTER_ARMS.map((pts, i) => (
            <Limb key={i} pts={pts.slice(1)} w={[17, 12.5]} fill={SKIN} shade={SKIN_SH} ink={ink} />
          ))}
          <Hand x={-64} y={202} rot={-30} sy={0.72} k={0.95} ink={ink} />
          <Hand x={64} y={202} rot={30} sy={0.72} k={0.95} flip ink={ink} />
        </g>
      </g>
    </Sprite>
  );
}

/* ------------------------------------------------------------ Alex ------------------------------------------------------------ */
function AlexHair({ rim }) {
  const c = ALEX;
  return (
    <g>
      <path
        d="M-58,-10 C-66,-50 -50,-86 -10,-92 L-2,-108 L8,-91 C30,-93 48,-84 56,-66 L72,-70 L62,-50 C66,-36 64,-20 60,-8 C58,-2 56,4 54,12 C52,0 48,-8 42,-14 L40,2 C34,-8 30,-16 26,-22 L20,-4 C16,-12 12,-20 8,-26 L2,-6 C-2,-16 -6,-22 -8,-28 L-16,-6 C-20,-14 -24,-20 -26,-24 L-34,-2 C-38,-12 -42,-18 -44,-20 L-50,8 C-54,2 -56,-4 -58,-10 Z"
        fill={c.hair}
        stroke={c.ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M-40,-60 C-24,-72 10,-76 34,-66 L26,-60 L20,-66 L12,-58 L4,-66 L-4,-58 L-12,-66 L-20,-58 C-28,-60 -34,-60 -40,-60 Z" fill={c.hairHi} opacity=".85" />
      <path d="M-56,-8 L-60,22 L-52,14 Z M56,-8 L60,22 L52,14 Z" fill={c.hair} stroke={c.ink} strokeWidth="1.8" strokeLinejoin="round" />
      {rim && <path d="M30,-88 C50,-80 62,-62 64,-40" fill="none" stroke={rim} strokeWidth="3" strokeLinecap="round" opacity=".85" />}
    </g>
  );
}

function Glasses({ ink }) {
  const lens = (x) => <rect x={x} y="-10" width="34" height="26" rx="7" fill="#cdeeff" fillOpacity=".16" stroke={ink} strokeWidth="3" />;
  return (
    <g>
      {lens(-41)}
      {lens(7)}
      <path d="M-7,-1 C-3,-4 3,-4 7,-1 M-41,-2 L-50,-5 M41,-2 L50,-5" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
      <g className="comic-glint">
        <path d="M-34,10 L-20,-6 M-27,12 L-17,0 M14,10 L28,-6" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </g>
  );
}

function AlexTorso() {
  const ink = ALEX.ink;
  return (
    <g>
      <path d="M-14,52 L-14,88 L14,88 L14,52 Z" fill={SKIN} stroke={ink} strokeWidth="2" />
      <path d="M-14,56 C-6,68 6,68 14,56 L14,72 C6,78 -6,78 -14,72 Z" fill={SKIN_SH} />
      <path d="M-50,90 C-44,70 44,70 50,90 C34,104 -34,104 -50,90 Z" fill="#1c1e29" stroke={ink} strokeWidth="2.2" />
      <path
        d="M-18,80 C-46,84 -76,94 -88,110 C-98,126 -100,160 -102,700 L102,700 C100,160 98,126 88,110 C76,94 46,84 18,80 L0,106 Z"
        fill="#2b2e3c"
        stroke={ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M62,96 C84,110 92,136 94,180 L96,700 L72,700 C74,300 72,160 62,96 Z" fill="#1f2230" />
      <path d="M-18,80 L0,106 L18,80" fill="none" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M-12,98 C-14,120 -16,140 -18,160 M12,98 C14,120 16,140 18,160" fill="none" stroke="#d9dde8" strokeWidth="3" strokeLinecap="round" />
      <rect x="-21" y="158" width="6" height="10" rx="2" fill="#9aa3b8" />
      <rect x="15" y="158" width="6" height="10" rx="2" fill="#9aa3b8" />
      <path d="M-56,270 C-30,262 30,262 56,270" fill="none" stroke="#1a1c27" strokeWidth="2.4" />
    </g>
  );
}

const HOOD = '#2b2e3c';
const HOOD_SH = '#1f2230';
const CUFF = '#23263a';
const ALEX_W = [29, 24, 17];

/**
 * Alex. `pose`: 'chin' (tired, chin resting on his fist, other hand on the desk), 'type' (arms drawn separately by
 * <AlexTypingArms> so they can rest over the desk and keyboard), 'thumbs' (thumbs-up + phone), 'down'.
 * `mood`: 'thought' | 'speech'.
 */
export function Alex({ x, y, s = 1, pose = 'down', mood = 'thought', rim = '#5ee7ff' }) {
  const ink = ALEX.ink;
  const face =
    mood === 'speech'
      ? { eyes: 'open', brows: 'happy', mouth: pose === 'thumbs' ? 'grin' : 'open' }
      : pose === 'chin'
        ? { eyes: 'tired', brows: 'tired', mouth: 'flat' }
        : { eyes: 'open', brows: 'puzzled', mouth: 'flat' };
  const arm = (pts) => <Limb pts={pts} w={ALEX_W} fill={HOOD} shade={HOOD_SH} ink={ink} cuff={CUFF} />;
  return (
    <Sprite x={x} y={y} s={s} l={150} r={150} t={112} ink={ink}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <g className="comic-breathe">
          <AlexTorso />
          {pose === 'down' && (
            <>
              {arm([[-90, 120], [-104, 210], [-98, 296]])}
              {arm([[90, 120], [104, 210], [98, 296]])}
              <Hand x={-98} y={296} rot={6} k={1.1} ink={ink} />
              <Hand x={98} y={296} rot={-6} k={1.1} flip ink={ink} />
            </>
          )}
          {pose === 'chin' && (
            <>
              {arm([[90, 120], [112, 172], [68, 158]])}
              <Hand x={68} y={157} rot={70} sy={0.78} k={1.1} flip ink={ink} />
            </>
          )}
          <g transform="scale(.94)">
            <Face c={ALEX} {...face} />
            <g transform="translate(0 4)">
              <Glasses ink={ink} />
            </g>
            <AlexHair rim={rim} />
          </g>
          {pose === 'chin' && (
            <>
              {arm([[-90, 120], [-86, 196], [-32, 98]])}
              <Hand kind="fist" x={-32} y={100} rot={196} k={1.1} ink={ink} />
            </>
          )}
          {pose === 'thumbs' && (
            <>
              {arm([[-90, 120], [-106, 200], [-46, 176]])}
              <Hand x={-46} y={175} rot={-128} k={1.05} ink={ink} />
              <Phone x={-26} y={150} rot={-8} />
              <Hand kind="thumb" x={-40} y={168} rot={22} k={1.05} ink={ink} />
              {arm([[90, 120], [120, 206], [118, 144]])}
              <g transform="translate(118 124) scale(1.08)">
                {HANDS.thumbsUp(ink)}
              </g>
            </>
          )}
        </g>
      </g>
    </Sprite>
  );
}

/** Alex's forearms + hands resting on the desk with fingers angled over the keycaps (same x/y/s as <Alex>). */
export function AlexTypingArms({ x, y, s = 1, typing = false }) {
  const ink = ALEX.ink;
  return (
    <Sprite x={x} y={y} s={s} l={150} r={150} t={-90} b={350} ink={ink}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <Limb pts={[[-90, 120], [-114, 232], [-52, 318]]} w={ALEX_W} fill={HOOD} shade={HOOD_SH} ink={ink} cuff={CUFF} />
        <Limb pts={[[90, 120], [114, 232], [52, 318]]} w={ALEX_W} fill={HOOD} shade={HOOD_SH} ink={ink} cuff={CUFF} />
        <Hand x={-52} y={317} rot={-143} sy={0.62} k={1.1} ink={ink} className={typing ? 'comic-type' : undefined} />
        <Hand x={52} y={317} rot={143} sy={0.62} k={1.1} flip ink={ink} className={typing ? 'comic-type' : undefined} style={{ animationDelay: '0.16s' }} />
      </g>
    </Sprite>
  );
}

/** Alex seen over the shoulder, three-quarter from behind, looking left at a monitor. */
export function AlexOverShoulder({ x, y, s = 1, mood = 'speech', rim = '#c084fc' }) {
  const c = ALEX;
  const ink = c.ink;
  return (
    <Sprite x={x} y={y} s={s} l={120} r={135} t={110} ink={ink}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <g className="comic-breathe">
          {/* neck (tapers from jaw and ear into the collar) */}
          <path d="M-8,36 C-4,60 -6,82 -14,104 L46,104 C38,82 32,60 30,32 Z" fill={SKIN} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M-6,44 C8,58 24,54 30,40 L32,66 C18,74 2,72 -6,62 Z" fill={SKIN_SH} opacity=".75" />
          {/* hoodie back + shoulders */}
          <path d="M-104,700 C-108,220 -100,144 -70,118 C-40,98 30,92 80,106 C112,120 124,172 126,700 Z" fill={HOOD} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M44,106 C84,116 106,152 112,232 L114,700 L84,700 C84,300 78,172 44,106 Z" fill={HOOD_SH} />
          <path d="M-70,150 C-62,190 -60,240 -62,300" fill="none" stroke={HOOD_SH} strokeWidth="4" strokeLinecap="round" />
          {/* hood rolled over the back of the neck */}
          <path d="M-46,114 C-36,88 18,78 68,92 C88,98 98,112 90,126 C68,118 22,116 -14,126 C-30,130 -44,126 -46,114 Z" fill="#1c1e29" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M-30,117 C0,106 40,102 78,110" fill="none" stroke={HOOD} strokeWidth="3" strokeLinecap="round" />
          {/* face: cheek, jawline and profile facing the monitor */}
          <path d="M-30,-42 C-46,-32 -52,-12 -54,6 L-61,19 L-53,24 C-52,34 -48,44 -40,52 C-30,61 -16,65 -2,62 C8,58 16,50 22,40 L22,-42 Z" fill={SKIN} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M-22,34 C-10,48 6,52 18,44 C12,54 4,60 -4,62 C-12,60 -18,52 -22,34 Z" fill={SKIN_SH} opacity=".7" />
          <ellipse cx="-38" cy="27" rx="7" ry="3.5" fill={BLUSH} opacity=".45" />
          <g className="comic-blink">
            <ellipse cx="-46" cy="6" rx="4.6" ry="7" fill={c.iris} />
            <circle cx="-47.5" cy="3" r="1.8" fill="#fff" />
          </g>
          <path d="M-56,-2 C-50,-6 -42,-6 -36,-3" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          <path d="M-58,-15 C-52,-19 -44,-19 -36,-16" fill="none" stroke={c.hairSh} strokeWidth="2.6" strokeLinecap="round" />
          <path d={mood === 'speech' ? 'M-50,38 C-46,43 -40,43 -35,38' : 'M-50,40 L-38,40'} fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
          {/* hair mass from behind */}
          <path
            d="M-34,-48 C-28,-94 34,-104 62,-72 L78,-78 L68,-56 C78,-36 76,-6 66,22 C60,40 50,56 36,64 C32,52 26,42 22,36 C26,20 24,0 18,-14 C8,-6 -4,-2 -16,-2 L-22,-16 C-28,-10 -34,-6 -42,-4 C-44,-18 -40,-36 -34,-48 Z"
            fill={c.hair}
            stroke={ink}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M-12,-74 C8,-86 36,-84 52,-70 L44,-66 L36,-74 L26,-64 L18,-74 L8,-64 C0,-70 -6,-72 -12,-74 Z" fill={c.hairHi} opacity=".8" />
          <path d="M66,-60 C78,-36 76,-6 66,22" fill="none" stroke={rim} strokeWidth="3" strokeLinecap="round" opacity=".85" />
          {/* ear, then the glasses temple arm resting on it */}
          <path d="M22,2 C30,-4 38,2 37,14 C36,26 30,30 23,28 C21,20 21,10 22,2 Z" fill={SKIN} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M27,8 C32,11 32,18 27,22" fill="none" stroke={SKIN_SH} strokeWidth="2" strokeLinecap="round" />
          <rect x="-63" y="-8" width="22" height="24" rx="6" fill="#cdeeff" fillOpacity=".2" stroke={ink} strokeWidth="3" />
          <path d="M-41,0 C-14,1 8,2 26,4 C29,4.4 31,6 31,8" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <path className="comic-glint" d="M-58,12 L-48,-4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      </g>
    </Sprite>
  );
}
