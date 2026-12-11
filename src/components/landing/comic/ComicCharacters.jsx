/**
 * Smooth cel-shaded anime characters for the comic story stage (pure SVG, no raster, no libraries).
 *
 * Local coordinates: head centre at (0, 0), chin at y≈67, shoulders at y≈105, torso continuing well below the frame
 * (scenes crop it with counters, desks or the stage edge). Place with `x`, `y` (head centre) and `s` (scale).
 * Motion is CSS only: `.comic-breathe` (body), `.comic-blink` (each eye), `.comic-sway` (hair locks), `.comic-glint`.
 */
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

/** Thick ink-outlined limb drawn as a stroked path (outline stroke under a fill stroke): smooth at any scale. */
function Limb({ d, w = 24, fill, ink }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={ink} strokeWidth={w + 5} />
      <path d={d} stroke={fill} strokeWidth={w} />
    </g>
  );
}

function Hand({ x, y, rx = 13, ry = 11, rot = 0, ink, fingers = true }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <ellipse rx={rx} ry={ry} fill={SKIN} stroke={ink} strokeWidth="2.4" />
      {fingers && <path d={`M${-rx * 0.45},${-ry * 0.55} v${ry * 0.6} M0,${-ry * 0.7} v${ry * 0.7} M${rx * 0.45},${-ry * 0.55} v${ry * 0.6}`} stroke={SKIN_SH} strokeWidth="1.8" strokeLinecap="round" />}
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
 * Maya. `pose`: 'chin' (puzzled, hand at chin), 'tap' (tapping her phone at chest height), 'down' (relaxed),
 * 'phoneUp' (raising her phone beside her face), 'none' (arms out of frame). `mood`: 'thought' | 'speech' | 'joy'.
 */
export function Maya({ x, y, s = 1, pose = 'down', mood = 'thought', rim = '#ffc477' }) {
  const ink = MAYA.ink;
  const face =
    mood === 'joy'
      ? { eyes: 'closed', brows: 'happy', mouth: 'open' }
      : mood === 'speech'
        ? { eyes: 'open', brows: 'happy', mouth: 'open' }
        : { eyes: 'open', brows: 'puzzled', mouth: 'puzzled', sweat: pose === 'chin' };
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="comic-breathe">
        <MayaHairBack rim={rim} />
        <MayaTorso />
        {(pose === 'down' || pose === 'phoneUp') && <Limb d="M-90,152 C-96,210 -96,260 -90,320" w={22} fill={SKIN} ink={ink} />}
        {(pose === 'down' || pose === 'chin') && <Limb d="M90,152 C96,210 96,260 90,320" w={22} fill={SKIN} ink={ink} />}
        <Face c={MAYA} {...face} />
        <MayaHairFront rim={rim} />
        {pose === 'chin' && (
          <>
            <Limb d="M-88,150 C-98,190 -92,214 -80,226 C-62,170 -46,112 -34,78" w={22} fill={SKIN} ink={ink} />
            <Hand x={-30} y={74} rx={14} ry={11} rot={-20} ink={ink} />
          </>
        )}
        {pose === 'tap' && (
          <>
            <Limb d="M-90,150 C-98,196 -92,226 -74,238 C-50,228 -24,214 -4,200" w={21} fill={SKIN} ink={ink} />
            <Limb d="M90,150 C98,196 94,222 78,232 C62,222 44,206 30,194" w={21} fill={SKIN} ink={ink} />
            <Phone x={14} y={176} rot={-14} />
            <Hand x={-2} y={200} rx={13} ry={10} rot={-30} ink={ink} />
            <Hand x={30} y={190} rx={11} ry={9} rot={20} ink={ink} fingers={false} />
            <path d="M30,184 C24,176 20,170 18,166" fill="none" stroke={ink} strokeWidth="9" strokeLinecap="round" />
            <path d="M30,184 C24,176 20,170 18,166" fill="none" stroke={SKIN} strokeWidth="5.5" strokeLinecap="round" />
          </>
        )}
        {pose === 'phoneUp' && (
          <>
            <Limb d="M90,150 C104,180 108,200 104,212 C108,170 108,130 102,98" w={21} fill={SKIN} ink={ink} />
            <Phone x={104} y={62} rot={10} />
            <Hand x={100} y={92} rx={13} ry={11} rot={10} ink={ink} />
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

/**
 * Alex. `pose`: 'chin' (tired, chin on fist), 'type' (hands down to a keyboard), 'thumbs' (thumbs-up + phone),
 * 'down'. `mood`: 'thought' | 'speech'.
 */
export function Alex({ x, y, s = 1, pose = 'down', mood = 'thought', rim = '#5ee7ff', typing = false }) {
  const ink = ALEX.ink;
  const face =
    mood === 'speech'
      ? { eyes: 'open', brows: 'happy', mouth: pose === 'thumbs' ? 'grin' : 'open' }
      : pose === 'chin'
        ? { eyes: 'tired', brows: 'tired', mouth: 'flat' }
        : { eyes: 'open', brows: 'puzzled', mouth: 'flat' };
  const H = '#2b2e3c';
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="comic-breathe">
        <AlexTorso />
        {(pose === 'down' || pose === 'chin') && <Limb d="M92,150 C98,210 98,260 92,330" w={28} fill={H} ink={ink} />}
        {pose === 'down' && <Limb d="M-92,150 C-98,210 -98,260 -92,330" w={28} fill={H} ink={ink} />}
        <g transform="scale(.94)">
          <Face c={ALEX} {...face} />
          <g transform="translate(0 4)">
            <Glasses ink={ink} />
          </g>
          <AlexHair rim={rim} />
        </g>
        {pose === 'chin' && (
          <>
            <Limb d="M-92,150 C-104,196 -100,222 -84,236 C-66,180 -50,116 -38,84" w={27} fill={H} ink={ink} />
            <Hand x={-34} y={72} rx={15} ry={12} rot={-14} ink={ink} />
          </>
        )}
        {pose === 'type' && (
          <>
            <Limb d="M-92,150 C-108,206 -108,250 -96,286 C-84,306 -66,318 -50,322" w={27} fill={H} ink={ink} />
            <Limb d="M92,150 C108,206 108,250 96,286 C84,306 66,318 50,322" w={27} fill={H} ink={ink} />
            <g className={typing ? 'comic-type' : undefined}>
              <Hand x={-42} y={326} rx={16} ry={10} ink={ink} />
            </g>
            <g className={typing ? 'comic-type' : undefined} style={{ animationDelay: '0.16s' }}>
              <Hand x={42} y={326} rx={16} ry={10} ink={ink} />
            </g>
          </>
        )}
        {pose === 'thumbs' && (
          <>
            <Limb d="M92,150 C108,190 112,210 108,224 C114,190 118,160 116,128" w={26} fill={H} ink={ink} />
            <g transform="translate(116 112)">
              <rect x="-15" y="-12" width="30" height="26" rx="10" fill={SKIN} stroke={ink} strokeWidth="2.4" />
              <path d="M-9,-12 C-11,-26 -6,-36 1,-36 C7,-34 6,-24 4,-12" fill={SKIN} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
              <path d="M-15,-2 H8 M-15,6 H8" stroke={SKIN_SH} strokeWidth="1.8" strokeLinecap="round" />
            </g>
            <Limb d="M-92,150 C-104,196 -98,222 -80,232 C-62,226 -44,210 -32,196" w={26} fill={H} ink={ink} />
            <Phone x={-26} y={178} rot={-8} />
            <Hand x={-30} y={200} rx={13} ry={10} rot={-20} ink={ink} />
          </>
        )}
      </g>
    </g>
  );
}

/** Alex seen over the shoulder, three-quarter from behind, looking left at a monitor. */
export function AlexOverShoulder({ x, y, s = 1, mood = 'speech', rim = '#c084fc' }) {
  const c = ALEX;
  const ink = c.ink;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="comic-breathe">
        <path d="M-12,46 L-12,96 L32,96 L32,46 Z" fill={SKIN_SH} stroke={ink} strokeWidth="2" />
        <path d="M-96,700 C-100,220 -92,132 -60,104 C-30,84 34,80 72,96 C104,112 116,170 118,700 Z" fill="#2b2e3c" stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M-50,104 C-36,74 52,68 76,96 C70,128 -30,136 -50,104 Z" fill="#1c1e29" stroke={ink} strokeWidth="2.2" />
        <path d="M30,96 C70,104 96,140 102,220 L104,700 L76,700 C76,300 70,160 30,96 Z" fill="#1f2230" />
        {/* face sliver (left), facing the monitor */}
        <path d="M-30,-42 C-46,-32 -52,-12 -54,6 L-61,19 L-53,24 C-52,34 -48,44 -40,52 C-30,62 -14,66 4,62 L22,40 L22,-42 Z" fill={SKIN} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M-20,30 C-10,46 6,52 18,46 L18,60 C4,66 -10,64 -22,56 Z" fill={SKIN_SH} opacity=".7" />
        <ellipse cx="-38" cy="27" rx="7" ry="3.5" fill={BLUSH} opacity=".45" />
        <g className="comic-blink">
          <ellipse cx="-46" cy="6" rx="4.6" ry="7" fill={c.iris} />
          <circle cx="-47.5" cy="3" r="1.8" fill="#fff" />
        </g>
        <path d="M-56,-2 C-50,-6 -42,-6 -36,-3" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
        <path d="M-58,-15 C-52,-19 -44,-19 -36,-16" fill="none" stroke={c.hairSh} strokeWidth="2.6" strokeLinecap="round" />
        <path d={mood === 'speech' ? 'M-50,38 C-46,43 -40,43 -35,38' : 'M-50,40 L-38,40'} fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
        {/* glasses: one lens edge-on + temple arm */}
        <rect x="-63" y="-8" width="22" height="24" rx="6" fill="#cdeeff" fillOpacity=".2" stroke={ink} strokeWidth="3" />
        <path d="M-41,0 L22,4" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
        <path className="comic-glint" d="M-58,12 L-48,-4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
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
        <ellipse cx="28" cy="14" rx="8" ry="12" fill={SKIN} stroke={ink} strokeWidth="2.2" />
        <path d="M27,8 C31,12 31,18 27,21" fill="none" stroke={SKIN_SH} strokeWidth="2" strokeLinecap="round" />
      </g>
    </g>
  );
}
