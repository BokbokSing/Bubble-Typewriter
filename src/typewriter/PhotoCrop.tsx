import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import { Icon } from '../Icon';
import { clamp } from './model';
import { clipBubble, drawBubbleFrame } from './bubbleFrame';

type Pose = { x: number; y: number; zoom: number };
const SIDE = 256;
export function PhotoCrop({ source, replacing, loading, onReplace, onCancel, onDone }: {
  source: string; replacing: boolean; loading: boolean; onReplace: () => void; onCancel: () => void; onDone: (photo: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null), image = useRef<HTMLImageElement | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ pose: Pose; x: number; y: number; distance: number } | null>(null);
  const [pose, setPose] = useState<Pose>({ x: 0, y: 0, zoom: 1 }), poseRef = useRef(pose); poseRef.current = pose;
  const [ready, setReady] = useState(false), [error, setError] = useState('');
  const constrain = (p: Pose): Pose => {
    const img = image.current; if (!img) return p;
    const zoom = clamp(p.zoom, 0.1, 4), scale = Math.max(SIDE / img.width, SIDE / img.height) * zoom;
    const dx = (SIDE + img.width * scale) / 2 - Math.min(24, img.width * scale / 2), dy = (SIDE + img.height * scale) / 2 - Math.min(24, img.height * scale / 2);
    return { zoom, x: clamp(p.x, -dx, dx), y: clamp(p.y, -dy, dy) };
  };
  useEffect(() => {
    let alive = true; const img = new Image();
    img.onload = () => { if (alive) { image.current = img; setReady(true); } };
    img.onerror = () => { if (alive) setError('图片无法打开，请换一张。'); }; img.src = source;
    return () => { alive = false; image.current = null; };
  }, [source]);
  useEffect(() => {
    const c = canvas.current, img = image.current; if (!c || !img || !ready) return;
    const ctx = c.getContext('2d')!; ctx.clearRect(0, 0, SIDE, SIDE);
    const scale = Math.max(SIDE / img.width, SIDE / img.height) * pose.zoom;
    ctx.save(); clipBubble(ctx, SIDE); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (SIDE - img.width * scale) / 2 + pose.x, (SIDE - img.height * scale) / 2 + pose.y, img.width * scale, img.height * scale);
    ctx.restore(); drawBubbleFrame(ctx, SIDE, true);
  }, [pose, ready]);
  const resetGesture = () => {
    const [a, b] = Array.from(pointers.current.values());
    gesture.current = a ? { pose: poseRef.current, x: a.x, y: a.y, distance: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0 } : null;
  };
  const down = (e: PE<HTMLCanvasElement>) => {
    if (!ready || loading || pointers.current.size >= 2) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); resetGesture();
  };
  const move = (e: PE<HTMLCanvasElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current!, [a, b] = Array.from(pointers.current.values());
    if (b && g.distance) setPose(constrain({ ...g.pose, zoom: g.pose.zoom * Math.hypot(b.x - a.x, b.y - a.y) / g.distance }));
    else { const scale = SIDE / e.currentTarget.getBoundingClientRect().width; setPose(constrain({ ...g.pose, x: g.pose.x + (a.x - g.x) * scale, y: g.pose.y + (a.y - g.y) * scale })); }
  };
  const end = (e: PE<HTMLCanvasElement>) => { pointers.current.delete(e.pointerId); resetGesture(); };
  const done = () => {
    if (!ready || loading || !canvas.current) return;
    const photo = canvas.current.toDataURL('image/png');
    if (photo.length > 400000) { setError('图片细节太多，请换一张小一点的图片。'); return; }
    onDone(photo);
  };
  return <div className="tw-photo-overlay" onKeyDown={e => {
    if (e.key === 'Escape') { e.stopPropagation(); onCancel(); }
    if (e.key === 'Tab') {
      const nodes = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input,canvas'));
      if (e.shiftKey && document.activeElement === nodes[0]) { e.preventDefault(); nodes[nodes.length - 1]?.focus(); }
      else if (!e.shiftKey && document.activeElement === nodes[nodes.length - 1]) { e.preventDefault(); nodes[0]?.focus(); }
    }
  }}><div className="tw-photo-card tw-glass" role="dialog" aria-modal="true" aria-label="照片构图">
    <header><h2>让照片住进泡泡</h2><button autoFocus aria-label="取消照片" onClick={onCancel}><Icon name="close" size={18} fit /></button></header>
    <div className="tw-photo-crop"><canvas ref={canvas} width={SIDE} height={SIDE} tabIndex={0} aria-label="拖动照片调整构图" onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onKeyDown={e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault(); setPose(constrain({ ...pose, x: pose.x + (e.key === 'ArrowLeft' ? -4 : e.key === 'ArrowRight' ? 4 : 0), y: pose.y + (e.key === 'ArrowUp' ? -4 : e.key === 'ArrowDown' ? 4 : 0) }));
    }} /></div>
    <p>拖动调整位置 · 双指放大</p>
    <label className="tw-size-slider">缩放<input type="range" aria-label="照片构图缩放" min="0.1" max="4" step="0.01" value={pose.zoom} disabled={!ready || loading} onChange={e => setPose(constrain({ ...pose, zoom: Number(e.target.value) }))} /></label>
    {error && <p role="alert">{error}</p>}
    <div className="tw-photo-actions"><button disabled={loading} onClick={onReplace}>{loading ? '正在打开…' : '更换图片'}</button><button disabled={!ready || loading} onClick={() => setPose({ x: 0, y: 0, zoom: 1 })}>居中重置</button></div>
    <button className="tw-photo-confirm" disabled={!ready || loading} onClick={done}>{replacing ? '确认替换' : '放进海里'}</button>
  </div></div>;
}
