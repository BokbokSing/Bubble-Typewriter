import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as PE, type KeyboardEvent as KE } from 'react';
import { flushSync } from 'react-dom';
import { Icon } from '../Icon';
import { ART } from '../art';
import { asset } from '../catalog';
import { WandFilm } from '../components/Props';
import { BubblePopSound } from '../game/sound';
import { BubbleBlowSound } from './blowSound';
import { isNativeCancel, savePhotoImage } from '../platform';
import { renderArtwork } from './export';
import { addDecoration, clamp, clampSticker, clone, countLetters, createBlock, DECORATIONS, editBlock, editorText, glyphFor, glyphUrl, initialDraft, layoutText, textCaret, caretAtPoint, MAX_BLOCKS, MAX_STICKERS, MAX_TEXT, MAX_TOTAL, moveBlock, PAPER, popLetter, stickerBox, unsupported, upper, type Draft, resizeText, resizeSticker, MAX_PHOTO_DATA, stickerExtent, rotateSticker, type CanvasBounds, type Sticker, type TextBlock, PROP_KINDS, PROP_ART, getProp, setProp, propBox, clampProp, resizeProp, propRotation, rotateProp, wandMouth, type PropKind, type PropTransform } from './model';
import { draftFlights, flightPose, performanceDuration } from './motion';
import { useDocument } from './useDocument';
import { nativeInsets } from './storage';
import { TypewriterBursts } from './bursts';
import { isHanziFile, prepareHanziFont } from './hanzi';
import { PhotoCrop } from './PhotoCrop';
import { BackgroundPanel } from './BackgroundPanel';
import { backgroundPlacement, type SceneBackground } from './background';
import { readUpload } from '../upload';
import { CreatorAvatar, CreatorCard } from './CreatorCard';
import { updateSceneViewport } from './viewport';
import { nearestCaretAtPoint } from './model';
import { uid } from './model';

type Drag = { mode: 'move' | 'scale' | 'left' | 'right' | 'rotate'; center?: { x: number; y: number }; textGrab?: { x: number; y: number }; bounds: CanvasBounds; pinch?: { distance: number; sticker: Sticker } | { distance: number; prop: PropTransform }; id: string; kind: 'text' | 'sticker' | 'prop'; pointer: number; x: number; y: number; scale: number; before: Draft; moved: boolean };
type ControlMode = Exclude<Drag['mode'], 'move'>;
type ControlPositions = Partial<Record<ControlMode, { left: number; top: number }>>;
type Panel = 'gallery' | 'save' | 'background' | null;
const viewportSize = () => ({ height: window.visualViewport?.height || window.innerHeight, top: window.visualViewport?.offsetTop || 0 });

function TransformIcon({ mode }: { mode: ControlMode }) {
  const path = mode === 'scale' ? 'M14 3h7v7h-3V8l-4 4-2-2 4-4h-2V3zM3 14h3v2l4-4 2 2-4 4h2v3H3v-7z'
    : mode === 'rotate' ? 'M6 3h10v3h3V3h3v9h-9V9h3V6H8v3H5v8h3v3h8v-3h3v3h-3v3H7v-3H3v-4H1V9h2V6h3V3z'
    : 'M6 5h3v3H6v3h12V8h-3V5h3v3h3v3h3v3h-3v3h-3v3h-3v-3h3v-3H6v3h3v3H6v-3H3v-3H0v-3h3V8h3V5z';
  return <span className="tw-glass"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true"><path d={path} /></svg></span>;
}

export function Typewriter() {
  const doc = useDocument(), { draft } = doc;
  const [selected, setSelected] = useState<string | null>(null), [editing, setEditing] = useState<string | null>(null);
  const [input, setInput] = useState(''), [caret, setCaret] = useState(0), [panel, setPanel] = useState<Panel>(null);
  const [popMode, setPopMode] = useState(false), [playing, setPlaying] = useState(false), [saving, setSaving] = useState(false);
  const [sound, setSound] = useState(true), [message, setMessage] = useState(''), [assetError, setAssetError] = useState(false);
  const [hanziReady, setHanziReady] = useState(false), [hanziError, setHanziError] = useState(false);
  const [viewport, setViewport] = useState(viewportSize);
  const [photoSource, setPhotoSource] = useState<string | null>(null), [photoLoading, setPhotoLoading] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const photoTarget = useRef<string | null>(null), photoRequest = useRef(0);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const creatorReturn = useRef<HTMLButtonElement | null>(null);
  const upload = useRef<HTMLInputElement>(null), pointers = useRef(new Map<number, { x: number; y: number }>());
  const [safe, setSafe] = useState({ top: 0, bottom: 0 });
  const [size, setSize] = useState({ width: 360, height: 800, top: 70, bottom: 700 });
  const [sceneSize, setSceneSize] = useState({ ...size, keyboardSession: false });
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const frame = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<Drag | null>(null), composing = useRef(false);
  const pendingCursor = useRef<number | null>(null), editingId = useRef<string | null>(null);
  const closingComposition = useRef<{ id: string; bounds: CanvasBounds; cancelled?: boolean } | null>(null);
  const keyboard = useRef({ height: viewport.height, width: window.innerWidth, opened: false });
  const [storageIssue, setStorageIssue] = useState('');
  const soundEffect = useRef<BubblePopSound | null>(null), blowSound = useRef<BubbleBlowSound | null>(null), animation = useRef(0);
  const flightNodes = useRef<HTMLElement[]>([]), toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const header = useRef<HTMLElement>(null), footer = useRef<HTMLElement>(null), effects = useRef<HTMLCanvasElement>(null);
  const bursts = useRef<TypewriterBursts | null>(null);
  const blankDown = useRef({ x: 0, y: 0 });
  const suppressTextClick = useRef<string | null>(null);
  const textControlPassthrough = useRef<string | null>(null);
  const caretDrag = useRef<{ pointer: number; id: string; index: number; dx: number; dy: number } | null>(null);
  const popTouch = useRef<{ id: string; pointer: number; x: number; y: number } | null>(null);
  const block = draft.blocks.find(b => b.id === selected), editingBlock = draft.blocks.find(b => b.id === editing);
  const sticker = draft.stickers.find(s => s.id === selected);
  const selectedProp: PropKind | null = selected === 'prop:bottle' ? 'bottle' : selected === 'prop:wand' ? 'wand' : null;
  const origin = wandMouth(getProp(draft, 'wand'));
  const layouts = useMemo(() => new Map(draft.blocks.map(b => [b.id, layoutText(b, draft.bounds)])), [draft]);
  const visible = draft.blocks.reduce((n, b) => n + layouts.get(b.id)!.glyphs.filter(g => !g.popped).length, 0) + draft.stickers.length;
  const invalid = draft.blocks.reduce<string[]>((all, b) => all.concat(unsupported(editorText(b))), []);
  const overflow = draft.blocks.some(b => layouts.get(b.id)!.overflow);
  const hasHanzi = draft.blocks.some(b => layouts.get(b.id)!.glyphs.some(g => !g.popped && g.file && isHanziFile(g.file)));
  const blocked = !!invalid.length || overflow || assetError || (hasHanzi && !hanziReady);
  useEffect(() => {
    if (doc.saveState === 'read-failed') setStorageIssue('草稿暂时无法读取，原记录已保留。当前作品可保存为图片。');
    else if (doc.saveState === 'failed') setStorageIssue('草稿没有存好，可重试或先保存图片。');
    else if (doc.saveState === 'saved') setStorageIssue('');
  }, [doc.saveState]);
  const warning = assetError ? '部分素材未加载，请重新打开工具。' : hasHanzi && hanziError ? '汉字字体没有加载好，请重新打开工具。' : invalid.length ? `还没有这些字形：${Array.from(new Set(invalid)).join(' ')}。` : overflow ? '文字超出海面可用区域了，请缩小字号或移动这一段。' : storageIssue;
  const view = (() => {
    const available = Math.max(1, sceneSize.bottom - sceneSize.top);
    if (draft.bounds) {
      const area = draft.bounds, scale = Math.min(sceneSize.width / area.width, sceneSize.height / area.height);
      let top = (sceneSize.height - area.height * scale) / 2 - area.y * scale;
      if (editingBlock) {
        const cursor = textCaret(layouts.get(editingBlock.id)!, caret);
        const start = top + (editingBlock.y + cursor.y) * scale, end = start + cursor.height * scale;
        if (start < size.top + 12) top += size.top + 12 - start;
        else if (end > size.bottom - 44) top -= end - size.bottom + 44;
      }
      return { scale, left: (sceneSize.width - area.width * scale) / 2 - area.x * scale, top };
    }
    const scale = Math.min(sceneSize.width / PAPER.width, available / PAPER.height);
    let top = sceneSize.bottom - PAPER.height * scale;
    if (editingBlock) {
      const cursor = textCaret(layouts.get(editingBlock.id)!, caret);
      const start = top + (editingBlock.y + cursor.y) * scale, end = start + cursor.height * scale;
      if (start < size.top + 12) top += size.top + 12 - start;
      else if (end > size.bottom - 44) top -= end - size.bottom + 44;
    }
    return { scale, left: (sceneSize.width - PAPER.width * scale) / 2, top };
  })();
  const viewRef = useRef(view); viewRef.current = view;
  const seaBounds = useRef<CanvasBounds>({ x: 0, y: 0, width: PAPER.width, height: PAPER.height });
  if (!editing) seaBounds.current = { x: -view.left / view.scale, y: -view.top / view.scale, width: sceneSize.width / view.scale, height: sceneSize.height / view.scale };
  // Center on the corner; only the physical screen edge can push a control
  // inward. Never jump to a different edge to avoid text or the toolbars.
  const cornerControl = (x: number, y: number) => ({ left: clamp(x - 22, 0, Math.max(0, size.width - 44)), top: clamp(y - 22, 0, Math.max(0, size.height - 44)) });
  const stickerTools = sticker ? (() => {
    const box = stickerExtent(sticker);
    return {
      scale: { left: view.left + (sticker.x + box.width / 2) * view.scale - 22, top: view.top + (sticker.y - box.height / 2) * view.scale - 22 },
      rotate: { left: view.left + (sticker.x - box.width / 2) * view.scale - 22, top: view.top + (sticker.y + box.height / 2) * view.scale - 22 },
      compact: Math.min(box.width, box.height) * view.scale < 44,
    };
  })() : null;

  const propTools = selectedProp ? (() => {
    const prop = getProp(draft, selectedProp), box = propBox(selectedProp, prop);
    return { scale: { left: view.left + (prop.x + box.extentWidth / 2) * view.scale - 22, top: view.top + (prop.y - box.extentHeight / 2) * view.scale - 22 },
      rotate: { left: view.left + (prop.x - box.extentWidth / 2) * view.scale - 22, top: view.top + (prop.y + box.extentHeight / 2) * view.scale - 22 },
      compact: Math.min(box.extentWidth, box.extentHeight) * view.scale < 44 };
  })() : null;

  const textTools = block ? (() => {
    const box = layouts.get(block.id)!, left = view.left + block.x * view.scale, top = view.top + block.y * view.scale;
    const right = left + block.width * view.scale, bottom = top + box.height * view.scale;
    // Width controls occupy the top corners; the scale handle stays at
    // bottom-right to follow the existing down/right resize gesture.
    return { left: cornerControl(left, top), right: cornerControl(right, top),
      scale: cornerControl(right, bottom), compact: Math.min(right - left, bottom - top) < 44 };
  })() : null;

  const tell = (text: string) => { clearTimeout(toastTimer.current); setMessage(text); toastTimer.current = setTimeout(() => setMessage(''), 3000); };
  const previousWarning = useRef('');
  useEffect(() => {
    const previous = previousWarning.current; previousWarning.current = warning;
    if (warning) tell(warning); else setMessage(message => message === previous ? '' : message);
  }, [warning]);
  const stop = () => {
    cancelAnimationFrame(animation.current); blowSound.current?.stop();
    flightNodes.current.forEach(node => { node.style.removeProperty('transform'); node.style.removeProperty('opacity'); });
    flightNodes.current = []; setPlaying(false);
  };
  const toggleSound = () => {
    const enabled = !sound; setSound(enabled); blowSound.current?.setEnabled(enabled);
    if (!enabled) soundEffect.current?.stop();
  };
  const commit = (next: Draft, group = '') => { stop(); doc.commit(next, group); };
  const closeEditor = () => {
    if (!editingId.current) return;
    // Capture a fallback before blur. Some phone IMEs supply their final
    // candidate afterwards; apply it to this paragraph without reopening it.
    if (composing.current && field.current) {
      closingComposition.current = { id: editingId.current, bounds: seaBounds.current };
      composing.current = false;
      updateText(field.current.value, field.current.selectionStart);
    }
    const current = doc.current.current.present;
    const empty = current.blocks.filter(b => !b.letters.length).map(b => b.id);
    if (empty.length) doc.commit({ ...current, blocks: current.blocks.filter(b => b.letters.length) }, editing ? `typing:${editing}` : '');
    if (selected && empty.includes(selected)) setSelected(null);
    editingId.current = null; pendingCursor.current = null; caretDrag.current = null;
    setEditing(null); field.current?.blur();
    if (!closingComposition.current || closingComposition.current.cancelled) doc.endGroup();
  };
  const openEditor = (id: string, position?: number) => {
    // Do not interrupt candidate selection when tapping the paragraph in progress.
    if (editingId.current === id && composing.current) { field.current?.focus({ preventScroll: true }); return; }
    if (editingId.current && editingId.current !== id) closeEditor();
    // A delayed candidate belongs to the just-closed session. Once the user
    // starts another edit, it must never overwrite that session's input.
    if (closingComposition.current) { closingComposition.current.cancelled = true; doc.endGroup(); }
    const found = doc.current.current.present.blocks.find(b => b.id === id); if (!found) return;
    const value = editorText(found), cursor = Math.min(position ?? value.length, value.length);
    if (!editingId.current) keyboard.current = { height: sceneSize.height, width: window.innerWidth, opened: sceneSize.height - viewport.height > 100 };
    editingId.current = id; pendingCursor.current = cursor;
    stop();
    flushSync(() => { setSelected(id); setEditing(id); setPopMode(false); setPanel(null); setInput(value); setCaret(cursor); });
    field.current?.focus({ preventScroll: true });
    field.current?.setSelectionRange(cursor, cursor);
  };
  const setCursor = (index: number) => {
    pendingCursor.current = index;
    field.current?.setSelectionRange(index, index);
    setCaret(index);
  };
  const beginCaretDrag = (e: PE<HTMLElement>) => {
    e.preventDefault(); e.stopPropagation();
    if (!editingBlock || composing.current || drag.current) return;
    const cursor = textCaret(layouts.get(editingBlock.id)!, caret), rect = frame.current!.getBoundingClientRect(), v = viewRef.current;
    caretDrag.current = { pointer: e.pointerId, id: editingBlock.id, index: caret,
      dx: e.clientX - (rect.left + v.left + (editingBlock.x + cursor.x) * v.scale),
      dy: e.clientY - (rect.top + v.top + (editingBlock.y + cursor.y + cursor.height / 2) * v.scale) };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const moveCaret = (e: PE<HTMLElement>) => {
    const d = caretDrag.current;
    if (!d || d.pointer !== e.pointerId || composing.current || editingId.current !== d.id) return;
    e.preventDefault(); e.stopPropagation();
    const b = doc.current.current.present.blocks.find(b => b.id === d.id); if (!b) return;
    const rect = frame.current!.getBoundingClientRect(), v = viewRef.current;
    setCursor(nearestCaretAtPoint(layouts.get(d.id)!, (e.clientX - d.dx - rect.left - v.left) / v.scale - b.x,
      (e.clientY - d.dy - rect.top - v.top) / v.scale - b.y));
  };
  const endCaretDrag = (e: PE<HTMLElement>, cancelled = false) => {
    const d = caretDrag.current; if (!d || d.pointer !== e.pointerId) return;
    e.stopPropagation();
    if (cancelled) setCursor(d.index); else moveCaret(e);
    caretDrag.current = null;
  };
  const createTextAt = (x: number, y: number) => {
    const current = doc.current.current.present;
    if (current.blocks.length >= MAX_BLOCKS) { tell('最多放 8 段文字，先编辑已有的一段吧。'); return; }
    if (countLetters(current) >= MAX_TOTAL) { tell('这片海已经有很多文字了，先精简一些吧。'); return; }
    const bounds = seaBounds.current, next = createBlock(x, y, '', 3, 'airy', bounds);
    commit({ ...current, bounds, blocks: [...current.blocks, next] }, `typing:${next.id}`);
    openEditor(next.id);
  };
  const addText = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!doc.ready || popMode || saving || panel || creatorOpen) return;
    if (event.detail && Math.hypot(event.clientX - blankDown.current.x, event.clientY - blankDown.current.y) > 10) return;
    if (editingId.current) { closeEditor(); return; }
    const rect = frame.current!.getBoundingClientRect(), v = viewRef.current;
    createTextAt(event.detail ? (event.clientX - rect.left - v.left) / v.scale : 80,
      event.detail ? (event.clientY - rect.top - v.top) / v.scale : 250);
  };
  const startText = () => {
    if (!doc.ready || saving || panel || creatorOpen || photoSource) return;
    if (block && !popMode) { openEditor(block.id); return; }
    // Prefer an empty row below the header. Keep creation and focus in this
    // same tap so mobile browsers can open their keyboard immediately.
    const current = doc.current.current.present, bounds = seaBounds.current, v = viewRef.current;
    const width = Math.min(480, bounds.width - 48), height = 96;
    const x = bounds.x + (bounds.width - width) / 2;
    const top = Math.max(bounds.y + 24, (size.top + 32 - v.top) / v.scale);
    const bottom = Math.min(bounds.y + bounds.height - height, (size.bottom - 32 - v.top) / v.scale - height);
    const occupied = current.blocks.map(b => ({ x: b.x, y: b.y, width: b.width, height: layoutText(b, current.bounds).height }))
      .concat(current.stickers.map(s => { const box = stickerExtent(s); return { x: s.x - box.width / 2, y: s.y - box.height / 2, ...box }; }))
      .concat(PROP_KINDS.map(kind => { const p = getProp(current, kind), b = propBox(kind, p); return { x: p.x - b.extentWidth / 2, y: p.y - b.extentHeight / 2, width: b.extentWidth, height: b.extentHeight }; }));
    let y = top, overlap = Infinity;
    for (let candidate = top; candidate <= Math.max(top, bottom); candidate += 48) {
      const score = occupied.reduce((total, box) => total + Math.max(0, Math.min(x + width, box.x + box.width + 16) - Math.max(x, box.x - 16)) *
        Math.max(0, Math.min(candidate + height, box.y + box.height + 16) - Math.max(candidate, box.y - 16)), 0);
      if (score < overlap) { y = candidate; overlap = score; }
      if (!score) break;
    }
    createTextAt(x, y);
  };
  const updateText = (value: string, cursor: number | null, id = editingId.current, bounds = seaBounds.current) => {
    if (!id) return;
    const current = doc.current.current.present, found = current.blocks.find(b => b.id === id); if (!found) return;
    const room = Math.min(MAX_TEXT, MAX_TOTAL - countLetters(current) + found.letters.length);
    const normalized = Array.from(upper(value)).slice(0, room).join('');
    const nextCursor = cursor === null ? normalized.length : Math.min(upper(value.slice(0, cursor)).length, normalized.length);
    if (editingId.current === id) {
      pendingCursor.current = nextCursor;
      setInput(normalized); setCaret(nextCursor);
    }
    commit({ ...current, bounds, blocks: current.blocks.map(b => b.id === id ? moveBlock(editBlock(b, normalized), b.x, b.y, bounds) : b) }, `typing:${id}`);
  };
  const history = (forward = false) => { stop(); closeEditor(); setSelected(null); bursts.current?.clear(); if (forward) doc.redo(); else doc.undo(); };
  const addSticker = (kind: string, photo?: string) => {
    closeEditor(); const current = doc.current.current.present;
    if (current.stickers.length >= MAX_STICKERS) { tell('最多放 12 个图案，先戳掉一个吧。'); return; }
    if (photo && current.stickers.reduce((n, s) => n + (s.photo?.length || 0), photo.length) > MAX_PHOTO_DATA) { tell('照片有些多了，先移除一张再添加吧。'); return; }
    const expanded = { ...current, bounds: seaBounds.current };
    const item = addDecoration(expanded, kind, photo);
    commit({ ...expanded, stickers: [...current.stickers, item] }); setPhotoSource(null); setSelected(item.id); setPanel(null); setPopMode(false);
  };
  const burst = (element: HTMLElement, width: number, height: number, size: number, rotation = 0) => {
    const image = element.querySelector('img');
    if (image) bursts.current?.pop(image, width, height, size <= 2 ? 'S' : size >= 4 ? 'L' : 'M', reduced, rotation);
    if (sound) soundEffect.current?.play();
  };
  const popGlyph = (b: TextBlock, id: string, element: HTMLElement) => {
    if (!popMode || playing) return;
    const glyph = layouts.get(b.id)!.glyphs.find(g => g.id === id); if (!glyph || glyph.popped) return;
    const art = glyphFor(glyph.char);
    if (art) burst(element, art.width, art.height, b.size);
    commit(popLetter(doc.current.current.present, b.id, id));
  };
  const popSticker = (id: string, element: HTMLElement) => {
    const s = draft.stickers.find(item => item.id === id); if (!s || !popMode || playing) return;
    const { art } = stickerBox(s); burst(element, art.width, art.height, s.size, s.rotation || 0);
    commit({ ...draft, stickers: draft.stickers.filter(item => item.id !== id) }); setSelected(null);
  };
  const beginDrag = (e: PE<HTMLElement>, id: string, kind: Drag['kind'], mode: Drag['mode'] = 'move', captureTarget = e.currentTarget) => {
    if (popMode) {
      if (kind === 'sticker' && !playing && !saving && e.button === 0) {
        popTouch.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
      return;
    }
    if (e.button !== 0 || playing || saving || creatorOpen || !doc.ready || caretDrag.current) return;
    e.stopPropagation();
    e.preventDefault();
    if (drag.current) {
      if ((kind !== 'sticker' && kind !== 'prop') || drag.current.kind !== kind || drag.current.id !== id || pointers.current.size >= 2) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = Array.from(pointers.current.values()), distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      drag.current.pinch = kind === 'prop' ? { distance, prop: getProp(doc.current.current.present, id as PropKind) } : { distance, sticker: doc.current.current.present.stickers.find(s => s.id === id)! };
      drag.current.moved = true; return;
    }
    suppressTextClick.current = null;
    textControlPassthrough.current = null;
    if (kind !== 'text' || mode !== 'move') closeEditor();
    setSelected(kind === 'prop' ? `prop:${id}` : id); doc.endGroup();
    captureTarget.setPointerCapture?.(e.pointerId);
    pointers.current.clear(); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const current = doc.current.current.present, item = kind === 'prop' ? getProp(current, id as PropKind) : current.stickers.find(s => s.id === id), rect = frame.current!.getBoundingClientRect();
    const center = item ? { x: rect.left + viewRef.current.left + item.x * viewRef.current.scale, y: rect.top + viewRef.current.top + item.y * viewRef.current.scale } : undefined;
    const text = kind === 'text' ? current.blocks.find(b => b.id === id) : undefined, v = viewRef.current;
    const textGrab = text && mode === 'move' ? { x: (e.clientX - rect.left - v.left) / v.scale - text.x, y: (e.clientY - rect.top - v.top) / v.scale - text.y } : undefined;
    drag.current = { id, kind, mode, center, textGrab, bounds: seaBounds.current, pointer: e.pointerId, x: e.clientX, y: e.clientY, scale: viewRef.current.scale, before: doc.current.current.present, moved: false };
  };
  const beginCornerControl = (e: PE<HTMLElement>, id: string, kind: Drag['kind'], controls: ControlPositions, mode: ControlMode) => {
    const rect = frame.current!.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
    if (kind === 'text') {
      const node = Array.from(stage.current!.querySelectorAll<HTMLElement>('[data-block]')).find(n => n.dataset.block === id);
      const box = node?.getBoundingClientRect();
      const atIconCenter = Object.values(controls).some(p => p && Math.hypot(x - p.left - 22, y - p.top - 22) <= 10);
      // Corner hit targets extend into the first/last glyph. Reserve their
      // centers for resizing, but allow the paragraph interior to be edited
      // or dragged instead of swallowing it under the overlapping controls.
      if (node && box && !atIconCenter && e.clientX > box.left && e.clientX < box.right && e.clientY > box.top && e.clientY < box.bottom) {
        beginDrag(e, id, 'text', 'move', node); textControlPassthrough.current = id; return;
      }
    }
    // Short text and tiny artwork can overlap 44px hit areas. Choose the
    // nearest icon, so paint order never steals another control's center.
    let nearest = Infinity;
    for (const candidate of ['left', 'right', 'scale', 'rotate'] as const) {
      const p = controls[candidate]; if (!p) continue;
      const dx = x - p.left - 22, dy = y - p.top - 22, distance = Math.hypot(dx, dy);
      if (Math.abs(dx) <= 22 && Math.abs(dy) <= 22 && distance < nearest) { mode = candidate; nearest = distance; }
    }
    beginDrag(e, id, kind, mode);
  };
  const moveDrag = (e: PE<HTMLElement>) => {
    const d = drag.current; if (!d || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (d.pinch) {
      const [a, b] = Array.from(pointers.current.values()); if (!b) return;
      const ratio = Math.hypot(b.x - a.x, b.y - a.y) / d.pinch.distance, current = doc.current.current.present;
      if ('prop' in d.pinch) {
        const kind = d.id as PropKind, item = resizeProp(kind, d.pinch.prop, d.pinch.prop.size * ratio, d.bounds);
        commit(setProp({ ...current, bounds: d.bounds }, kind, item), `drag:${d.id}`);
      } else {
        const item = resizeSticker(d.pinch.sticker, d.pinch.sticker.size * ratio, d.bounds);
        commit({ ...current, bounds: d.bounds, stickers: current.stickers.map(s => s.id === d.id ? item : s) }, `drag:${d.id}`);
      }
      return;
    }
    if (d.pointer !== e.pointerId) return;
    const dx = (e.clientX - d.x) / d.scale, dy = (e.clientY - d.y) / d.scale;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    if (!d.moved && editingId.current) {
      // Commit the IME and restore the non-editing camera before positioning
      // the block under the finger. Keep any just-confirmed characters.
      flushSync(closeEditor);
      d.before = doc.current.current.present;
    }
    d.moved = true;
    if (d.kind === 'prop') {
      const kind = d.id as PropKind, prop = getProp(d.before, kind);
      const ratio = d.center ? Math.hypot(e.clientX - d.center.x, e.clientY - d.center.y) / Math.max(1, Math.hypot(d.x - d.center.x, d.y - d.center.y)) : 1;
      const turn = d.center ? (Math.atan2(e.clientY - d.center.y, e.clientX - d.center.x) - Math.atan2(d.y - d.center.y, d.x - d.center.x)) * 180 / Math.PI : 0;
      const item = d.mode === 'scale' ? resizeProp(kind, prop, prop.size * ratio, d.bounds)
        : d.mode === 'rotate' ? rotateProp(kind, prop, propRotation(kind, prop) + turn, d.bounds)
        : clampProp(kind, { ...prop, x: prop.x + dx, y: prop.y + dy }, d.bounds);
      commit(setProp({ ...d.before, bounds: d.bounds }, kind, item), `drag:${d.id}`); return;
    }
    const rect = frame.current!.getBoundingClientRect(), v = viewRef.current;
    const textPosition = d.textGrab ? { x: (e.clientX - rect.left - v.left) / v.scale - d.textGrab.x, y: (e.clientY - rect.top - v.top) / v.scale - d.textGrab.y } : null;
    const next = d.kind === 'text' ? { ...d.before, bounds: d.bounds, blocks: d.before.blocks.map(b => b.id === d.id ? d.mode === 'move' ? moveBlock(b, textPosition?.x ?? b.x + dx, textPosition?.y ?? b.y + dy, d.bounds) : d.mode === 'rotate' ? b : resizeText(b, d.mode, dx, dy, d.bounds) : b) }
      : { ...d.before, bounds: d.bounds, stickers: d.before.stickers.map(s => {
        if (s.id !== d.id) return s;
        if (d.mode === 'scale' && d.center) {
          const initial = Math.max(1, Math.hypot(d.x - d.center.x, d.y - d.center.y));
          return resizeSticker(s, s.size * Math.hypot(e.clientX - d.center.x, e.clientY - d.center.y) / initial, d.bounds);
        }
        if (d.mode === 'rotate' && d.center) {
          const initial = Math.atan2(d.y - d.center.y, d.x - d.center.x), current = Math.atan2(e.clientY - d.center.y, e.clientX - d.center.x);
          return rotateSticker(s, (s.rotation || 0) + (current - initial) * 180 / Math.PI, d.bounds);
        }
        return clampSticker({ ...s, x: s.x + dx, y: s.y + dy }, d.bounds);
      }) };
    commit(next, `drag:${d.id}`);
  };
  const endDrag = (e: PE<HTMLElement>, cancelled = false) => {
    e.stopPropagation();
    if (popMode && popTouch.current?.pointer === e.pointerId) {
      const touch = popTouch.current; popTouch.current = null;
      if (!cancelled && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 8) popSticker(touch.id, e.currentTarget);
      return;
    }
    const d = drag.current; if (!d || !pointers.current.has(e.pointerId)) return;
    drag.current = null; pointers.current.clear();
    if (cancelled && d.moved) commit(d.before, `drag:${d.id}`);
    doc.endGroup();
    if (d.kind === 'text' && (d.moved || cancelled || d.mode !== 'move')) suppressTextClick.current = d.id;
    // Touch compatibility clicks are hit-tested again after selection reveals
    // the corner controls. Preserve an unmoved paragraph tap if one now
    // overlays the original glyph under the finger.
    if (d.kind === 'text' && d.mode === 'move' && !d.moved && !cancelled) textControlPassthrough.current = d.id;
  };
  const tapText = (id: string, event: React.MouseEvent<HTMLElement>) => {
    if (popMode || playing || saving || suppressTextClick.current === id) return;
    const rect = frame.current!.getBoundingClientRect(), b = doc.current.current.present.blocks.find(b => b.id === id); if (!b) return;
    const v = viewRef.current;
    const position = event.detail ? caretAtPoint(layouts.get(id)!, (event.clientX - rect.left - v.left) / v.scale - b.x, (event.clientY - rect.top - v.top) / v.scale - b.y) : undefined;
    openEditor(id, position);
  };
  const choosePhoto = (target: string | null) => {
    if (photoLoading || saving) return;
    photoTarget.current = target;
    // Keep the input mounted and invoke it synchronously from the user's tap.
    // Clear before picking so the same file can also start a fresh crop.
    if (upload.current) { upload.current.value = ''; upload.current.click(); }
  };
  const cancelPhoto = () => {
    photoRequest.current++;
    const replacing = photoTarget.current !== null; photoTarget.current = null;
    setPhotoSource(null); setPhotoLoading(false); setPanel(replacing ? null : 'gallery');
  };
  const loadPhoto = async (file?: File) => {
    if (!file) return;
    const request = ++photoRequest.current; setPhotoLoading(true);
    try {
      const source = await readUpload(file);
      if (request !== photoRequest.current) return;
      setPhotoSource(source); setPhotoVersion(n => n + 1); setPanel(null);
    }
    catch (error) { if (request === photoRequest.current) tell(error instanceof Error ? error.message : '图片读取失败，请重试。'); }
    finally { if (request === photoRequest.current) { setPhotoLoading(false); if (upload.current) upload.current.value = ''; } }
  };
  const finishPhoto = (photo: string) => {
    const target = photoTarget.current;
    if (target === null) { addSticker('photo', photo); return; }
    const current = doc.current.current.present, previous = current.stickers.find(s => s.id === target && s.kind === 'photo');
    if (!previous) { cancelPhoto(); tell('这张照片已移除，请重新添加。'); return; }
    if (current.stickers.reduce((n, s) => n + (s.id === target ? 0 : s.photo?.length || 0), photo.length) > MAX_PHOTO_DATA) {
      tell('照片有些多了，先移除一张再更换吧。'); return;
    }
    // Photos are immutable by ID in storage. A new ID saves the new PNG first
    // and leaves the previous object available for Undo.
    const replacement = { ...previous, id: uid(), photo };
    commit({ ...current, stickers: current.stickers.map(s => s.id === target ? replacement : s) });
    photoTarget.current = null; setPhotoSource(null); setSelected(replacement.id); setPanel(null);
  };
  const stickerKey = (e: KE<HTMLElement>, mode: 'scale' | 'rotate') => {
    if (!sticker || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); const direction = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1;
    const current = doc.current.current.present, bounds = seaBounds.current;
    const changed = mode === 'scale' ? resizeSticker(sticker, sticker.size + direction * .1, bounds) : rotateSticker(sticker, (sticker.rotation || 0) + direction * (e.shiftKey ? 15 : 5), bounds);
    commit({ ...current, bounds, stickers: current.stickers.map(s => s.id === sticker.id ? changed : s) }, 'nudge');
  };
  const propKey = (e: KE<HTMLElement>, kind: PropKind, mode: 'scale' | 'rotate') => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation(); const direction = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1;
    const current = doc.current.current.present, prop = getProp(current, kind), bounds = seaBounds.current;
    const changed = mode === 'scale' ? resizeProp(kind, prop, prop.size + direction * .05, bounds)
      : rotateProp(kind, prop, propRotation(kind, prop) + direction * (e.shiftKey ? 15 : 5), bounds);
    commit(setProp({ ...current, bounds }, kind, changed), 'nudge');
  };
  const nudge = (e: KE<HTMLElement>, id: string, kind: Drag['kind']) => {
    if (popMode) return;
    if (kind === 'text' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openEditor(id); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); setSelected(kind === 'prop' ? `prop:${id}` : id);
    const step = e.shiftKey ? 20 : 4, dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    if (kind === 'prop') {
      const propKind = id as PropKind, prop = getProp(draft, propKind), bounds = seaBounds.current;
      commit(setProp({ ...draft, bounds }, propKind, clampProp(propKind, { ...prop, x: prop.x + dx, y: prop.y + dy }, bounds)), 'nudge'); return;
    }
    commit(kind === 'text' ? { ...draft, bounds: seaBounds.current, blocks: draft.blocks.map(b => b.id === id ? moveBlock(b, b.x + dx, b.y + dy, seaBounds.current) : b) }
      : { ...draft, bounds: seaBounds.current, stickers: draft.stickers.map(s => s.id === id ? clampSticker({ ...s, x: s.x + dx, y: s.y + dy }, seaBounds.current) : s) }, 'nudge');
  };
  const changeBlock = (change: Partial<TextBlock>) => {
    if (!block) return;
    commit({ ...draft, bounds: seaBounds.current, blocks: draft.blocks.map(b => b.id === block.id ? moveBlock({ ...b, ...change }, change.x ?? b.x, change.y ?? b.y, seaBounds.current) : b) });
  };
  const clear = () => { stop(); closeEditor(); setSelected(null); bursts.current?.clear(); commit({ ...initialDraft(), props: draft.props, bounds: draft.bounds, background: draft.background }); tell('已清空'); };
  const openPanel = (next: Panel) => { closeEditor(); stop(); setPopMode(false); setSelected(null); setPanel(next); };
  const closeBackground = () => { setPanel(null); requestAnimationFrame(() => footer.current?.querySelector<HTMLButtonElement>('[aria-label="更换背景"]')?.focus({ preventScroll: true })); };
  const applyBackground = (background?: SceneBackground) => {
    const current = doc.current.current.present;
    if (background !== current.background) commit({ ...current, bounds: seaBounds.current, background });
    closeBackground();
  };
  const openCreator = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (saving || !doc.ready) return;
    creatorReturn.current = event.currentTarget;
    closeEditor(); stop(); setSelected(null); setPopMode(false); setPanel(null);
    if (drag.current) { drag.current = null; pointers.current.clear(); doc.endGroup(); }
    setCreatorOpen(true);
  };
  const closeCreator = () => {
    setCreatorOpen(false);
    requestAnimationFrame(() => {
      const target = creatorReturn.current?.isConnected ? creatorReturn.current : header.current?.querySelector<HTMLButtonElement>('.tw-brand-link');
      target?.focus({ preventScroll: true });
    });
  };
  const togglePop = () => { closeEditor(); stop(); setSelected(null); setPanel(null); setPopMode(!popMode); };

  const perform = () => {
    if (playing) { stop(); return; }
    if (!visible || blocked) return;
    // Another finger can tap Play while a prop is still captured. Freeze its
    // current pose before taking the ring origin for this performance.
    if (drag.current) { drag.current = null; pointers.current.clear(); doc.endGroup(); }
    closeEditor(); setSelected(null); setPopMode(false); setPanel(null);
    const current = doc.current.current.present;
    const flights = draftFlights(current), nodes = new Map(Array.from(stage.current!.querySelectorAll<HTMLElement>('[data-flight]')).map(node => [node.dataset.flight!, node]));
    flightNodes.current = Array.from(nodes.values());
    // CSS entry animations must not override the performance's inline transforms.
    flightNodes.current.forEach(node => { node.style.animation = 'none'; });
    setPlaying(true);
    blowSound.current?.begin();
    const started = performance.now(); let nextSound = 0;
    const tick = (now: number) => {
      const age = now - started;
      if (reduced) {
        // The reduced-motion version lasts 350ms, so keep its bubbling just as short.
        if (nextSound === 0 && age >= 40 && blowSound.current?.emit(0, 84)) nextSound = flights.length;
      } else {
        while (nextSound < flights.length && flights[nextSound].delay <= age) {
          const index = nextSound++, f = flights[index];
          if (age - f.delay < 120) blowSound.current?.emit(index, Math.sqrt(f.width * f.height));
        }
      }
      for (const f of flights) {
        const node = nodes.get(f.id); if (!node) continue;
        if (reduced) { node.style.opacity = String(Math.min(1, age / 300)); continue; }
        const p = flightPose(f, age);
        node.style.transform = `translate(${p.x - f.x}px,${p.y - f.y}px) scale(${p.scale})`;
        node.style.opacity = String(p.opacity);
      }
      if (age < (reduced ? 350 : performanceDuration(flights))) animation.current = requestAnimationFrame(tick);
      else stop();
    };
    tick(started);
  };
  const save = async (transparent: boolean) => {
    if (!visible || blocked || saving) return;
    stop(); closeEditor(); setPanel(null); setSelected(null); setSaving(true);
    try {
      const snapshot = clone(doc.current.current.present);
      // A pristine starter has no saved viewport yet. Export the full visible
      // sea even when Save is the user's very first action.
      if (!snapshot.bounds) snapshot.bounds = { ...seaBounds.current };
      const result = await renderArtwork(snapshot, transparent);
      await savePhotoImage(result, `泡泡打字机-${transparent ? '透明贴纸' : '海底照片'}.png`);
      tell(transparent ? '透明贴纸已保存。' : '海底照片已保存。');
    }
    catch (e) { if (!isNativeCancel(e)) tell(e instanceof Error ? e.message : '保存失败，可以重试。'); }
    finally { setSaving(false); }
  };
  useLayoutEffect(() => {
    if (pendingCursor.current === null || composing.current) return;
    if (document.activeElement === field.current) {
      const cursor = Math.min(pendingCursor.current, input.length);
      field.current?.setSelectionRange(cursor, cursor);
    }
    pendingCursor.current = null;
  }, [input, draft, caret]);
  const measure = () => {
    const rect = frame.current?.getBoundingClientRect(); if (!rect) return;
    const top = (header.current?.getBoundingClientRect().bottom || rect.top + 60) - rect.top + 12;
    const bottom = editingId.current ? rect.height - 12 : (footer.current?.getBoundingClientRect().top || rect.bottom - 90) - rect.top - 12;
    setSize(previous => previous.width === rect.width && previous.height === rect.height && previous.top === top && previous.bottom === bottom
      ? previous : { width: rect.width, height: rect.height, top, bottom });
    setSceneSize(previous => {
      const next = updateSceneViewport(previous, { width: rect.width, height: rect.height, top, bottom }, !!editingId.current);
      return previous.width === next.width && previous.height === next.height && previous.top === next.top && previous.bottom === next.bottom && previous.keyboardSession === next.keyboardSession
        ? previous : next;
    });
  };
  useLayoutEffect(() => {
    measure(); window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null; if (frame.current) observer?.observe(frame.current);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  useLayoutEffect(measure, [viewport.height, safe, editing]);
  useEffect(() => {
    if (!editing) return;
    const state = keyboard.current;
    // A rotation changes width too; it is not the keyboard's dismiss action.
    if (Math.abs(window.innerWidth - state.width) > 40) { state.width = window.innerWidth; state.height = viewport.height; state.opened = false; return; }
    if (state.height - viewport.height > 100) state.opened = true;
    else if (state.opened && viewport.height >= state.height - 60) closeEditor();
  }, [viewport.height, editing]);
  useLayoutEffect(() => { bursts.current?.resize(); }, [size.width, size.height]);
  useEffect(() => {
    let alive = true;
    void prepareHanziFont().then(() => { if (alive) setHanziReady(true); }).catch(() => { if (alive) setHanziError(true); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    const v = window.visualViewport, resize = () => { setViewport(viewportSize()); };
    v?.addEventListener('resize', resize); v?.addEventListener('scroll', resize); window.addEventListener('resize', resize);
    let alive = true, safeTimer: ReturnType<typeof setTimeout> | undefined;
    const readSafe = () => { void nativeInsets().then(insets => { if (alive) setSafe(insets); }); };
    const resizeSafe = () => { clearTimeout(safeTimer); safeTimer = setTimeout(readSafe, 150); };
    readSafe(); window.addEventListener('orientationchange', resizeSafe); window.addEventListener('resize', resizeSafe);
    const media = window.matchMedia('(prefers-reduced-motion: reduce)'), changed = () => { setReduced(media.matches); stop(); };
    if (media.addEventListener) media.addEventListener('change', changed); else media.addListener(changed);
    soundEffect.current = new BubblePopSound(); blowSound.current = new BubbleBlowSound();
    if (effects.current) bursts.current = new TypewriterBursts(effects.current);
    const hidden = () => { if (document.hidden) { stop(); soundEffect.current?.stop(); bursts.current?.clear(); } }; document.addEventListener('visibilitychange', hidden);
    return () => { alive = false; clearTimeout(safeTimer); v?.removeEventListener('resize', resize); v?.removeEventListener('scroll', resize); window.removeEventListener('resize', resize); window.removeEventListener('resize', resizeSafe); window.removeEventListener('orientationchange', resizeSafe); if (media.removeEventListener) media.removeEventListener('change', changed); else media.removeListener(changed); cancelAnimationFrame(animation.current); soundEffect.current?.dispose(); blowSound.current?.dispose(); clearTimeout(toastTimer.current); bursts.current?.dispose(); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  useEffect(() => {
    if (editing && !composing.current) { const b = draft.blocks.find(item => item.id === editing); if (b) setInput(editorText(b)); }
  }, [draft, editing]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (photoSource || creatorOpen || panel === 'background') return;
      if (e.key === 'Escape') { if (panel) setPanel(null); else if (editing) closeEditor(); else { stop(); setPopMode(false); setSelected(null); } }
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); history(e.shiftKey); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });
  const trap = (event: KE<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const nodes = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not([hidden]):not(:disabled)'));
    if (event.shiftKey && document.activeElement === nodes[0]) { event.preventDefault(); nodes[nodes.length - 1]?.focus(); }
    else if (!event.shiftKey && document.activeElement === nodes[nodes.length - 1]) { event.preventDefault(); nodes[0]?.focus(); }
  };

  return <main className={`tw-app ${editing ? 'is-editing' : ''} ${popMode ? 'is-popping' : ''} ${playing ? 'is-playing' : ''} ${reduced ? 'reduced-motion' : ''}`} style={{ height: viewport.height, top: viewport.top, '--safe-top': safe.top ? `${safe.top}px` : undefined, '--safe-bottom': safe.bottom ? `${safe.bottom}px` : undefined, '--controls-top': `${size.top}px`, '--controls-bottom': `${viewport.height - size.bottom}px` } as CSSProperties} data-edition={import.meta.env.VITE_EDITION || 'web'} data-ready={doc.ready} data-hanzi-ready={hanziReady}>
    <img className="tw-background" src={draft.background?.image || asset('sea.webp')} alt="" style={draft.background ? backgroundPlacement(draft.background, sceneSize.width, sceneSize.height) : { height: sceneSize.height }} onError={() => setAssetError(true)} />
    <header className="tw-header" ref={header}>
      <h1 className="tw-brand"><button className="tw-brand-link" aria-label="关于泡泡打字机与创作者" aria-haspopup="dialog" disabled={!doc.ready || saving} onClick={openCreator}><CreatorAvatar /><span>泡泡打字机</span></button></h1>
      <nav aria-label="作品操作">
        <button className="tw-icon-button tw-glass tw-sound" aria-pressed={sound} aria-label={sound ? '关闭音效' : '开启音效'} onClick={toggleSound}><svg viewBox="0 0 20 20" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M2 7h4V5h2V3h2v14H8v-2H6v-2H2z" />{sound ? <path d="M12 6h2v8h-2zM15 3h2v3h2v8h-2v3h-2v-3h2V6h-2z" /> : <path d="M13 7h2v2h2V7h2v2h-2v2h2v2h-2v-2h-2v2h-2v-2h2V9h-2z" />}</svg></button>
        <button className="tw-icon-button tw-glass" aria-label="撤销" disabled={!doc.canUndo || saving} onClick={() => history()}><span aria-hidden="true">↶</span></button>
        <button className="tw-icon-button tw-glass" aria-label="重做" disabled={!doc.canRedo || saving} onClick={() => history(true)}><span aria-hidden="true">↷</span></button>
        <button className="tw-save-button tw-glass" disabled={!visible || blocked || saving || !doc.ready} onClick={() => openPanel('save')}><Icon name="download" size={15} fit />{saving ? '保存中' : '保存'}</button>
      </nav>
    </header>
    <div className="tw-canvas-viewport" ref={frame} data-testid="typewriter-canvas" aria-label="泡泡作品画布" style={{ clipPath: editing ? `inset(${size.top}px 0 ${size.height - size.bottom}px 0)` : undefined }}>
      <button className="tw-sea-tap" aria-label="在海面添加文字" disabled={!doc.ready || popMode || saving || !!panel} onPointerDown={e => { e.preventDefault(); blankDown.current = { x: e.clientX, y: e.clientY }; }} onClick={addText} />
      <div className="tw-stage" ref={stage} style={{ width: PAPER.width, height: PAPER.height, left: view.left, top: view.top, transform: `scale(${view.scale})` }} data-scale={view.scale}>
        {draft.blocks.map(b => { const box = layouts.get(b.id)!; const shown = box.glyphs.filter(g => !g.popped); if (!shown.length && editing !== b.id) return null;
          return <div key={b.id} className={`tw-text-block ${editing === b.id ? 'is-current' : ''}`} data-block={b.id} data-selected={selected === b.id && !popMode} role="button" tabIndex={popMode || !!panel ? -1 : 0} aria-label={`编辑文字 ${editorText(b).trim() || '新段落'}`} style={{ left: b.x, top: b.y, width: selected === b.id && !popMode ? b.width : box.width, height: box.height } as CSSProperties} onPointerDown={e => beginDrag(e, b.id, 'text')} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={e => endDrag(e, true)} onLostPointerCapture={e => endDrag(e, true)} onKeyDown={e => nudge(e, b.id, 'text')} onClick={e => { e.stopPropagation(); tapText(b.id, e); }}>
            {selected === b.id && !popMode && !playing && <span className="tw-text-edges" aria-hidden="true" style={{ '--edge-hit': `${10 / view.scale}px` } as CSSProperties}>{['top', 'right', 'bottom', 'left'].map(side => <span className={`tw-text-edge tw-text-edge-${side}`} key={side} />)}</span>}
            {editing === b.id && <span className="tw-caret" aria-hidden="true" data-index={caret} style={{ left: textCaret(box, caret).x, top: textCaret(box, caret).y, height: textCaret(box, caret).height, '--caret-hit': `${10 / view.scale}px` } as CSSProperties}
              onPointerDown={beginCaretDrag} onPointerMove={moveCaret} onPointerUp={endCaretDrag} onPointerCancel={e => endCaretDrag(e, true)} onLostPointerCapture={e => endCaretDrag(e, true)} onClick={e => { e.preventDefault(); e.stopPropagation(); }} />}
            {shown.map(g => <button key={g.id} type="button" className="tw-glyph-slot" data-glyph={g.char} data-letter={g.id} onPointerDown={e => {
              if (!popMode || playing) return; e.stopPropagation();
              popTouch.current = { id: g.id, pointer: e.pointerId, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture?.(e.pointerId);
            }} onPointerUp={e => {
              if (!popMode || popTouch.current?.pointer !== e.pointerId) return; e.stopPropagation();
              const touch = popTouch.current; popTouch.current = null;
              if (touch.id === g.id && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 8) popGlyph(b, g.id, e.currentTarget);
            }} onPointerCancel={() => { popTouch.current = null; }} tabIndex={popMode && !panel ? 0 : -1} aria-label={`${popMode ? '戳破字符' : '字符'} ${g.char}`} style={{ left: g.x, top: g.y, width: g.width, height: g.height }} onClick={e => { if (popMode) { e.stopPropagation(); popGlyph(b, g.id, e.currentTarget); } }}><span className="tw-float" style={{ animationDelay: `${g.row * -.65 - g.index * .06}s` }}><span className="tw-art" data-flight={g.id}>{g.file && (!isHanziFile(g.file) || hanziReady) ? <img src={glyphUrl(g.file)} alt="" draggable="false" onError={() => setAssetError(true)} /> : <span className={g.file ? "tw-hanzi-pending" : "tw-missing"}>{g.char}</span>}</span></span></button>)}

          </div>;
        })}
        {draft.stickers.map((s, i) => { const box = stickerBox(s), extent = stickerExtent(s); return <button key={s.id} className="tw-sticker" data-sticker={s.id} data-kind={s.kind} data-selected={selected === s.id && !popMode} aria-label={`${popMode ? '戳破' : '移动'}${box.art.name}图案`} tabIndex={panel ? -1 : 0} style={{ left: s.x - extent.width / 2, top: s.y - extent.height / 2, width: extent.width, height: extent.height }} onPointerDown={e => beginDrag(e, s.id, 'sticker')} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={e => endDrag(e, true)} onLostPointerCapture={e => endDrag(e, true)} onKeyDown={e => nudge(e, s.id, 'sticker')} onClick={e => { if (popMode) popSticker(s.id, e.currentTarget); else setSelected(s.id); }}><span className="tw-float" style={{ animationDelay: `${i * -1.1}s` }}><span className="tw-art" data-flight={s.id}><span className="tw-sticker-image" style={{ width: box.width, height: box.height, left: (extent.width - box.width) / 2, top: (extent.height - box.height) / 2, transform: `rotate(${s.rotation || 0}deg)` }}><img className={s.photo ? "tw-smooth-image" : undefined} src={box.art.url} alt="" draggable="false" onError={() => setAssetError(true)} /></span></span></span></button>; })}
        <div className="tw-station">
          {PROP_KINDS.map(kind => {
            const prop = getProp(draft, kind), box = propBox(kind, prop), art = PROP_ART[kind];
            return <button key={kind} className="tw-prop" data-prop={kind} data-selected={selectedProp === kind && !popMode && !playing} aria-label={`移动${art.name}`} disabled={!doc.ready || popMode || playing || saving} tabIndex={panel ? -1 : 0}
              style={{ left: prop.x - box.extentWidth / 2, top: prop.y - box.extentHeight / 2, width: box.extentWidth, height: box.extentHeight }}
              onPointerDown={e => beginDrag(e, kind, 'prop')} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={e => endDrag(e, true)} onLostPointerCapture={e => endDrag(e, true)} onKeyDown={e => nudge(e, kind, 'prop')} onClick={() => setSelected(`prop:${kind}`)}>
              <span className={`tw-prop-art tw-${kind}`} style={{ left: (box.extentWidth - box.width) / 2, top: (box.extentHeight - box.height) / 2, width: box.width, height: box.height, transform: `rotate(${propRotation(kind, prop)}deg)` }}>
                {kind === 'bottle' ? <><img src={ART.bottleBody} alt="" draggable="false" /><img src={ART.bottleCap} alt="" draggable="false" /></> : <><img src={asset('wand.png')} alt="" draggable="false" /><WandFilm /><span className="tw-wand-origin" /></>}
              </span>
            </button>;
          })}
          {playing && <span className="tw-air" aria-hidden="true" style={{ left: origin.x, top: origin.y }}><i /><i /><i /></span>}
        </div>
      </div>
    </div>
    {editingBlock && !popMode && !playing && <button type="button" className="tw-caret-grip" aria-label="拖动文字光标" tabIndex={-1}
      style={{ left: view.left + (editingBlock.x + textCaret(layouts.get(editingBlock.id)!, caret).x) * view.scale - 22,
        top: view.top + (editingBlock.y + textCaret(layouts.get(editingBlock.id)!, caret).y + textCaret(layouts.get(editingBlock.id)!, caret).height) * view.scale - 4 }}
      onPointerDown={beginCaretDrag} onPointerMove={moveCaret} onPointerUp={endCaretDrag} onPointerCancel={e => endCaretDrag(e, true)} onLostPointerCapture={e => endCaretDrag(e, true)} onClick={e => { e.preventDefault(); e.stopPropagation(); }}><span /></button>}
    <canvas className="tw-effects" ref={effects} aria-hidden="true" data-renderer="sea-contour" />
    {selected && !editing && !popMode && !playing && block && <div className="tw-context tw-glass"><button aria-label="取消选择" onClick={() => setSelected(null)}><Icon name="check" size={16} fit /></button></div>}
    {block && textTools && !editing && !popMode && !playing && !panel && !photoSource && <div className="tw-sticker-tools tw-text-tools" data-compact={textTools.compact}>
      {(['left', 'right', 'scale'] as const).map(edge => <button key={edge} className={`tw-resize-handle tw-resize-${edge}`} style={textTools[edge]} aria-label={edge === 'scale' ? '缩放文字' : edge === 'left' ? '调整文本框左边' : '调整文本框右边'} title={edge === 'scale' ? '拖动缩放' : '横向拖动调整换行'} onPointerDown={e => beginCornerControl(e, block.id, 'text', textTools, edge)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={e => endDrag(e, true)} onLostPointerCapture={e => endDrag(e, true)} onClick={e => { e.stopPropagation(); if (textControlPassthrough.current === block.id) { textControlPassthrough.current = null; tapText(block.id, e); } }} onKeyDown={e => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault(); e.stopPropagation(); const delta = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -8 : 8;
        changeBlock(resizeText(block, edge, delta, edge === 'scale' ? delta : 0, seaBounds.current));
      }}><TransformIcon mode={edge} /></button>)}
    </div>}
    {sticker && stickerTools && !editing && !popMode && !playing && !panel && !photoSource && <div className="tw-sticker-tools" data-compact={stickerTools.compact}>
      {(['scale', 'rotate'] as const).map(mode => <button key={mode} style={stickerTools[mode]} aria-label={mode === 'scale' ? '缩放图案' : '旋转图案'} title={mode === 'scale' ? '拖动缩放' : '拖动旋转'} onPointerDown={e => beginCornerControl(e, sticker.id, 'sticker', stickerTools, mode)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={e => endDrag(e, true)} onLostPointerCapture={e => endDrag(e, true)} onKeyDown={e => stickerKey(e, mode)}>
        <TransformIcon mode={mode} />
      </button>)}
      {sticker.photo && <button style={cornerControl(view.left + (sticker.x - stickerExtent(sticker).width / 2) * view.scale,
        view.top + (sticker.y - stickerExtent(sticker).height / 2) * view.scale)} aria-label="更换图片" title="更换图片" disabled={photoLoading}
        onClick={e => { e.stopPropagation(); choosePhoto(sticker.id); }}><span className="tw-glass"><Icon name="camera" size={22} fit /></span></button>}
    </div>}
    {selectedProp && propTools && !editing && !popMode && !playing && !panel && !photoSource && <div className="tw-sticker-tools tw-prop-tools" data-compact={propTools.compact}>
      {(['scale', 'rotate'] as const).map(mode => <button key={mode} style={propTools[mode]} aria-label={`${mode === 'scale' ? '缩放' : '旋转'}${PROP_ART[selectedProp].name}`} title={mode === 'scale' ? '拖动缩放' : '拖动旋转'} onPointerDown={e => beginCornerControl(e, selectedProp, 'prop', propTools, mode)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={e => endDrag(e, true)} onLostPointerCapture={e => endDrag(e, true)} onKeyDown={e => propKey(e, selectedProp, mode)}>
        <TransformIcon mode={mode} />
      </button>)}
    </div>}
    <textarea className="tw-input-proxy" aria-label="这一段文字" id="bubble-message" ref={field} value={input} rows={1} wrap="off" tabIndex={-1} disabled={!editing}
      style={{ display: editing ? 'block' : 'none', left: editingBlock ? clamp(view.left + (editingBlock.x + textCaret(layouts.get(editingBlock.id)!, caret).x) * view.scale, 0, size.width - 2) : 0,
        top: editingBlock ? clamp(view.top + (editingBlock.y + textCaret(layouts.get(editingBlock.id)!, caret).y) * view.scale, size.top, size.bottom - 24) : size.top }}
      autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="enter"
      onBlur={closeEditor} onSelect={e => { if (!composing.current) setCaret(e.currentTarget.selectionStart); }}
      onCompositionStart={() => { composing.current = true; closingComposition.current = null; }}
      onCompositionEnd={e => {
        composing.current = false;
        const closing = closingComposition.current; closingComposition.current = null;
        if (closing) {
          if (!closing.cancelled && (!editingId.current || editingId.current === closing.id)) {
            updateText(e.currentTarget.value, e.currentTarget.selectionStart, closing.id, closing.bounds); doc.endGroup();
          }
        } else updateText(e.currentTarget.value, e.currentTarget.selectionStart);
      }}
      onChange={e => { setInput(e.target.value); if (!composing.current) updateText(e.target.value, e.target.selectionStart); }} />
    <footer className="tw-bottom" ref={footer}>
      <nav className="tw-toolbar" aria-label="海面工具" style={{ display: editing ? 'none' : 'flex' }}>
        <button className="tw-glass tw-text-entry" aria-label="输入文字" disabled={!doc.ready || saving} onClick={startText}><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true"><path d="M3 3h18v6h-3V6h-4v12h3v3H7v-3h3V6H6v3H3z" /></svg><span>文字</span></button>
        <button className="tw-glass" aria-label="泡泡图鉴" disabled={!doc.ready || saving} onClick={() => openPanel('gallery')}><Icon name="shelf" size={26} fit /><span>图鉴</span></button>
        <button className="tw-glass" aria-label="更换背景" disabled={!doc.ready || saving} onClick={() => openPanel('background')}><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true"><path d="M3 2h18v2h2v16h-2v2H3v-2H1V4h2zm1 3v14h16V5zM6 7h4v4H6zm7 5h3v3h3v3H5v-3h3v-2h3v2h2z" /></svg><span>背景</span></button>
        <button className={`tw-glass ${popMode ? 'tw-pop-exit' : ''}`} aria-pressed={popMode} aria-label={popMode ? '结束戳泡泡' : '戳泡泡'} disabled={!doc.ready || saving} onClick={togglePop}><Icon name={popMode ? 'back' : 'hand'} size={26} fit /><span>{popMode ? '退出戳破' : '戳破'}</span></button>
        <button className="tw-play tw-glass" disabled={!visible || blocked || saving} onClick={perform}><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">{playing ? <path d="M5 5h14v14H5z" /> : <path d="M5 2h4v3h4v3h4v3h4v2h-4v3h-4v3H9v3H5V2zm3 4v12h1v-3h4v-3h4v-1h-4V8H9V6z" />}</svg><span>{playing ? '停止表演' : '吹一遍'}</span></button>
        <button className="tw-glass" aria-label="一键清空" disabled={(!draft.blocks.length && !draft.stickers.length) || saving} onClick={clear}><Icon name="clear" size={26} fit /><span>清空</span></button>
      </nav>
    </footer>
    <input ref={upload} type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="选择照片" onChange={e => void loadPhoto(e.target.files?.[0])} />
    {creatorOpen && <CreatorCard onClose={closeCreator} />}
    {panel === 'background' && <BackgroundPanel background={draft.background} width={sceneSize.width} height={sceneSize.height} onCancel={closeBackground} onDone={applyBackground} />}
    {panel && panel !== 'background' && <div className="tw-sheet"><button className="tw-scrim" aria-label="关闭面板" onClick={() => setPanel(null)} /><div className="tw-sheet-card tw-glass" role="dialog" aria-modal="true" aria-label={panel === 'gallery' ? '泡泡图鉴' : '保存作品'} onKeyDown={trap}>
      <header><h2>{panel === 'gallery' ? '泡泡图鉴' : '保存'}</h2><button autoFocus aria-label="收起面板" onClick={() => setPanel(null)}><Icon name="close" size={18} fit /></button></header>
      {panel === 'gallery' ? <><button className="tw-photo-entry" disabled={photoLoading || draft.stickers.length >= MAX_STICKERS} onClick={() => choosePhoto(null)}><Icon name="camera" size={24} fit /><span>{photoLoading ? '正在打开图片…' : '我的图片'}</span><Icon name="forward" size={16} fit /></button><div className="tw-gallery">{DECORATIONS.map(art => <button key={art.id} className={art.id === 'bikini-bottom' ? 'combo' : ''} disabled={draft.stickers.length >= MAX_STICKERS} aria-label={`添加${art.name}`} onClick={() => addSticker(art.id)}><img src={art.url} alt="" /><span>{art.name.replace(/^泡泡/, '')}</span></button>)}{draft.stickers.length >= MAX_STICKERS && <p className="tw-gallery-limit">已放满 12 个图案</p>}</div></> : <div className="tw-save-options"><button onClick={() => void save(false)}><Icon name="camera" size={25} fit /><span>海底照片</span><Icon name="forward" size={16} fit /></button><button onClick={() => void save(true)}><Icon name="sparkle" size={25} fit /><span>透明贴纸</span><Icon name="forward" size={16} fit /></button></div>}
    </div></div>}
    {photoSource && <PhotoCrop key={photoVersion} source={photoSource} replacing={photoTarget.current !== null} loading={photoLoading}
      onReplace={() => choosePhoto(photoTarget.current)} onCancel={cancelPhoto} onDone={finishPhoto} />}
    {message && <div className="tw-toast tw-glass" role="status"><span>{message}</span>{message === storageIssue && doc.saveState === 'failed' && <button onClick={doc.retrySave}>重试</button>}{doc.canUndo && message.indexOf('清空') >= 0 && <button onClick={() => { history(); setMessage(''); }}>撤销</button>}<button aria-label="关闭提示" onClick={() => setMessage('')}><Icon name="close" size={12} fit /></button></div>}
  </main>;
}
