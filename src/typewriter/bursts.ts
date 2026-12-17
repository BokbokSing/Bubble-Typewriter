import { BURST_BUDGET, BURST_STYLES, launchBurst, splitBurstShape } from '../game/burst';
import { drawBurst, prepareBurstArtwork, type BurstArtwork, type ShapeBurst } from '../game/burst-renderer';
import type { BurstShape } from '../game/burst';
import type { SizeKey } from '../types';

type LiveBurst = ShapeBurst & { started: number; timeScale: number };
export interface BurstPlayback { timeScale?: number; filter?: string }
/** Adapt the sea's exact contour renderer to DOM sprites, in screen coordinates. */
export class TypewriterBursts {
  private canvas: HTMLCanvasElement;
  private bursts: LiveBurst[] = [];
  private shapes = new Map<string, { shape: BurstShape; artwork?: BurstArtwork }>();
  private raf = 0;
  private ratio = 1;
  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.resize(); }
  resize() {
    this.clear();
    const rect = this.canvas.getBoundingClientRect();
    this.ratio = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(rect.width * this.ratio);
    this.canvas.height = Math.round(rect.height * this.ratio);
  }
  pop(image: HTMLImageElement, width: number, height: number, size: SizeKey, reducedMotion: boolean, rotation = 0, playback: BurstPlayback = {}) {
    if (!image.complete || !image.naturalWidth || !image.isConnected) return false;
    const bounds = image.getBoundingClientRect(), origin = this.canvas.getBoundingClientRect();
    let source: HTMLImageElement | HTMLCanvasElement = image;
    if (rotation) {
      const angle = rotation * Math.PI / 180, w = width, h = height;
      width = Math.ceil(Math.abs(w * Math.cos(angle)) + Math.abs(h * Math.sin(angle)) - 1e-8);
      height = Math.ceil(Math.abs(h * Math.cos(angle)) + Math.abs(w * Math.sin(angle)) - 1e-8);
      const rotated = document.createElement('canvas'); rotated.width = width; rotated.height = height;
      const ctx = rotated.getContext('2d')!; ctx.imageSmoothingEnabled = false;
      ctx.translate(width / 2, height / 2); ctx.rotate(angle); ctx.drawImage(image, -w / 2, -h / 2, w, h);
      source = rotated;
    }
    // Color-match once at native sprite size. Applying a canvas filter while
    // drawing every individual fragment is expensive on software/mobile GPUs.
    if (playback.filter && playback.filter !== 'none') {
      const colored = document.createElement('canvas'); colored.width = width; colored.height = height;
      const ctx = colored.getContext('2d')!; ctx.imageSmoothingEnabled = false;
      ctx.filter = playback.filter; ctx.drawImage(source, 0, 0, width, height); source = colored;
    }
    const pixel = Math.min(bounds.width / width, bounds.height / height);
    const key = `${image.currentSrc || image.src}:${width}x${height}:${size}:${rotation}:${playback.filter || 'none'}`;
    let prepared = this.shapes.get(key);
    if (!prepared) {
      const sample = document.createElement('canvas'); sample.width = width; sample.height = height;
      let rgba: Uint8ClampedArray | undefined;
      try {
        const ctx = sample.getContext('2d');
        if (ctx) { ctx.imageSmoothingEnabled = false; ctx.drawImage(source, 0, 0, width, height); rgba = ctx.getImageData(0, 0, width, height).data; }
      } catch { /* Use the shared renderer's image fade if pixels are unreadable. */ }
      const shape = splitBurstShape(width, height, rgba, BURST_STYLES[size].pieces);
      prepared = { shape, artwork: prepareBurstArtwork(shape) };
      this.shapes.set(key, prepared);
      if (this.shapes.size > 256) this.shapes.delete(this.shapes.keys().next().value!);
    }
    const now = performance.now();
    this.bursts.push({ ...prepared, image: source, pixel, x: bounds.left - origin.left + bounds.width / 2, y: bounds.top - origin.top + bounds.height / 2,
      age: 0, started: now, timeScale: playback.timeScale ?? 1, reducedMotion, pieces: launchBurst(prepared.shape, size, reducedMotion),
      duration: reducedMotion || !prepared.artwork ? .2 : BURST_STYLES[size].duration });
    while (this.bursts.length > 8 || this.bursts.reduce((n, b) => n + b.pieces.length, 0) > BURST_BUDGET) this.bursts.shift();
    cancelAnimationFrame(this.raf); this.tick(now);
    return true;
  }
  private tick = (now: number) => {
    for (const burst of this.bursts) burst.age = Math.max(0, (now - burst.started) / 1000) * burst.timeScale;
    this.bursts = this.bursts.filter(b => b.age < b.duration);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width / this.ratio, this.canvas.height / this.ratio);
    for (const burst of this.bursts) drawBurst(ctx, burst, 1);
    this.canvas.dataset.activeBursts = String(this.bursts.length);
    this.canvas.dataset.pieces = String(this.bursts.reduce((n, b) => n + b.pieces.length, 0));
    if (this.bursts.length) this.raf = requestAnimationFrame(this.tick);
  };
  clear() {
    cancelAnimationFrame(this.raf); this.bursts = [];
    const ctx = this.canvas.getContext('2d');
    if (ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); }
    this.canvas.dataset.activeBursts = '0'; this.canvas.dataset.pieces = '0';
  }
  dispose() { this.clear(); this.shapes.clear(); }
}
