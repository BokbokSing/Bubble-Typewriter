import manifest from '../manifests/typewriter.json';
import { asset, RECIPES } from '../catalog';
import { HANZI_GRID, HANZI_PREFIX, hanziImage, isHanziFile, supportsHanzi } from './hanzi';
export interface Glyph { file: string; width: number; height: number; baseline?: number; capHeight?: number; advance?: number; fullwidth?: boolean }
export const GLYPHS: Record<string, Glyph> = manifest.glyphs;
const hanzi: Glyph = { file: '', width: HANZI_GRID, height: HANZI_GRID, baseline: 26, capHeight: 24, advance: HANZI_GRID };
export const glyphFor = (char: string): Glyph | undefined => GLYPHS[char] || (supportsHanzi(char) ? { ...hanzi, file: HANZI_PREFIX + char.codePointAt(0)!.toString(16) } : undefined);
export const glyphUrl = (file: string) => isHanziFile(file) ? hanziImage(file) : asset(`typewriter/${file}`);
export interface Decoration { id: string; name: string; url: string; width: number; height: number }
export const DECORATIONS: Decoration[] = [
  ...RECIPES.map(recipe => {
    const v = recipe.variants.find(v => v.key === 'M') || recipe.variants[0];
    return { id: recipe.id, name: recipe.name, url: v.url, width: v.width, height: v.height };
  }),
  { id: 'bikini-bottom', name: 'BIKINI BOTTOM', url: glyphUrl(manifest.combo.file), width: manifest.combo.width, height: manifest.combo.height },
];
