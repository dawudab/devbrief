import { SPRITES, toRuns } from '@/components/landing/story/storySprites';

/**
 * A 16×25 pixel-art character. (x, y) is the point between the feet in scene units; `scale` is an integer
 * multiplier so pixels stay crisp. `working` switches the arm-tapping cycle on; `mood` swaps the face rows.
 */
export function PixelSprite({ who, x, y, scale = 2, mood = 'worried', working = false, phone = false, phoneGlow = false }) {
  const def = SPRITES[who];
  const runs = toRuns(def.rows(mood));
  return (
    <g transform={`translate(${x - 8 * scale} ${y - 25 * scale}) scale(${scale})`}>
      <rect x={2} y={24.5} width={12} height={1} fill="#000" opacity={0.18} />
      <g className={working ? 'sprite-idle sprite-work' : 'sprite-idle'}>
        {runs.map(([rx, ry, w, ch]) => (
          <rect key={`${rx}-${ry}`} x={rx} y={ry} width={w} height={1} fill={def.palette[ch]} />
        ))}
        <g className="sprite-arm">
          <rect x={0} y={13} width={2} height={5} fill={def.sleeve} />
          <rect x={0} y={18} width={2} height={2} fill={def.skin} />
        </g>
        <g className="sprite-arm sprite-arm-b">
          <rect x={14} y={13} width={2} height={5} fill={def.sleeve} />
          <rect x={14} y={18} width={2} height={2} fill={def.skin} />
          {phone && (
            <>
              <rect x={14} y={16} width={3} height={4} fill="#111827" />
              <rect x={15} y={17} width={1} height={2} fill={phoneGlow ? '#34d399' : '#60a5fa'} />
            </>
          )}
        </g>
        <g className="sprite-blink">
          <rect x={5} y={7} width={1} height={2} fill={def.skin} />
          <rect x={10} y={7} width={1} height={2} fill={def.skin} />
        </g>
      </g>
    </g>
  );
}
