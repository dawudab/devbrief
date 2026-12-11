/**
 * Tiny pixel-art rasteriser + cel-shader for the landing story (no dependencies).
 *
 * Art is drawn as *parts* (hair, skin, apron…) onto an integer grid with simple primitives. `renderArt` then shades
 * every part automatically:
 *   - silhouette pixels touching transparency → dark-indigo outline (#161326)
 *   - pixels where a part sits on top of a lower part → that part's darker "line" tone (internal contour)
 *   - pixels under a higher part on the light side → shadow (e.g. bangs casting shade on the forehead)
 *   - first pixel facing the light → rim light; next two → highlight; the far side → shadow; the rest → base
 * Parts with a fixed `color` (eyes, buttons, sparkles) are not shaded.
 *
 * Special layers (`bangs`, `hands`, `fx`) are drawn into the full canvas only, so the base layer still contains what
 * is underneath them: that lets those layers animate (sway, typing) without revealing holes.
 */
export const OUTLINE = '#161326';
const N4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const SPECIAL_LAYERS = new Set(['bangs', 'hands', 'fx']);

export function createArt(w, h, parts) {
  const full = new Array(w * h).fill(null);
  const base = new Array(w * h).fill(null);
  const meta = { blink: [], glint: [] };

  const put = (x, y, p) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (xi < 0 || yi < 0 || xi >= w || yi >= h) return;
    const i = yi * w + xi;
    full[i] = p;
    if (!p || !SPECIAL_LAYERS.has(parts[p]?.layer)) base[i] = p;
  };

  const art = {
    w,
    h,
    full,
    base,
    parts,
    meta,
    px: put,
    rect(x, y, rw, rh, p) {
      for (let yy = Math.floor(y); yy < Math.floor(y + rh); yy += 1) {
        for (let xx = Math.floor(x); xx < Math.floor(x + rw); xx += 1) put(xx, yy, p);
      }
    },
    ellipse(cx, cy, rx, ry, p, clip) {
      for (let yy = Math.floor(cy - ry); yy <= Math.ceil(cy + ry); yy += 1) {
        for (let xx = Math.floor(cx - rx); xx <= Math.ceil(cx + rx); xx += 1) {
          const dx = (xx + 0.5 - cx) / rx;
          const dy = (yy + 0.5 - cy) / ry;
          if (dx * dx + dy * dy <= 1 && (!clip || clip(xx, yy))) put(xx, yy, p);
        }
      }
    },
    poly(pts, p, clip) {
      const ys = pts.map((q) => q[1]);
      for (let y = Math.floor(Math.min(...ys)); y < Math.ceil(Math.max(...ys)); y += 1) {
        const sy = y + 0.5;
        const xs = [];
        for (let i = 0; i < pts.length; i += 1) {
          const [ax, ay] = pts[i];
          const [bx, by] = pts[(i + 1) % pts.length];
          if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) xs.push(ax + ((sy - ay) * (bx - ax)) / (by - ay));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x += 1) if (!clip || clip(x, y)) put(x, y, p);
        }
      }
    },
    line(x0, y0, x1, y1, p, t = 1) {
      const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2) + 1;
      const off = Math.floor(t / 2);
      for (let i = 0; i <= n; i += 1) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n) - off;
        const y = Math.round(y0 + ((y1 - y0) * i) / n) - off;
        for (let a = 0; a < t; a += 1) for (let b = 0; b < t; b += 1) put(x + a, y + b, p);
      }
    },
    /** Paints a char map at (x, y); `legend` maps chars → part keys, '.' is skipped. */
    stamp(x, y, rows, legend) {
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i += 1) {
          const ch = row[i];
          if (ch !== '.' && legend[ch]) put(x + i, y + j, legend[ch]);
        }
      });
    },
  };
  return art;
}

function shade(cells, w, h, parts, [lx, ly]) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? null : cells[y * w + x]);
  const edge = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (cells[y * w + x] && N4.some(([dx, dy]) => at(x + dx, y + dy) === null)) edge[y * w + x] = 1;
    }
  }
  const open = (x, y) => at(x, y) === null || edge[y * w + x] === 1;
  const out = new Array(w * h).fill(null);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const k = cells[i];
      if (!k) continue;
      const P = parts[k];
      if (P.color) {
        out[i] = edge[i] && P.outline ? OUTLINE : P.color;
        continue;
      }
      if (edge[i]) {
        out[i] = OUTLINE;
        continue;
      }
      const T = P.tones;
      const differs = (n) => n && n !== k && parts[n].tones && (!P.group || parts[n].group !== P.group);
      if (N4.some(([dx, dy]) => {
        const n = at(x + dx, y + dy);
        return differs(n) && parts[n].z < P.z;
      })) {
        out[i] = T.line;
        continue;
      }
      const above = (n) => differs(n) && parts[n].z > P.z;
      if (above(at(x + lx, y + ly)) || above(at(x, y - 1)) || above(at(x, y - 2))) {
        out[i] = T.shadow;
        continue;
      }
      if (open(x + lx, y + ly)) out[i] = T.rim;
      else if (open(x + 2 * lx, y + 2 * ly) || open(x + 3 * lx, y + 3 * ly) || open(x + lx, y)) out[i] = T.hl;
      else if (open(x - lx, y - ly) || open(x - 2 * lx, y - 2 * ly) || open(x, y + 2)) out[i] = T.shadow;
      else out[i] = T.base;
    }
  }
  return out;
}

/** Shades the art and merges pixels into horizontal runs per layer: { body, legs, bangs, hands, fx } → [x, y, w, color][]. */
export function renderArt(art, light) {
  const { w, h, full, base, parts } = art;
  const baseColors = shade(base, w, h, parts, light);
  const fullColors = shade(full, w, h, parts, light);
  const layers = { body: [], legs: [], bangs: [], hands: [], fx: [] };

  const emit = (cells, colors, pick) => {
    for (let y = 0; y < h; y += 1) {
      let run = null;
      for (let x = 0; x <= w; x += 1) {
        const i = y * w + x;
        const k = x < w ? cells[i] : null;
        const layer = k ? pick(parts[k].layer) : null;
        const color = layer ? colors[i] : null;
        if (run && (layer !== run.layer || color !== run.color)) {
          layers[run.layer].push([run.x, y, x - run.x, run.color]);
          run = null;
        }
        if (layer && !run) run = { x, layer, color };
      }
    }
  };
  emit(base, baseColors, (layer) => (layer === 'legs' ? 'legs' : 'body'));
  emit(full, fullColors, (layer) => (SPECIAL_LAYERS.has(layer) ? layer : null));
  return { w, h, layers, blink: art.meta.blink, glint: art.meta.glint };
}
