import { createBlock, layoutText, PAPER, type Draft } from './model';

/** First-use artwork uses ordinary objects, with no special editing rules. */
export function createStarterDraft(): Draft {
  const bounds = { x: 0, y: 0, width: PAPER.width, height: PAPER.height };
  const text = { ...createBlock(60, 390, 'HELLO,\nWORLD!', 3, 'airy', bounds), width: 600 };
  const layout = layoutText(text, bounds);
  text.width = layout.width;
  text.x = (PAPER.width - text.width) / 2;
  return { version: 2, blocks: [text], stickers: [
    { id: `${text.id}-butterfly`, kind: 'butterfly', x: 220, y: 260, size: 5 },
    { id: `${text.id}-cock`, kind: 'bubble-cock', x: 500, y: 260, size: 4 },
  ] };
}
