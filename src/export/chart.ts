import { type BeadPattern } from './pattern';

export const CHART_STYLE = {
  padding: 5,
  background: '#3677D2', // Background C7 cells are decoration; only source foreground pixels count as beads.
  watermark: '@像素纤维球PixelFiberBall',
  watermarkOpacity: .15,
  watermarkAngle: -Math.PI / 6,
  shadowOpacity: .25,
  shadowOffset: 1, // Output PNG pixels, not bead cells.
  signature: {
    asset: 'signature/pixel-fiber-ball.png',
    // Nontransparent bounds in the unchanged 4600 × 2588 author asset.
    x: 74, y: 288, width: 4476, height: 1891, widthInCells: 8,
  },
} as const;

/** Crop transparent outer rows/columns, preserving holes and all bead data. */
export function framePattern(source: BeadPattern): BeadPattern {
  let minX = source.width, minY = source.height, maxX = -1, maxY = -1;
  source.cells.forEach((color, index) => {
    if (color === null) return;
    const x = index % source.width, y = Math.floor(index / source.width);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  });
  if (maxX < 0) throw new Error('图案中没有可导出的拼豆。');
  const padding = CHART_STYLE.padding;
  const width = maxX - minX + 1 + padding * 2, height = maxY - minY + 1 + padding * 2;
  const cells: (number | null)[] = Array(width * height).fill(null);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      cells[(y - minY + padding) * width + x - minX + padding] = source.cells[y * source.width + x];
    }
  }
  return { ...source, width, height, cells, counts: [...source.counts] };
}

export function chartLayout(source: BeadPattern) {
  const pattern = framePattern(source);
  const cell = Math.max(16, Math.min(48, Math.floor(1800 / Math.max(pattern.width, pattern.height))));
  const gridW = pattern.width * cell, gridH = pattern.height * cell;
  const margin = Math.ceil(cell * .9), legendGap = Math.max(6, Math.round(cell * .18));
  const colors:{hex:string;code:string;count:number}[]=[];
  pattern.colors.forEach((color,index)=>{
    const count=pattern.counts[index];if(!count)return;
    const existing=colors.find(c=>c.code===color.code);
    if(existing)existing.count+=count;else colors.push({...color,count});
  });
  const legendColumns = Math.min(colors.length, Math.max(1, Math.floor((gridW + legendGap) / (112 + legendGap))));
  const legendRows = Math.ceil(colors.length / legendColumns), legendHeight = Math.max(32, Math.round(cell * 1.05));
  const legendTop = margin + gridH + margin + 8;
  return {
    pattern, cell, gridW, gridH, left: margin, top: margin,
    width: gridW + margin * 2,
    height: legendTop + legendRows * legendHeight + (legendRows - 1) * legendGap + 18,
    colors, legendColumns, legendGap, legendHeight, legendTop,
  };
}
type ChartLayout = ReturnType<typeof chartLayout>;

function label(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, maxWidth?: number) {
  ctx.font = `${size}px Pixel, monospace`;
  while (maxWidth && ctx.measureText(value).width > maxWidth && size > 6) ctx.font = `${--size}px Pixel, monospace`;
  ctx.fillText(value, x, y);
}

function grid(ctx: CanvasRenderingContext2D, layout: ChartLayout) {
  const { pattern, cell, left, top, gridW, gridH } = layout;
  ctx.save(); ctx.lineWidth = 1;
  for (const major of [false, true]) {
    ctx.strokeStyle = major ? 'rgba(16, 31, 48, .55)' : 'rgba(26, 41, 60, .22)';
    ctx.setLineDash(major ? [Math.max(3, Math.round(cell * .13)), Math.max(2, Math.round(cell * .08))] : []);
    ctx.beginPath();
    for (let x = 1; x < pattern.width; x++) {
      if ((x % 5 === 0) !== major) continue;
      ctx.moveTo(left + x * cell + .5, top); ctx.lineTo(left + x * cell + .5, top + gridH);
    }
    for (let y = 1; y < pattern.height; y++) {
      if ((y % 5 === 0) !== major) continue;
      ctx.moveTo(left, top + y * cell + .5); ctx.lineTo(left + gridW, top + y * cell + .5);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function backgroundWatermark(ctx: CanvasRenderingContext2D, layout: ChartLayout) {
  const { left, top, cell, gridW, gridH } = layout;
  ctx.save(); ctx.beginPath(); ctx.rect(left, top, gridW, gridH); ctx.clip();
  ctx.translate(left + gridW / 2, top + gridH / 2); ctx.rotate(CHART_STYLE.watermarkAngle);
  ctx.fillStyle = `rgba(0, 0, 0, ${CHART_STYLE.watermarkOpacity})`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(cell * .9)}px Pixel, monospace`;
  const stepX = ctx.measureText(CHART_STYLE.watermark).width + cell * 3, stepY = cell * 7;
  const radius = Math.hypot(gridW, gridH) / 2;
  for (let row = -Math.ceil(radius / stepY); row <= Math.ceil(radius / stepY); row++) {
    for (let column = -Math.ceil(radius / stepX) - 1; column <= Math.ceil(radius / stepX) + 1; column++) {
      ctx.fillText(CHART_STYLE.watermark, column * stepX + (row % 2 ? stepX / 2 : 0), row * stepY);
    }
  }
  ctx.restore();
}

/** Decoration is separate from bead data; legend counts are grouped by MARD code. */
export function drawChart(source: BeadPattern, signature: HTMLImageElement): HTMLCanvasElement {
  const layout = chartLayout(source);
  const { pattern, cell, left, top, width, height, gridW, gridH } = layout;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前设备暂时无法生成图片。');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = CHART_STYLE.background; ctx.fillRect(left, top, gridW, gridH);
  grid(ctx, layout);
  backgroundWatermark(ctx, layout);

  const occupied:{color:number;x:number;y:number}[]=[];
  pattern.cells.forEach((color,index)=>{if(color!==null)occupied.push({
    color,x:left+(index%pattern.width)*cell,y:top+Math.floor(index/pattern.width)*cell,
  });});
  // Offset the whole silhouette, once. Interior seams cannot accumulate shadow opacity.
  ctx.fillStyle = `rgba(0, 0, 0, ${CHART_STYLE.shadowOpacity})`;
  for (const { x, y } of occupied) ctx.fillRect(x + CHART_STYLE.shadowOffset, y + CHART_STYLE.shadowOffset, cell, cell);
  const silhouette = new Path2D();
  for (const { color, x, y } of occupied) {
    ctx.fillStyle = pattern.colors[color].hex; ctx.fillRect(x, y, cell, cell);
    silhouette.rect(x, y, cell, cell);
  }
  // Restore the counting lines on beads; background watermarks stay above their own grid.
  ctx.save(); ctx.clip(silhouette); grid(ctx, layout); ctx.restore();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#242424';
  for (const { color, x, y } of occupied) {
    label(ctx, pattern.colors[color].code, x + cell / 2, y + cell / 2, Math.floor(cell * .5), cell - 5);
  }

  const stamp = CHART_STYLE.signature, stampWidth = stamp.widthInCells * cell;
  ctx.drawImage(signature, stamp.x, stamp.y, stamp.width, stamp.height,
    Math.round(left + cell * .5), Math.round(top + cell * .75), stampWidth, Math.round(stampWidth * stamp.height / stamp.width));

  ctx.strokeStyle = '#687a90'; ctx.lineWidth = 1; ctx.strokeRect(left + .5, top + .5, gridW - 1, gridH - 1);
  ctx.fillStyle = '#53585e';
  const numberSize = Math.floor(cell * .54);
  for (let x = 0; x < pattern.width; x++) {
    const center = left + (x + .5) * cell;
    label(ctx, String(x + 1), center, top / 2, numberSize, cell - 3);
    label(ctx, String(x + 1), center, top + gridH + top / 2, numberSize, cell - 3);
  }
  for (let y = 0; y < pattern.height; y++) {
    const center = top + (y + .5) * cell;
    label(ctx, String(y + 1), left / 2, center, numberSize, left - 4);
    label(ctx, String(y + 1), left + gridW + left / 2, center, numberSize, left - 4);
  }

  const { colors, legendColumns, legendGap, legendHeight, legendTop } = layout;
  const legendWidth = (gridW - (legendColumns - 1) * legendGap) / legendColumns;
  colors.forEach((color, index) => {
    const x = left + (index % legendColumns) * (legendWidth + legendGap);
    const y = legendTop + Math.floor(index / legendColumns) * (legendHeight + legendGap);
    ctx.fillStyle = color.hex; ctx.fillRect(x, y, legendWidth, legendHeight);
    ctx.strokeStyle = '#c5cbd2'; ctx.strokeRect(x + .5, y + .5, legendWidth - 1, legendHeight - 1);
    ctx.fillStyle = '#242424';
    label(ctx, `${color.code} (${color.count})`, x + legendWidth / 2, y + legendHeight / 2,
      Math.min(22, Math.max(12, Math.floor(cell * .46))), legendWidth - 12);
  });
  return canvas;
}
