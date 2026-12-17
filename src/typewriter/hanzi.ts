import coverage from './hanzi-coverage.json';
import { BUBBLE_GRID, drawBubbleFrame } from './bubbleFrame';

export const HANZI_PREFIX = 'hanzi:';
export const HANZI_GRID = BUBBLE_GRID;
export function supportsHanzi(char: string) {
  if (Array.from(char).length !== 1) return false;
  const code = char.codePointAt(0)!;
  let lo = 0, hi = coverage.ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1, [start, end] = coverage.ranges[mid];
    if (code < start) hi = mid - 1; else if (code > end) lo = mid + 1; else return true;
  }
  return false;
}
export const isHanziFile = (file: string) => file.indexOf(HANZI_PREFIX) === 0;
let ready = false, fontPromise: Promise<void> | undefined;
export function prepareHanziFont(): Promise<void> {
  if (!fontPromise) fontPromise = (async () => {
    if (!document.fonts) throw new Error('当前浏览器暂时无法加载汉字字体。');
    const faces = await document.fonts.load('12px BubblePixel', '永');
    if (!faces.length) throw new Error('汉字字体没有加载好，请重新打开工具。');
    ready = true;
  })().catch(error => { fontPromise = undefined; throw error; });
  return fontPromise;
}

const cache = new Map<string, string>();
/** Native 12px glyphs, integer cells and a one-cell hard lower-right offset. */
export function hanziImage(file: string) {
  const hit = cache.get(file); if (hit) return hit;
  if (!ready) throw new Error('汉字字体还在加载。');
  const char = String.fromCodePoint(parseInt(file.slice(HANZI_PREFIX.length), 16));
  if (!supportsHanzi(char)) throw new Error(`还没有这个汉字：${char}`);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('当前设备暂时无法绘制汉字。');
  drawBubbleFrame(ctx, 256);
  // Rasterize at the font's native grid first. Thresholding prevents browser
  // font rasterizers from introducing translucent edge pixels.
  const mask = document.createElement('canvas'); mask.width = mask.height = 24;
  const ink = mask.getContext('2d')!;
  ink.font = '12px BubblePixel'; ink.textBaseline = 'alphabetic';
  ink.fillStyle = '#ffffff'; ink.fillText(char, 4, 16);
  const pixels = ink.getImageData(0, 0, 24, 24).data;
  const cells: { x: number; y: number }[] = [];
  let left = 24, top = 24, right = 0, bottom = 0;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    if (pixels[(y * 24 + x) * 4 + 3] < 128) continue;
    cells.push({ x, y }); left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (!cells.length) throw new Error(`还没有这个汉字：${char}`);
  // Each authored font pixel becomes one solid 12×12 cell in the cached image.
  // Center the combined face and shadow, leaving space before the bubble rim.
  const cell = 12, x = Math.floor((256 - (right - left + 2) * cell) / 2), y = Math.floor((256 - (bottom - top + 2) * cell) / 2);
  for (const [offset, color] of [[1, '#164f72'], [0, '#feffff']] as const) {
    ctx.fillStyle = color;
    for (const p of cells) ctx.fillRect(x + (p.x - left + offset) * cell, y + (p.y - top + offset) * cell, cell, cell);
  }
  const url = canvas.toDataURL('image/png'); cache.set(file, url);
  if (cache.size > 256) cache.delete(cache.keys().next().value!);
  return url;
}
