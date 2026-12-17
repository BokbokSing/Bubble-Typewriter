import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import { Icon } from '../Icon';
import { asset } from '../catalog';
import { clamp, uid } from './model';
import { backgroundPlacement, prepareBackground, type SceneBackground } from './background';

export function BackgroundPanel({ background, width, height, onCancel, onDone }: {
  background?: SceneBackground; width: number; height: number;
  onCancel: () => void; onDone: (background?: SceneBackground) => void;
}) {
  const [pending, setPending] = useState(background), [loading, setLoading] = useState(false), [error, setError] = useState('');
  const upload = useRef<HTMLInputElement>(null), request = useRef(0), current = useRef(pending); current.current = pending;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ background: SceneBackground; x: number; y: number; distance: number } | null>(null);
  useEffect(() => () => { request.current++; }, []);
  const previewWidth = Math.max(80, Math.min(260, width - 72, height * .38 * width / height));
  const previewHeight = previewWidth * height / width;
  const resetGesture = () => {
    const [a, b] = Array.from(pointers.current.values());
    gesture.current = a && current.current ? { background: current.current, x: b ? (a.x + b.x) / 2 : a.x,
      y: b ? (a.y + b.y) / 2 : a.y, distance: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0 } : null;
  };
  const down = (e: PE<HTMLDivElement>) => {
    if (!pending || loading || pointers.current.size >= 2) return;
    if (e.pointerType === 'mouse') e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); resetGesture();
  };
  const move = (e: PE<HTMLDivElement>) => {
    const g = gesture.current; if (!g || !pointers.current.has(e.pointerId)) return;
    if (e.pointerType === 'mouse') e.preventDefault();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = Array.from(pointers.current.values());
    const zoom = b && g.distance ? clamp(g.background.zoom * Math.hypot(b.x - a.x, b.y - a.y) / g.distance, 1, 3) : g.background.zoom;
    const box = backgroundPlacement({ ...g.background, zoom }, previewWidth, previewHeight);
    const dx = (b ? (a.x + b.x) / 2 : a.x) - g.x, dy = (b ? (a.y + b.y) / 2 : a.y) - g.y;
    const next = { ...g.background, zoom, x: box.width > previewWidth + .01 ? clamp(g.background.x - dx / (box.width - previewWidth), 0, 1) : .5,
      y: box.height > previewHeight + .01 ? clamp(g.background.y - dy / (box.height - previewHeight), 0, 1) : .5 };
    current.current = next; setPending(next);
  };
  const end = (e: PE<HTMLDivElement>) => { pointers.current.delete(e.pointerId); resetGesture(); };
  const load = async (file?: File) => {
    if (!file) return;
    const token = ++request.current; setLoading(true); setError(''); pointers.current.clear(); gesture.current = null;
    try {
      const next = await prepareBackground(file);
      if (token === request.current) setPending({ ...next, id: uid() });
    } catch (e) { if (token === request.current) setError(e instanceof Error ? e.message : '图片无法打开，请换一张。'); }
    finally { if (token === request.current) { setLoading(false); if (upload.current) upload.current.value = ''; } }
  };
  return <div className="tw-photo-overlay tw-background-overlay" onKeyDown={e => {
    if (e.key === 'Escape') { e.stopPropagation(); onCancel(); }
    if (e.key === 'Tab') {
      const nodes = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not([hidden]):not(:disabled),[tabindex="0"]'));
      if (e.shiftKey && document.activeElement === nodes[0]) { e.preventDefault(); nodes[nodes.length - 1]?.focus(); }
      else if (!e.shiftKey && document.activeElement === nodes[nodes.length - 1]) { e.preventDefault(); nodes[0]?.focus(); }
    }
  }}><div className="tw-photo-card tw-background-card tw-glass" role="dialog" aria-modal="true" aria-label="更换背景" aria-busy={loading}>
    <header><h2>换个背景</h2><button autoFocus aria-label="取消背景修改" onClick={onCancel}><Icon name="close" size={18} fit /></button></header>
    <div className="tw-background-preview" style={{ width: previewWidth, height: previewHeight }} tabIndex={0} role="img" aria-label={pending ? '拖动背景调整构图' : '原海面背景'}
      onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onKeyDown={e => {
        if (!pending || loading || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault(); setPending({ ...pending, x: clamp(pending.x + (e.key === 'ArrowLeft' ? .03 : e.key === 'ArrowRight' ? -.03 : 0), 0, 1),
          y: clamp(pending.y + (e.key === 'ArrowUp' ? .03 : e.key === 'ArrowDown' ? -.03 : 0), 0, 1) });
      }}>
      <img src={pending?.image || asset('sea.webp')} alt="" draggable="false" style={pending ? backgroundPlacement(pending, previewWidth, previewHeight) : undefined} />
    </div>
    {pending && <><p>拖动调整位置 · 双指放大</p><label className="tw-size-slider">缩放<input type="range" aria-label="背景缩放" min="1" max="3" step="0.01" value={pending.zoom} disabled={loading} onChange={e => setPending({ ...pending, zoom: Number(e.target.value) })} /></label></>}
    {error && <p role="alert">{error}</p>}
    <div className="tw-photo-actions"><button disabled={loading} onClick={() => { if (upload.current) { upload.current.value = ''; upload.current.click(); } }}><Icon name="camera" size={18} fit />{loading ? '正在打开…' : pending ? '更换图片' : '上传背景'}</button>
      <button disabled={loading || !pending} onClick={() => { setPending(undefined); setError(''); }}>恢复原海面</button></div>
    {pending && <button className="tw-background-center" disabled={loading} onClick={() => setPending({ ...pending, x: .5, y: .5, zoom: 1 })}>居中重置</button>}
    <button className="tw-photo-confirm" disabled={loading} onClick={() => onDone(pending)}>使用这个背景</button>
    <input ref={upload} type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="选择背景图片" onChange={e => void load(e.target.files?.[0])} />
  </div></div>;
}
