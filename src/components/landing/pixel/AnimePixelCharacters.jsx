import { getCharacterArt } from '@/components/landing/pixel/animeCharacterArt';

/** Merges same-colour runs into one <path> per colour (keeps the DOM tiny even for high-detail sprites). */
function Runs({ runs }) {
  const byColor = new Map();
  runs.forEach(([x, y, w, c]) => byColor.set(c, (byColor.get(c) || '') + `M${x} ${y}h${w}v1h${-w}z`));
  return [...byColor].map(([fill, d]) => <path key={fill} d={d} fill={fill} />);
}

function Rects({ list }) {
  return list.map(([x, y, w, h, fill], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />);
}

/**
 * Renders a pre-shaded character. (x, y) = bottom-centre in scene units; `scale` is an integer pixel multiplier.
 * Layers: legs (static) → body (breathing) → bangs (sway) → blink → hands (typing/working) → glint → sparkles.
 */
function Sprite({ art, x, y, scale, working }) {
  const { w, h, layers, blink, glint } = art;
  return (
    <g transform={`translate(${x - (w * scale) / 2} ${y - h * scale}) scale(${scale})`}>
      <Runs runs={layers.legs} />
      <g className="anime-idle">
        <Runs runs={layers.body} />
        <g className="anime-bangs">
          <Runs runs={layers.bangs} />
        </g>
        <g className="anime-blink">
          <Rects list={blink} />
        </g>
        <g className={working ? 'anime-work' : undefined}>
          <Runs runs={layers.hands} />
        </g>
        {glint.length > 0 && (
          <g className="anime-glint">
            <Rects list={glint} />
          </g>
        )}
        <g className="anime-sparkle">
          <Runs runs={layers.fx} />
        </g>
      </g>
    </g>
  );
}

/** Full-body Maya (40×88 grid). `mood`: 'thought' | 'speech'. */
export function MayaSprite({ x, y, mood, working, scale = 1 }) {
  return <Sprite art={getCharacterArt('maya', 'full', mood)} x={x} y={y} scale={scale} working={working} />;
}

/**
 * Close-up Maya bust portrait (dedicated 64×84 grid, drawn at 2× for close-ups). `free` = arms out of frame (the scene
 * draws a foreground prop instead of the phone she normally holds).
 */
export function MayaPortrait({ x, y, mood, working, scale = 2, free = false }) {
  return <Sprite art={getCharacterArt('maya', free ? 'bustFree' : 'bust', mood)} x={x} y={y} scale={scale} working={working} />;
}

/** Full-body Alex (cyan/violet rim light; emerald screen glow on the face once his work is translated). */
export function AlexSprite({ x, y, mood, working, scale = 1 }) {
  return <Sprite art={getCharacterArt('alex', 'full', mood)} x={x} y={y} scale={scale} working={working} />;
}

/** Close-up Alex bust portrait (dedicated 64×84 grid). `free` = hands down on a keyboard drawn by the scene. */
export function AlexPortrait({ x, y, mood, working, scale = 2, free = false }) {
  return <Sprite art={getCharacterArt('alex', free ? 'bustFree' : 'bust', mood)} x={x} y={y} scale={scale} working={working} />;
}

/** Over-the-shoulder Alex (back / profile view, 64×84 grid) for the monitor close-up. */
export function AlexBackPortrait({ x, y, mood, working, scale = 2 }) {
  return <Sprite art={getCharacterArt('alex', 'back', mood)} x={x} y={y} scale={scale} working={working} />;
}
