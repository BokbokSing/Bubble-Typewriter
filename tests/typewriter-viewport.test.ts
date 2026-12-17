import { describe, expect, it } from 'vitest';
import { updateSceneViewport, type SceneViewport } from '../src/typewriter/viewport';

const full: SceneViewport = { width: 390, height: 844, top: 70, bottom: 742, keyboardSession: false };
const visible = (height: number) => ({ ...full, height, bottom: height - 12 });

describe('artwork viewport during a mobile keyboard session', () => {
  it('preserves the full scene until the keyboard finishes closing, including a rapid re-focus', () => {
    let scene = updateSceneViewport(full, visible(844), true);
    for (const [height, editing] of [[700, true], [440, true], [440, false], [440, true], [440, false], [600, false], [820, false], [843.5, false]] as const) {
      scene = updateSceneViewport(scene, visible(height), editing);
      expect(scene.height).toBe(844);
      expect(scene.width).toBe(390);
    }
    expect(updateSceneViewport(scene, full, false)).toEqual(full);
  });

  it('does not confuse a real viewport resize or rotation with a keyboard', () => {
    expect(updateSceneViewport(full, visible(700), false).height).toBe(700);
    const focused = updateSceneViewport(full, visible(440), true);
    const rotated = updateSceneViewport(focused, { width: 844, height: 230, top: 50, bottom: 218 }, true);
    expect(rotated.width).toBe(844);
    expect(rotated.height).toBe(230);
    const recovered = updateSceneViewport(rotated, { ...rotated, height: 390 }, true);
    expect(recovered.height).toBe(390);
    expect(updateSceneViewport(recovered, { ...recovered, bottom: 288 }, false).keyboardSession).toBe(false);
  });

  it('keeps the scene when blur arrives during keyboard opening, even without a large-height threshold', () => {
    const focused = updateSceneViewport(full, visible(844), true);
    const opening = updateSceneViewport(focused, visible(790), false);
    expect(opening.height).toBe(844);
    expect(updateSceneViewport(opening, visible(440), false).height).toBe(844);
  });
});
