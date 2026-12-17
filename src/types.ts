import type { ArtworkAuthorId } from './attribution';
export type SizeKey = 'S' | 'M' | 'L';
export interface Variant { key: SizeKey; width: number; height: number; url: string; draft?: boolean }
export interface Recipe { id: string; name: string; description: string; reference: string; variants: Variant[]; palette: string[]; authorId?: ArtworkAuthorId }
export interface BubbleSnapshot { id: string; recipeId: string; name: string; customName?: string; variant: Variant; palette: string[]; createdAt: string; authorId?: ArtworkAuthorId }
export interface FloatingBubble extends BubbleSnapshot { x: number; y: number; vx: number; vy: number; age: number; fading?: number }
export interface CollectionItem extends BubbleSnapshot { collectionId: string; ownerId: string; capturedAt: string; slot: number }
export interface CollectionShelf { items: CollectionItem[]; pageCount: number }
export interface DemoUser { id: string; name: string }
export interface GenerateRequest { sampleId: string; file?: File }
export interface GenerateResult { recipe: Recipe; mode: 'mock'; uploadedFileName?: string }
export interface BubbleApi {
  listRecipes(): Promise<Recipe[]>;
  generate(request: GenerateRequest): Promise<GenerateResult>;
  getSession(): Promise<DemoUser | null>;
  signIn(name: string): Promise<DemoUser>;
  signOut(): Promise<void>;
  getCollection(userId: string): Promise<CollectionShelf>;
  capture(userId: string, bubble: BubbleSnapshot, preferredSlot?: number): Promise<CollectionItem>;
  rename(userId: string, collectionId: string, name: string): Promise<CollectionItem>;
  release(userId: string, collectionId: string): Promise<BubbleSnapshot>;
}
