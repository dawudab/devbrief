/**
 * Shared geometry for the anime comic stage. Every scene is drawn on an 800 × 450 world (comic panel at 16:9) and its
 * backdrop extends far past it, so the camera can frame any container shape without showing an edge.
 *
 * Camera rules (StoryAdventureStage): uniform scale; the scene's `focus` box (faces + focal props) is always fitted,
 * whole, inside the area the bubble and button leave free; `minH` caps zoom so wide shots stay wide on desktop.
 * Prop rectangles are shared by the SVG art and the HTML text overlays drawn on top of it.
 */
export const WORLD_W = 800;
export const WORLD_H = 450;

export const m2Phone = { x: 150, y: 90, w: 180, h: 330, rot: -6, screen: { x: 164, y: 128, w: 152, h: 248 } };
export const m3Cards = [
  { x: 446, y: 132, w: 236, h: 44 },
  { x: 446, y: 188, w: 268, h: 44 },
];
export const m4Board = { x: 110, y: 40, w: 300, h: 250 };
export const m4Bar = { x: 134, y: 136, w: 252, h: 14 };
export const m4Digest = { x: 292, y: 176, w: 100, h: 104 };
export const d2Screen = { x: 88, y: 50, w: 384, h: 282 };
export const d4Banner = { x: 214, y: 386, w: 372, h: 50 };
