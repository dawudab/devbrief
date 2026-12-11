/**
 * Deterministic integer pixel-matrix renderer.
 *
 * A matrix is `{ w, h, palette, layers: { body, legs, bangs, hands, fx }, blink, glint }` where every layer is a
 * color-indexed `w × h` grid (0 = transparent). Each layer is drawn on its own `viewBox="0 0 w h"` grid with
 * `shape-rendering="crispEdges"` and `preserveAspectRatio="xMidYMid meet"`, so one matrix cell is always exactly one
 * square 1×1 unit: characters can be placed and integer-scaled but never stretched or squished.
 *
 * For a light DOM, horizontal runs of same-colored 1×1 cells are emitted as one integer-aligned `<path>` sub-rectangle
 * per run (`M x y h n v1 h-n z`) and grouped per color, instead of thousands of separate `<rect>` nodes.
 */
const runCache = new WeakMap();

function layerPaths(grid, w, h, palette) {
  if (runCache.has(grid)) return runCache.get(grid);
  const byColor = new Map();
  for (let y = 0; y < h; y += 1) {
    let x = 0;
    while (x < w) {
      const id = grid[y * w + x];
      if (!id) {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < w && grid[y * w + end] === id) end += 1;
      const color = palette[id];
      byColor.set(color, `${byColor.get(color) || ''}M${x} ${y}h${end - x}v1h${x - end}z`);
      x = end;
    }
  }
  const out = [...byColor.entries()];
  runCache.set(grid, out);
  return out;
}

function Layer({ matrix, name }) {
  const grid = matrix.layers[name];
  if (!grid) return null;
  return layerPaths(grid, matrix.w, matrix.h, matrix.palette).map(([fill, d]) => <path key={fill} d={d} fill={fill} />);
}

function Cells({ list }) {
  return list.map(([x, y, w, h, fill], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />);
}

/**
 * Places a matrix with its bottom-centre at (x, y) in the parent's units, at an integer `scale`.
 * Layer animation: legs static → body breathes (2 frames) → bangs sway → blink overlay frame → hands (work) → glint → fx.
 */
export function PixelMatrix({ matrix, x = 0, y = 0, scale = 1, working = false, label }) {
  const { w, h } = matrix;
  const k = Math.max(1, Math.round(scale));
  return (
    <svg
      x={x - (w * k) / 2}
      y={y - h * k}
      width={w * k}
      height={h * k}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="xMidYMid meet"
      shapeRendering="crispEdges"
      overflow="visible"
      className="pixel-art"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <Layer matrix={matrix} name="legs" />
      <g className="anime-idle">
        <Layer matrix={matrix} name="body" />
        <g className="anime-bangs">
          <Layer matrix={matrix} name="bangs" />
        </g>
        <g className="anime-blink">
          <Cells list={matrix.blink} />
        </g>
        <g className={working ? 'anime-work' : undefined}>
          <Layer matrix={matrix} name="hands" />
        </g>
        {matrix.glint.length > 0 && (
          <g className="anime-glint">
            <Cells list={matrix.glint} />
          </g>
        )}
        <g className="anime-sparkle">
          <Layer matrix={matrix} name="fx" />
        </g>
      </g>
    </svg>
  );
}
