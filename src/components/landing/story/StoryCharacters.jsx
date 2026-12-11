/**
 * Inline SVG characters for the landing story. Origin (0,0) is the point between the feet; drawn upward (~125u tall).
 * `walking` toggles the stride / bob keyframes; `mood` switches brows + mouth ('worried' → 'happy').
 * All animation classes live in src/index.css (char-*), and switch off under prefers-reduced-motion.
 */

function Leg({ x, cls, pants, shoe }) {
  return (
    <g className={`char-leg ${cls}`}>
      <rect x={x} y={-48} width={9} height={44} rx={4} fill={pants} />
      <ellipse cx={x + 4.5} cy={-3} rx={7} ry={4} fill={shoe} />
    </g>
  );
}

function Arm({ x, cls, sleeve, skin, children }) {
  return (
    <g className={`char-arm ${cls}`}>
      <rect x={x} y={-90} width={9} height={36} rx={4.5} fill={sleeve} />
      <circle cx={x + 4.5} cy={-53} r={5} fill={skin} />
      {children}
    </g>
  );
}

function Face({ mood, skin, sweat = false }) {
  const happy = mood === 'happy';
  return (
    <g>
      <circle cx={0} cy={-110} r={17} fill={skin} />
      <g className="char-eyes">
        <ellipse cx={-6} cy={-110} rx={2.1} ry={2.7} fill="#1f2937" />
        <ellipse cx={6} cy={-110} rx={2.1} ry={2.7} fill="#1f2937" />
      </g>
      {/* Brows: inner ends raised when worried, relaxed arches when happy */}
      <g stroke="#1f2937" strokeWidth={1.8} strokeLinecap="round" fill="none">
        {happy ? (
          <>
            <path d="M-10,-117 Q-6.5,-120 -3,-118" />
            <path d="M3,-118 Q6.5,-120 10,-117" />
          </>
        ) : (
          <>
            <path d="M-10,-114 L-3,-118" />
            <path d="M3,-118 L10,-114" />
          </>
        )}
      </g>
      {happy ? (
        <>
          <path d="M-6,-101 Q0,-95 6,-101" stroke="#7f1d1d" strokeWidth={2} strokeLinecap="round" fill="#fff" />
          <circle cx={-10} cy={-103} r={2.6} fill="#f472b6" opacity={0.45} />
          <circle cx={10} cy={-103} r={2.6} fill="#f472b6" opacity={0.45} />
        </>
      ) : (
        <path d="M-5,-99 Q0,-103 5,-99" stroke="#7f1d1d" strokeWidth={1.8} strokeLinecap="round" fill="none" />
      )}
      {sweat && !happy && <path d="M16,-122 q3,5 0,7 q-3,-2 0,-7z" fill="#7dd3fc" />}
    </g>
  );
}

/** Maya — café owner: apron, hair bun, glowing phone in hand. */
export function Maya({ walking, mood, phoneGlow = false }) {
  const skin = '#b9774a';
  const hair = '#3b2416';
  return (
    <g className={walking ? 'char-walking' : ''}>
      <ellipse cx={0} cy={2} rx={24} ry={5} fill="#000" opacity={0.15} />
      <g className="char-body">
        <Leg x={-11} cls="char-leg-a" pants="#334155" shoe="#1f2937" />
        <Leg x={2} cls="char-leg-b" pants="#334155" shoe="#1f2937" />
        <Arm x={-29} cls="char-arm-a" sleeve="#fef3c7" skin={skin} />
        <Arm x={20} cls="char-arm-b" sleeve="#fef3c7" skin={skin}>
          {/* Phone */}
          <rect x={19} y={-62} width={12} height={19} rx={2.5} fill="#111827" />
          <rect x={20.5} y={-60} width={9} height={14} rx={1.5} fill={phoneGlow ? '#34d399' : '#60a5fa'} />
          {phoneGlow && <circle cx={25} cy={-53} r={11} fill="#34d399" opacity={0.25} />}
        </Arm>
        <g className="char-torso">
          <rect x={-21} y={-94} width={42} height={50} rx={13} fill="#fef3c7" />
          {/* Apron */}
          <path d="M-14,-86 L14,-86 L16,-44 L-16,-44 Z" fill="#15803d" />
          <path d="M-9,-86 Q0,-98 9,-86" stroke="#15803d" strokeWidth={3} fill="none" />
          <rect x={-7} y={-72} width={14} height={9} rx={2} fill="#166534" />
          <path d="M-16,-62 L16,-62" stroke="#14532d" strokeWidth={2} />
        </g>
        {/* Hair back + bun */}
        <circle cx={0} cy={-114} r={19} fill={hair} />
        <circle cx={-14} cy={-130} r={8} fill={hair} />
        <Face mood={mood} skin={skin} />
        {/* Fringe */}
        <path d="M-17,-114 Q-12,-131 4,-128 Q14,-126 17,-114 Q8,-122 -2,-121 Q-10,-121 -17,-114Z" fill={hair} />
      </g>
    </g>
  );
}

/** Alex — backend developer: hoodie, headphones, tablet. Sweats while stressed. */
export function Alex({ walking, mood }) {
  const skin = '#f1c27d';
  const hair = '#1f2937';
  return (
    <g className={walking ? 'char-walking' : ''}>
      <ellipse cx={0} cy={2} rx={24} ry={5} fill="#000" opacity={0.25} />
      <g className="char-body">
        <Leg x={-11} cls="char-leg-a" pants="#1e3a8a" shoe="#e5e7eb" />
        <Leg x={2} cls="char-leg-b" pants="#1e3a8a" shoe="#e5e7eb" />
        <Arm x={-29} cls="char-arm-a" sleeve="#4f46e5" skin={skin} />
        <Arm x={20} cls="char-arm-b" sleeve="#4f46e5" skin={skin}>
          {/* Tablet */}
          <rect x={16} y={-64} width={20} height={15} rx={2.5} fill="#0f172a" />
          <rect x={18} y={-62} width={16} height={11} rx={1.5} fill="#22d3ee" opacity={0.85} />
        </Arm>
        <g className="char-torso">
          {/* Hood behind the neck */}
          <path d="M-16,-94 Q0,-84 16,-94 L14,-88 Q0,-80 -14,-88Z" fill="#3730a3" />
          <rect x={-21} y={-94} width={42} height={50} rx={13} fill="#4f46e5" />
          <rect x={-12} y={-66} width={24} height={12} rx={4} fill="#4338ca" />
          <path d="M-5,-92 L-5,-80 M5,-92 L5,-80" stroke="#e0e7ff" strokeWidth={1.6} strokeLinecap="round" />
        </g>
        <Face mood={mood} skin={skin} sweat />
        {/* Messy hair */}
        <path d="M-17,-113 Q-19,-130 -4,-131 Q-1,-136 6,-131 Q19,-130 17,-113 Q12,-124 2,-121 Q-8,-125 -17,-113Z" fill={hair} />
        {/* Headphones */}
        <path d="M-19,-110 Q-20,-134 0,-135 Q20,-134 19,-110" stroke="#111827" strokeWidth={4} fill="none" strokeLinecap="round" />
        <rect x={-24} y={-118} width={8} height={14} rx={3} fill="#111827" />
        <rect x={16} y={-118} width={8} height={14} rx={3} fill="#111827" />
        <rect x={-22} y={-115} width={3} height={8} rx={1.5} fill="#22d3ee" />
        <rect x={19} y={-115} width={3} height={8} rx={1.5} fill="#22d3ee" />
      </g>
    </g>
  );
}
