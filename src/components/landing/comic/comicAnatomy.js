/**
 * Geometry helpers for the comic characters: smooth tapered limbs from a few joint points.
 *
 * A limb is a list of joints ([x, y] shoulder → elbow → wrist) and a full width at each joint. The outline is offset
 * along each joint's normal and both edges pass through Catmull-Rom curves, so upper arm, elbow and forearm flow
 * into each other with natural taper instead of capsule shapes.
 */
const r1 = (v) => Math.round(v * 10) / 10;

function smooth(pts) {
  let d = '';
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${r1(c1[0])},${r1(c1[1])} ${r1(c2[0])},${r1(c2[1])} ${r1(p2[0])},${r1(p2[1])}`;
  }
  return d;
}

function normalAt(pts, i) {
  const a = pts[Math.max(0, i - 1)];
  const b = pts[Math.min(pts.length - 1, i + 1)];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [-dy / len, dx / len];
}

/** Outline of a tapered limb. `offset` shifts the band sideways (fraction of the local width), for cel shading. */
export function limbPath(pts, widths, offset = 0) {
  const L = [];
  const R = [];
  pts.forEach((p, i) => {
    const [nx, ny] = normalAt(pts, i);
    const h = widths[i] / 2;
    const o = offset * widths[i];
    L.push([p[0] + nx * (h + o), p[1] + ny * (h + o)]);
    R.push([p[0] - nx * (h - o), p[1] - ny * (h - o)]);
  });
  const Rr = [...R].reverse();
  const end = Rr[0];
  const start = L[0];
  return `M${r1(start[0])},${r1(start[1])}${smooth(L)} L${r1(end[0])},${r1(end[1])}${smooth(Rr)} Z`;
}

/** Angle in degrees of the last limb segment (used to orient cuffs and hands). */
export function endAngle(pts) {
  const a = pts[pts.length - 2];
  const b = pts[pts.length - 1];
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
}

/** Pixel-art cell size for a character drawn at scale `s`: finer on wide shots, chunkier on close-ups (2.5–5 units). */
export function pixelCell(s) {
  return Math.max(2.5, Math.min(5, Math.round(s * 6) / 2));
}
