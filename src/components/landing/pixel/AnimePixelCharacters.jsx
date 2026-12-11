import { getCharacterMatrix } from '@/components/landing/pixel/animeCharacterArt';
import { PixelMatrix } from '@/components/landing/pixel/PixelMatrixRenderer';

/**
 * Maya & Alex as integer pixel matrices (see PixelMatrixRenderer). (x, y) = bottom-centre in scene units; `scale` is an
 * integer multiplier. `mood` is 'thought' (puzzled / late-night sprint) or 'speech' (relieved smile / confident grin).
 */

/** Maya, 64×64 mid-body (head → hips). */
export function MayaMid({ x, y, mood, working, scale = 1 }) {
  return <PixelMatrix matrix={getCharacterMatrix('maya', 'mid', mood)} x={x} y={y} scale={scale} working={working} />;
}

/** Maya, 80×80 close-up portrait. `free` = arms out of frame (the scene draws the foreground phone + hand). */
export function MayaPortrait({ x, y, mood, working, scale = 2, free = false }) {
  return <PixelMatrix matrix={getCharacterMatrix('maya', free ? 'portraitFree' : 'portrait', mood)} x={x} y={y} scale={scale} working={working} />;
}

/** Alex, 64×64 mid-body (hand on temple while thinking, thumbs-up when speaking). */
export function AlexMid({ x, y, mood, working, scale = 1 }) {
  return <PixelMatrix matrix={getCharacterMatrix('alex', 'mid', mood)} x={x} y={y} scale={scale} working={working} />;
}

/** Alex, 80×80 close-up portrait. `free` = hands down on a keyboard drawn by the scene. */
export function AlexPortrait({ x, y, mood, working, scale = 2, free = false }) {
  return <PixelMatrix matrix={getCharacterMatrix('alex', free ? 'portraitFree' : 'portrait', mood)} x={x} y={y} scale={scale} working={working} />;
}

/** Alex, 80×80 over-the-shoulder view (back of head, glasses in profile) for the monitor close-up. */
export function AlexBack({ x, y, mood, working, scale = 2 }) {
  return <PixelMatrix matrix={getCharacterMatrix('alex', 'back', mood)} x={x} y={y} scale={scale} working={working} />;
}
