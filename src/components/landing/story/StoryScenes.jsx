/**
 * Layered inline-SVG worlds for the landing story (viewBox 0 0 800 340). Purely decorative except the hotspots,
 * which are keyboard-focusable buttons. `solved[i]` switches each station's "after DevBrief" effect on;
 * `effectKey` remounts one-shot effects (confetti, packet, ticket snap) so they replay.
 */

const CONFETTI = [
  [-46, -52, 220, '#f59e0b'],
  [-30, -70, -160, '#10b981'],
  [-10, -80, 200, '#3b82f6'],
  [12, -76, -220, '#ec4899'],
  [32, -64, 180, '#8b5cf6'],
  [48, -46, -200, '#f59e0b'],
  [-56, -24, 140, '#10b981'],
  [58, -22, -120, '#3b82f6'],
  [-20, -40, 260, '#ec4899'],
  [24, -36, -260, '#10b981'],
];

function Hotspot({ x, y, index, solved, current, label, onActivate }) {
  const onKey = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onActivate(index);
    }
  };
  return (
    <g
      className="story-hotspot cursor-pointer"
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={current}
      onClick={() => onActivate(index)}
      onKeyDown={onKey}
    >
      {/* Generous transparent hit area for touch */}
      <circle cx={x} cy={y} r={34} fill="transparent" />
      {!solved && <circle className="hotspot-ring" cx={x} cy={y} r={14} fill="none" stroke="#fbbf24" strokeWidth={3} />}
      <circle
        className="hotspot-core"
        cx={x}
        cy={y}
        r={current ? 13 : 11}
        fill={solved ? '#10b981' : '#f59e0b'}
        stroke="#fff"
        strokeWidth={2.5}
      />
      {solved ? (
        <path d={`M${x - 5},${y} l3.5,3.5 l6.5,-7`} stroke="#fff" strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={800} fill="#fff" style={{ fontFamily: 'ui-sans-serif, system-ui' }}>
          {index + 1}
        </text>
      )}
    </g>
  );
}

export function Hotspots({ spots, solved, station, labels, onActivate }) {
  return spots.map((s, i) => (
    <Hotspot key={i} {...s} index={i} solved={solved[i]} current={station === i} label={labels[i]} onActivate={onActivate} />
  ));
}

/* ================================ Maya's Corner Café ================================ */
export function CafeScene({ solved, effectKey }) {
  return (
    <g>
      <defs>
        <linearGradient id="cafe-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde8c8" />
          <stop offset="1" stopColor="#f5cf9f" />
        </linearGradient>
        <linearGradient id="cafe-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#e0f2fe" />
        </linearGradient>
        <pattern id="cafe-checker" width="40" height="40" patternUnits="userSpaceOnUse">
          <rect width="40" height="40" fill="#f8fafc" />
          <rect width="20" height="20" fill="#cbd5e1" />
          <rect x="20" y="20" width="20" height="20" fill="#cbd5e1" />
        </pattern>
        <pattern id="cafe-brick" width="28" height="14" patternUnits="userSpaceOnUse">
          <rect width="28" height="14" fill="#b45309" />
          <path d="M0,0.5 H28 M0,7.5 H28 M14,0 V7 M0,7 V14 M28,7 V14" stroke="#92400e" strokeWidth="1.2" />
        </pattern>
      </defs>

      {/* Wall + sunlight */}
      <rect width="800" height="250" fill="url(#cafe-wall)" />
      <polygon points="40,40 110,40 260,250 120,250" fill="#fff7ed" opacity="0.45" />
      {/* Window */}
      <rect x="20" y="28" width="96" height="104" rx="6" fill="#92400e" />
      <rect x="27" y="35" width="82" height="90" rx="3" fill="url(#cafe-sky)" />
      <circle cx="88" cy="58" r="12" fill="#fde047" />
      <path d="M68,35 V125 M27,80 H109" stroke="#92400e" strokeWidth="4" />
      {/* Chalk menu board */}
      <rect x="206" y="34" width="74" height="76" rx="5" fill="#78350f" />
      <rect x="211" y="39" width="64" height="66" rx="3" fill="#1f2937" />
      <g stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" opacity="0.75">
        <path d="M220,52 H262 M220,64 H250 M220,76 H258 M220,88 H244" />
      </g>
      <circle cx="262" cy="88" r="4" fill="#fbbf24" />
      {/* Hanging lamps */}
      {[400, 580].map((x) => (
        <g key={x}>
          <path d={`M${x},0 V34`} stroke="#57534e" strokeWidth="2" />
          <path d={`M${x - 16},48 Q${x},26 ${x + 16},48Z`} fill="#0f766e" />
          <circle cx={x} cy="52" r="20" fill="#fde68a" opacity="0.35" />
        </g>
      ))}

      {/* Roadmap board (station 4) */}
      <rect x="612" y="38" width="118" height="104" rx="6" fill="#92400e" />
      <rect x="618" y="44" width="106" height="92" rx="4" fill="#e7c79b" />
      <g>
        <rect x="628" y="58" width="86" height="9" rx="4.5" fill="#fef3c7" />
        <rect x="628" y="58" width="86" height="9" rx="4.5" fill="#10b981" />
        <rect x="628" y="80" width="86" height="9" rx="4.5" fill="#fef3c7" />
        {solved[3] ? (
          <rect
            key={`rm-${effectKey}`}
            x="628"
            y="80"
            width={86 * 0.85}
            height="9"
            rx="4.5"
            fill="#3b82f6"
            className="animate-progress-fill origin-left [transform-box:fill-box]"
          />
        ) : (
          <rect x="628" y="80" width={86 * 0.4} height="9" rx="4.5" fill="#94a3b8" />
        )}
        <rect x="628" y="102" width="86" height="9" rx="4.5" fill="#fef3c7" />
        <rect x="628" y="102" width="14" height="9" rx="4.5" fill="#94a3b8" />
        {solved[3] && <circle cx="719" cy="84.5" r="10" fill="#3b82f6" opacity="0.25" />}
      </g>
      <circle cx="624" cy="48" r="2.5" fill="#dc2626" />
      <circle cx="718" cy="48" r="2.5" fill="#dc2626" />

      {/* Pickup shelf (station 3) */}
      <rect x="448" y="112" width="104" height="6" rx="2" fill="#78350f" />
      <rect x="448" y="160" width="104" height="6" rx="2" fill="#78350f" />
      {[458, 488, 518].map((x, i) => (
        <g key={x}>
          <rect x={x} y={84} width="22" height="28" rx="2" fill={i === 1 ? '#fcd34d' : '#d6b27c'} />
          <path d={`M${x},90 H${x + 22}`} stroke="#a16207" strokeWidth="1.5" />
        </g>
      ))}
      {[468, 504].map((x) => (
        <g key={x}>
          <rect x={x} y={134} width="24" height="26" rx="2" fill="#d6b27c" />
          <circle cx={x + 12} cy={146} r="5" fill="#15803d" />
        </g>
      ))}

      {/* Back counter */}
      <rect x="0" y="186" width="800" height="10" fill="#7c4a1e" />
      <rect x="0" y="196" width="800" height="52" fill="url(#cafe-brick)" />

      {/* Espresso machine + laptop (station 1) */}
      <g>
        <rect x="80" y="128" width="62" height="58" rx="6" fill="#64748b" />
        <rect x="80" y="128" width="62" height="10" rx="4" fill="#94a3b8" />
        <rect x="100" y="146" width="22" height="10" rx="2" fill="#334155" />
        <rect x="104" y="162" width="14" height="16" rx="2" fill="#fff" />
        <circle cx="132" cy="150" r="4" fill="#ef4444" />
        <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.85">
          <path className="steam" d="M107,124 q-5,-8 0,-16" />
          <path className="steam" d="M114,124 q5,-8 0,-16" style={{ animationDelay: '0.8s' }} />
          <path className="steam" d="M121,124 q-5,-8 0,-16" style={{ animationDelay: '1.6s' }} />
        </g>
        <rect x="150" y="183" width="46" height="4" rx="2" fill="#475569" />
        <rect x="153" y="152" width="40" height="31" rx="3" fill="#1f2937" />
        {solved[0] ? (
          <g>
            <rect x="156" y="155" width="34" height="25" rx="2" fill="#2563eb" />
            <path d="M160,163 H184 M160,169 H178 M160,175 H181" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          </g>
        ) : (
          <g>
            <rect x="156" y="155" width="34" height="25" rx="2" fill="#0f172a" />
            <path d="M160,161 H178 M160,167 H186 M160,173 H172" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
      </g>

      {/* POS terminal (station 2) */}
      <g>
        <rect x="302" y="170" width="16" height="16" fill="#475569" />
        <rect x="282" y="134" width="56" height="38" rx="5" fill="#1e293b" />
        <rect x="287" y="139" width="46" height="28" rx="3" fill={solved[1] ? '#0f172a' : '#22d3ee'} opacity={solved[1] ? 1 : 0.85} />
        {solved[1] && (
          <g>
            <circle cx="297" cy="153" r="5" fill="#10b981" />
            <circle cx="310" cy="153" r="5" fill="#f59e0b" />
            <circle cx="323" cy="153" r="5" fill="#38bdf8" />
          </g>
        )}
        <rect x="344" y="166" width="20" height="20" rx="3" fill="#334155" />
        <rect x="348" y="170" width="12" height="4" rx="1" fill="#94a3b8" />
      </g>

      {/* Floor */}
      <rect x="0" y="248" width="800" height="92" fill="url(#cafe-checker)" />
      <rect x="0" y="248" width="800" height="4" fill="#94a3b8" opacity="0.5" />
      {/* Plant */}
      <rect x="752" y="276" width="30" height="34" rx="4" fill="#c2410c" />
      <path d="M767,276 q-22,-24 -8,-50 q6,22 8,50 q4,-30 18,-44 q-2,28 -18,44" fill="#16a34a" />

      {/* Station 3 success: confetti */}
      {solved[2] && (
        <g key={`cf-${effectKey}`} transform="translate(500 120)">
          {CONFETTI.map(([dx, dy, rot, color], i) => (
            <rect
              key={i}
              className="confetti"
              x={-3}
              y={-3}
              width={6}
              height={6}
              rx={1}
              fill={color}
              style={{ '--dx': `${dx}px`, '--dy': `${dy}px`, '--rot': `${rot}deg`, animationDelay: `${(i % 3) * 40}ms` }}
            />
          ))}
        </g>
      )}
    </g>
  );
}

/* ================================ Alex's Weekend Studio ================================ */
const STARS = [
  [34, 44, 0],
  [58, 64, 0.6],
  [82, 40, 1.1],
  [96, 82, 0.3],
  [44, 96, 0.9],
  [72, 104, 1.4],
];

export function StudioScene({ solved, effectKey }) {
  return (
    <g>
      <defs>
        <linearGradient id="studio-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f172a" />
          <stop offset="1" stopColor="#1e1b4b" />
        </linearGradient>
        <linearGradient id="studio-night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e3a8a" />
          <stop offset="1" stopColor="#312e81" />
        </linearGradient>
        <radialGradient id="studio-glow">
          <stop offset="0" stopColor="#22d3ee" stopOpacity="0.35" />
          <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="800" height="250" fill="url(#studio-wall)" />
      {/* Window with stars + moon */}
      <rect x="20" y="28" width="96" height="96" rx="6" fill="#334155" />
      <rect x="26" y="34" width="84" height="84" rx="3" fill="url(#studio-night)" />
      <circle cx="90" cy="54" r="10" fill="#fef9c3" />
      <circle cx="95" cy="50" r="9" fill="#1e3a8a" />
      {STARS.map(([x, y, d]) => (
        <circle key={`${x}-${y}`} className="led-blink" cx={x} cy={y} r="1.6" fill="#fff" style={{ animationDelay: `${d}s` }} />
      ))}
      <path d="M68,34 V118 M26,76 H110" stroke="#334155" strokeWidth="3" />

      {/* Ticket board (station 4) */}
      <rect x="612" y="42" width="120" height="110" rx="6" fill="#1e293b" stroke="#334155" strokeWidth="2" />
      <path d="M672,52 V142" stroke="#334155" strokeWidth="2" strokeDasharray="4 4" />
      <rect x="622" y="56" width="40" height="22" rx="3" fill="#fbbf24" opacity="0.9" />
      <rect x="622" y="112" width="40" height="22" rx="3" fill="#a78bfa" opacity="0.9" />
      {/* Commit node */}
      <path d="M702,58 V138" stroke="#64748b" strokeWidth="2" />
      <circle cx="702" cy="70" r="5" fill="#64748b" />
      <circle cx="702" cy="122" r="5" fill="#64748b" />
      <circle cx="702" cy="96" r="7" fill={solved[3] ? '#10b981' : '#22d3ee'} />
      {/* The client ticket — snaps next to the commit when solved */}
      <g
        key={`tk-${effectKey}-${solved[3]}`}
        className={solved[3] ? 'ticket-snap' : ''}
        style={solved[3] ? { '--dx': '28px', '--dy': '0px' } : undefined}
      >
        <rect x="622" y="84" width="40" height="22" rx="3" fill="#f472b6" />
        <path d="M627,92 H655 M627,98 H648" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      </g>
      {solved[3] && <path d="M690,96 H695" stroke="#10b981" strokeWidth="3" strokeLinecap="round" />}

      {/* Desk */}
      <rect x="40" y="196" width="340" height="10" rx="3" fill="#475569" />
      <rect x="56" y="206" width="8" height="42" fill="#334155" />
      <rect x="356" y="206" width="8" height="42" fill="#334155" />
      {/* Desk lamp */}
      <path d="M226,196 L238,162 L254,150" stroke="#94a3b8" strokeWidth="3" fill="none" />
      <path d="M246,144 L266,152 L256,162Z" fill="#f59e0b" />
      <circle cx="262" cy="166" r="26" fill="#fbbf24" opacity="0.12" />

      {/* Dual monitors (station 1) */}
      <circle cx="130" cy="156" r="80" fill="url(#studio-glow)" />
      {[70, 132].map((x, i) => (
        <g key={x}>
          <rect x={x + 25} y="182" width="8" height="14" fill="#334155" />
          <rect x={x} y="128" width="58" height="56" rx="4" fill="#0b1220" stroke="#334155" strokeWidth="2" />
          {i === 1 && solved[0] ? (
            <g>
              <rect x={x + 5} y="133" width="48" height="46" rx="2" fill="#2563eb" />
              <path d={`M${x + 10},145 H${x + 46} M${x + 10},154 H${x + 38} M${x + 10},163 H${x + 42}`} stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          ) : (
            <g strokeWidth="2.4" strokeLinecap="round">
              <path d={`M${x + 7},138 H${x + 40}`} stroke="#4ade80" />
              <path d={`M${x + 7},146 H${x + 30}`} stroke="#f87171" />
              <path d={`M${x + 7},154 H${x + 46}`} stroke="#4ade80" />
              <path d={`M${x + 7},162 H${x + 26}`} stroke="#94a3b8" />
              <path d={`M${x + 7},170 H${x + 38}`} stroke="#4ade80" />
            </g>
          )}
        </g>
      ))}

      {/* AI Council console (station 2) */}
      <g>
        <rect x="282" y="122" width="58" height="74" rx="6" fill="#111827" stroke="#334155" strokeWidth="2" />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <circle
              cx="296"
              cy={140 + i * 18}
              r="5.5"
              fill={solved[1] ? '#10b981' : '#475569'}
              className={solved[1] ? 'animate-story-enter' : ''}
              style={solved[1] ? { animationDelay: `${i * 220}ms` } : undefined}
            />
            <rect x="307" y={137 + i * 18} width="24" height="6" rx="3" fill="#334155" />
          </g>
        ))}
        {solved[1] && <rect x="288" y="186" width="46" height="5" rx="2.5" fill="#10b981" />}
      </g>

      {/* Server rack + webhook node (station 3) */}
      <g>
        <rect x="468" y="98" width="64" height="150" rx="5" fill="#0b1220" stroke="#334155" strokeWidth="2" />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <rect x="476" y={110 + i * 26} width="48" height="18" rx="2" fill="#1e293b" />
            <circle className="led-blink" cx="484" cy={119 + i * 26} r="2.4" fill="#4ade80" style={{ animationDelay: `${i * 0.3}s` }} />
            <circle className="led-blink" cx="492" cy={119 + i * 26} r="2.4" fill="#fbbf24" style={{ animationDelay: `${0.5 + i * 0.2}s` }} />
            <rect x="500" y={117 + i * 26} width="18" height="4" rx="2" fill="#334155" />
          </g>
        ))}
        <path d="M500,98 V80" stroke="#64748b" strokeWidth="2.5" />
        <circle cx="500" cy="76" r="6" fill="#22d3ee" />
      </g>

      {/* Maya's phone (packet destination) */}
      <g>
        <rect x="758" y="40" width="22" height="38" rx="4" fill="#111827" stroke="#475569" strokeWidth="2" />
        <rect x="761" y="45" width="16" height="27" rx="2" fill={solved[2] ? '#10b981' : '#334155'} />
        {solved[2] && <path d="M764,58 l4,4 l7,-8" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />}
      </g>
      {solved[2] && (
        <g key={`pk-${effectKey}`}>
          <circle className="packet-fly" cx="500" cy="76" r="7" fill="#22d3ee" style={{ '--dx': '269px', '--dy': '-17px' }} />
          <circle className="packet-fly" cx="500" cy="76" r="4" fill="#a5f3fc" style={{ '--dx': '269px', '--dy': '-17px', animationDelay: '120ms' }} />
        </g>
      )}

      {/* Floor */}
      <rect x="0" y="248" width="800" height="92" fill="#1e293b" />
      <g stroke="#0f172a" strokeWidth="2">
        <path d="M0,270 H800 M0,294 H800 M0,318 H800" />
        <path d="M120,248 V270 M330,270 V294 M560,248 V270 M690,294 V318 M220,318 V340" />
      </g>
      {/* Rug */}
      <ellipse cx="400" cy="300" rx="230" ry="26" fill="#312e81" opacity="0.6" />
    </g>
  );
}
