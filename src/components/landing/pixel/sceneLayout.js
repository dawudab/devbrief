/**
 * Shared scene geometry (400 × 225 scene units) used by both the SVG art and the HTML overlays, so labels always sit
 * on the prop they describe. `narrow` = portrait / phone stages, where only ~150 units of width are visible.
 */
export const VIEW_W = 400;
export const VIEW_H = 225;

/** Café wall board (Maya · scene 4). */
export const roadmapBoard = (narrow) => ({ x: narrow ? 172 : 203, y: 43, w: 110, h: 98 });
export const digestCard = { x: 335, y: 57, w: 46, h: 64 };

/** Big foreground phone (Maya · scene 2); `screen` is where the HTML DevBrief summary is rendered. */
export const heroPhone = { x: 138, y: 100, w: 62, h: 140, screen: { x: 144, y: 114, w: 50, h: 86 } };

/** Studio monitor (Alex · scene 2, over-the-shoulder). */
export const councilMonitor = (narrow) => (narrow ? { x: 112, y: 26, w: 160, h: 150 } : { x: 14, y: 18, w: 244, h: 172 });
export const alexBackPos = (narrow) => (narrow ? { x: 244, y: 232, scale: 1 } : { x: 322, y: 240, scale: 2 });

/** Split-screen finale (scene 4 of Alex). */
export const splitPos = (narrow) =>
  narrow
    ? { maya: { x: 164, y: 216, scale: 1 }, alex: { x: 236, y: 216, scale: 1 }, banner: [200, 108] }
    : { maya: { x: 110, y: 240, scale: 2 }, alex: { x: 290, y: 240, scale: 2 }, banner: [204, 170] };
