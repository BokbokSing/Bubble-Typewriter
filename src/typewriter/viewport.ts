export interface CanvasViewport {
  width: number;
  height: number;
  top: number;
  bottom: number;
}

export interface SceneViewport extends CanvasViewport { keyboardSession: boolean }

/** Keep the artwork's coordinate system through focus, blur and keyboard animation.
 * Blur often precedes the viewport's recovery. Re-fitting in that interval both
 * shrinks the scene and lets the next tap persist an enlarged document bounds.
 * Only the visible clip/caret pan follows the keyboard, never the artwork fit.
 */
export function updateSceneViewport(previous: SceneViewport, visible: CanvasViewport, editing: boolean): SceneViewport {
  // A real width change (rotation/window resize) needs a new responsive layout.
  if (Math.abs(visible.width - previous.width) > 1) return { ...visible, keyboardSession: editing };
  if (editing || (previous.keyboardSession && visible.height < previous.height - .01)) {
    // A rotated/resized window may grow while its editor is still focused.
    if (visible.height > previous.height) return { ...visible, keyboardSession: true };
    return previous.keyboardSession ? previous : { ...previous, keyboardSession: true };
  }
  return { ...visible, keyboardSession: false };
}
