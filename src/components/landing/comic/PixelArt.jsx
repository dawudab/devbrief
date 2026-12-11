import { useId } from 'react';

/**
 * Renders its children (the detailed vector character art) as crisp pixel art, while the surrounding scene stays smooth.
 *
 * An SVG filter first thickens the dark ink lines slightly (so eyes, mouths and fingers survive sampling), samples the
 * art once per `cell` (world units) on a grid anchored to the world origin, blows each sample up into a solid square,
 * snaps alpha to on/off (faint glows and soft shadows drop out), quantizes colours into a sprite palette and adds a
 * one-pixel ink outline around the silhouette. Because it is a live filter, the CSS motion inside (breathing, blinking, hair
 * sway, typing) keeps playing and re-pixelates every frame, like a sprite.
 *
 * `x`, `y`, `w`, `h` bound the area to pixelate in world units: the filter's raster region, anything outside is cut.
 * The wrapper must sit directly in world space (no transform), so the grid is the same for every layer.
 */
export function PixelArt({ x, y, w, h, cell = 3, ink = '#1b1b2a', levels = 24, children }) {
  const id = `cm-px-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  // Snap the region to the world grid so every pixelated layer of the same cell size shares one pixel grid.
  const X = Math.floor((x - cell) / cell) * cell;
  const Y = Math.floor((y - cell) / cell) * cell;
  const W = Math.ceil((w + cell * 3) / cell) * cell;
  const H = Math.ceil((h + cell * 3) / cell) * cell;
  // Sample dot (wide enough to survive small screens), then a dilation that grows it to exactly one cell.
  const dot = Math.max(0.6, cell * 0.34);
  const grow = (cell - dot) / 2;
  const table = Array.from({ length: levels }, (_, i) => (i / (levels - 1)).toFixed(3)).join(' ');
  return (
    <g>
      <defs>
        <filter id={id} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x={X} y={Y} width={W} height={H} colorInterpolationFilters="sRGB">
          <feFlood x={X + grow} y={Y + grow} width={dot} height={dot} floodColor="#000" result="dot" />
          <feComposite in="dot" in2="dot" operator="over" x={X} y={Y} width={cell} height={cell} result="cell" />
          <feTile in="cell" x={X} y={Y} width={W} height={H} result="grid" />
          <feMorphology in="SourceGraphic" operator="erode" radius={cell * 0.22} result="inked" />
          <feComposite in="inked" in2="grid" operator="in" result="samples" />
          <feMorphology in="samples" operator="dilate" radius={grow} result="blocks" />
          <feComponentTransfer in="blocks" result="sprite">
            <feFuncR type="discrete" tableValues={table} />
            <feFuncG type="discrete" tableValues={table} />
            <feFuncB type="discrete" tableValues={table} />
            <feFuncA type="discrete" tableValues="0 1" />
          </feComponentTransfer>
          <feMorphology in="sprite" operator="dilate" radius={cell * 0.98} result="halo" />
          <feFlood floodColor={ink} result="ink" />
          <feComposite in="ink" in2="halo" operator="in" result="outline" />
          <feMerge>
            <feMergeNode in="outline" />
            <feMergeNode in="sprite" />
          </feMerge>
        </filter>
      </defs>
      <g filter={`url(#${id})`}>{children}</g>
    </g>
  );
}
