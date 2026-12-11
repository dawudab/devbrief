/**
 * Shared cutscene geometry. The world is 400 × 160 scene units; every backdrop extends far beyond it
 * (x −320…1280, y −100…260) so the camera can widen or pull back without ever showing an edge.
 *
 * Camera rules (see StoryAdventureStage): the view is always bottom-anchored at y = 160, scaled uniformly, and wide
 * enough to contain the scene's `focus` span [x0, x1] (character + key prop) — so faces and focal props are never cut.
 * Prop rectangles below are shared by the SVG art and the HTML overlays drawn on top of them.
 */
export const WORLD_W = 400;
export const WORLD_H = 160;

/** Maya · scene 2 — big foreground phone; `screen` is where the DevBrief summary text goes. */
export const heroPhone = { x: 118, y: 26, w: 60, h: 150, screen: { x: 124, y: 40, w: 48, h: 96 } };

/** Maya · scene 3 — glowing action badges beside her. */
export const actionPills = [
  { x: 206, y: 50, w: 104, h: 15 },
  { x: 206, y: 70, w: 140, h: 15 },
];

/** Maya · scene 4 — framed roadmap board + pinned weekly digest card. */
export const roadmapBoard = { x: 182, y: 14, w: 120, h: 96 };
export const digestCard = { x: 312, y: 24, w: 48, h: 64 };

/** Alex · scene 2 — studio monitor (over-the-shoulder); `screen` holds the AI Council UI. */
export const councilMonitor = { x: 58, y: 6, w: 180, h: 126, screen: { x: 64, y: 12, w: 168, h: 112 } };

/** Alex · scene 4 — split-screen finale banner. */
export const finaleBanner = { x: 140, y: 136, w: 140, h: 20 };
