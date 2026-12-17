import { asset } from '../catalog';
import { ART, WAND_FILM } from '../art';
import { loadImage } from '../export/images';
import { glyphUrl, layoutText, visibleGlyphs, PAPER, stickerBox, getProp, propBox, propRotation, PROP_KINDS, type Draft } from './model';
import { isHanziFile, prepareHanziFont } from './hanzi';
import watermarkUrl from './signature/typewriter-export-watermark.png';
import { backgroundPlacement } from './background';

export async function renderArtwork(draft: Draft, transparent = false) {
  const glyphs = draft.blocks.reduce<{ file?: string; x: number; y: number; width: number; height: number }[]>((all, b) => all.concat(visibleGlyphs(b, draft.bounds).map(g => ({ ...g, x: b.x + g.x, y: b.y + g.y }))), []);
  if (draft.blocks.some(b => layoutText(b, draft.bounds).overflow) || glyphs.some(g => !g.file)) throw new Error('请先调整文字，再保存作品。');
  if (glyphs.some(g => isHanziFile(g.file!))) await prepareHanziFont();
  const canvas = document.createElement('canvas');
  const bounds = draft.bounds || { x: 0, y: 0, width: PAPER.width, height: PAPER.height };
  canvas.width = Math.round(bounds.width * 2); canvas.height = Math.round(bounds.height * 2);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前设备暂时无法保存图片。');
  const urls = Array.from(new Set([
    ...(transparent ? [] : [draft.background?.image || asset('sea.webp')]),
    ART.bottleBody, ART.bottleCap, asset('wand.png'), watermarkUrl,
    ...glyphs.map(g => glyphUrl(g.file!)), ...draft.stickers.map(s => stickerBox(s).art.url),
  ]));
  const images = new Map(await Promise.all(urls.map(async url => [url, await loadImage(url)] as const)));
  ctx.scale(2, 2); ctx.translate(-bounds.x, -bounds.y);
  if (!transparent) {
    const bg = images.get(draft.background?.image || asset('sea.webp'))!;
    const placement = backgroundPlacement(draft.background || { width: bg.width, height: bg.height, x: .5, y: 1, zoom: 1 }, bounds.width, bounds.height);
    ctx.drawImage(bg, bounds.x + placement.left, bounds.y + placement.top, placement.width, placement.height);
  }
  ctx.imageSmoothingEnabled = false;
  // Props sit behind the bubbles in the sea. Render their authored layers
  // in the same order and coordinate system for both opaque and clear PNGs.
  for (const kind of PROP_KINDS) {
    const prop = getProp(draft, kind), box = propBox(kind, prop);
    ctx.save(); ctx.translate(prop.x, prop.y); ctx.rotate(propRotation(kind, prop) * Math.PI / 180);
    for (const url of kind === 'bottle' ? [ART.bottleBody, ART.bottleCap] : [asset('wand.png')]) {
      ctx.drawImage(images.get(url)!, -box.width / 2, -box.height / 2, box.width, box.height);
    }
    if (kind === 'wand') {
      ctx.translate(-box.width / 2, -box.height / 2); ctx.scale(box.width / 10, box.height / 31);
      for (const part of WAND_FILM) {
        ctx.fillStyle = part.color; ctx.globalAlpha = part.opacity; ctx.fill(new Path2D(part.path));
      }
    }
    ctx.restore();
  }
  for (const g of glyphs) ctx.drawImage(images.get(glyphUrl(g.file!))!, g.x, g.y, g.width, g.height);
  for (const s of draft.stickers) {
    const { art, width, height } = stickerBox(s);
    ctx.imageSmoothingEnabled = !!s.photo;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate((s.rotation || 0) * Math.PI / 180);
    ctx.drawImage(images.get(art.url)!, -width / 2, -height / 2, width, height); ctx.restore();
  }
  // Anchor to the exported sea bounds, including extended/negative origins.
  // The same transparent, authored stamp is baked into both PNG variants.
  const watermark = images.get(watermarkUrl)!;
  const margin = 24, width = Math.min(watermark.width / 2, bounds.width - margin * 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(watermark, bounds.x + margin, bounds.y + margin, width, width * watermark.height / watermark.width);
  return canvas.toDataURL('image/png');
}
