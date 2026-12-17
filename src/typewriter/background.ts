import { readUpload } from '../upload';

export interface SceneBackground {
  id: string; image: string; width: number; height: number;
  /** Fractions of the cropped overflow, independent of phone dimensions. */
  x: number; y: number; zoom: number;
}
export const MAX_BACKGROUND_DATA = 650000;
export function validBackground(value: unknown): value is SceneBackground {
  const b = value as SceneBackground | null;
  return !!b && typeof b.id === 'string' && /^[a-zA-Z0-9-]{1,100}$/.test(b.id) &&
    typeof b.image === 'string' && b.image.length <= MAX_BACKGROUND_DATA && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(b.image) &&
    [b.width, b.height, b.x, b.y, b.zoom].every(n => typeof n === 'number' && Number.isFinite(n)) &&
    b.width >= 1 && b.width <= 1600 && b.height >= 1 && b.height <= 1600 && b.x >= 0 && b.x <= 1 && b.y >= 0 && b.y <= 1 && b.zoom >= 1 && b.zoom <= 3;
}
export function backgroundPlacement(b: Pick<SceneBackground, 'width' | 'height' | 'x' | 'y' | 'zoom'>, width: number, height: number) {
  const scale = Math.max(width / b.width, height / b.height) * b.zoom;
  const w = b.width * scale, h = b.height * scale;
  return { left: (width - w) * b.x, top: (height - h) * b.y, width: w, height: h };
}
export async function prepareBackground(file: File): Promise<Omit<SceneBackground, 'id'>> {
  const source = await readUpload(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('图片无法打开，请换一张。')); img.src = source;
  });
  const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  let width = Math.max(1, Math.round(image.naturalWidth * scale)), height = Math.max(1, Math.round(image.naturalHeight * scale));
  // Store one compressed image separately from the layout, below 1 MB/key.
  // Reframing reuses this image; it never re-encodes a previously cropped copy.
  for (let attempt = 0; attempt < 6; attempt++) {
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('当前设备暂时无法处理背景图片。');
    ctx.fillStyle = '#087fad'; ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    const data = canvas.toDataURL('image/jpeg', attempt ? .78 : .88);
    if (data.startsWith('data:image/jpeg;base64,') && data.length <= MAX_BACKGROUND_DATA) return { image: data, width, height, x: .5, y: .5, zoom: 1 };
    width = Math.max(1, Math.floor(width * .8)); height = Math.max(1, Math.floor(height * .8));
  }
  throw new Error('图片细节太多，请换一张小一点的图片。');
}
