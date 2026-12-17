import { bubbleName } from './collection';
import type { BubbleSnapshot } from './types';

export const ARTWORK_AUTHORS = {
  'pixel-fiber-ball': { handle: '@像素纤维球' },
  // Provisional official account, supplied by the authors; change this one value later.
  official: { handle: '@TudesdayPark' },
} as const;
export type ArtworkAuthorId = keyof typeof ARTWORK_AUTHORS;

export function artworkAuthor(bubble: Pick<BubbleSnapshot, 'recipeId' | 'authorId'>) {
  const id = bubble.authorId && Object.hasOwn(ARTWORK_AUTHORS,bubble.authorId) ? bubble.authorId
    : bubble.recipeId.startsWith('custom-') ? 'official' : 'pixel-fiber-ball';
  return ARTWORK_AUTHORS[id];
}

export function patternFilename(bubble: BubbleSnapshot) {
  const name = bubbleName(bubble).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  return `${name}-${artworkAuthor(bubble).handle}-拼豆图纸.png`;
}
