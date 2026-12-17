import { DECORATIONS, glyphFor } from './artwork';
import { validBackground, type SceneBackground } from './background';
export { DECORATIONS, GLYPHS, glyphFor, glyphUrl } from './artwork';

export const PAPER = { width: 720, height: 1120, padding: 28, bottom: 940 };
export const DRAFT_KEY = 'bubble-typewriter.draft.v2';
export const LEGACY_KEY = 'bubble-typewriter.draft.v1';
export const MAX_TEXT = 80, MAX_BLOCKS = 8, MAX_TOTAL = 160, MAX_STICKERS = 12;
export type Size = number;
export const TEXT_SIZE = { min: 1.5, max: 5 };
export const STICKER_SIZE = { min: 1.5, max: 6 };
export const MAX_PHOTO_DATA = 1800000;
export type Spacing = 'airy' | 'close';
export interface Letter { id: string; char: string; popped?: boolean }
export interface TextBlock { id: string; letters: Letter[]; x: number; y: number; width: number; size: Size; spacing: Spacing }
export interface Sticker { id: string; kind: string; x: number; y: number; size: number; photo?: string; rotation?: number }
export interface CanvasBounds { x: number; y: number; width: number; height: number }
export const PROP_KINDS = ['bottle', 'wand'] as const;
export type PropKind = typeof PROP_KINDS[number];
export interface PropTransform { x: number; y: number; size: number; rotation?: number }
export interface Draft { version: 2; blocks: TextBlock[]; stickers: Sticker[]; bounds?: CanvasBounds; props?: Record<PropKind, PropTransform>; background?: SceneBackground }
export const PROP_SIZE = { min: .5, max: 2.5 };
export const PROP_ART = {
  bottle: { name: '泡泡水瓶', width: 100.5, height: 175.5, rotation: 0 },
  wand: { name: '泡泡棒', width: 60, height: 186, rotation: 6 },
};
const wandAngle = PROP_ART.wand.rotation * Math.PI / 180;
export const DEFAULT_PROPS: Record<PropKind, PropTransform> = {
  bottle: { x: 244 + 50.25, y: PAPER.height - 211.5 + 87.75, size: 1 },
  // Preserve the original six-degree tilt around its ring when using a center anchor.
  wand: { x: 422 - Math.sin(wandAngle) * 54, y: PAPER.height - 180 + Math.cos(wandAngle) * 54, size: 1 },
};
const PROP_BOUNDS: CanvasBounds = { x: 0, y: 0, width: PAPER.width, height: PAPER.height };
export const LEGACY_STICKER_BOUNDS: CanvasBounds = { x: PAPER.padding, y: 70, width: PAPER.width - PAPER.padding * 2, height: PAPER.bottom - 70 };
export const LEGACY_TEXT_BOUNDS: CanvasBounds = { x: PAPER.padding, y: 72, width: PAPER.width - PAPER.padding * 2, height: PAPER.bottom - 72 };
export interface PlacedGlyph { id: string; char: string; index: number; x: number; y: number; width: number; height: number; row: number; file?: string; popped: boolean }
export interface TextCaret { index: number; x: number; y: number; height: number }
export interface TextLayout { glyphs: PlacedGlyph[]; carets: TextCaret[]; width: number; height: number; rows: number; overflow: boolean }
let sequence = 0;
export const uid = () => `b${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
export const initialDraft = (): Draft => ({ version: 2, blocks: [], stickers: [] });
export const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), Math.max(min, max));
export const getProp = (draft: Draft, kind: PropKind) => draft.props?.[kind] || DEFAULT_PROPS[kind];
export const setProp = (draft: Draft, kind: PropKind, prop: PropTransform): Draft => ({ ...draft, props: { ...DEFAULT_PROPS, ...draft.props, [kind]: prop } });
export const propRotation = (kind: PropKind, prop: PropTransform) => prop.rotation ?? PROP_ART[kind].rotation;
export function propBox(kind: PropKind, prop: PropTransform) {
  const art = PROP_ART[kind], width = art.width * prop.size, height = art.height * prop.size;
  const angle = propRotation(kind, prop) * Math.PI / 180, cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
  return { width, height, extentWidth: width * cos + height * sin, extentHeight: width * sin + height * cos };
}
export function clampProp(kind: PropKind, prop: PropTransform, bounds = PROP_BOUNDS): PropTransform {
  const unit = propBox(kind, { ...prop, size: 1 });
  const size = clamp(prop.size, PROP_SIZE.min, Math.min(PROP_SIZE.max, bounds.width / unit.extentWidth, bounds.height / unit.extentHeight));
  const box = propBox(kind, { ...prop, size });
  return { ...prop, size, x: clamp(prop.x, bounds.x + box.extentWidth / 2, bounds.x + bounds.width - box.extentWidth / 2),
    y: clamp(prop.y, bounds.y + box.extentHeight / 2, bounds.y + bounds.height - box.extentHeight / 2) };
}
export function resizeProp(kind: PropKind, prop: PropTransform, size: number, bounds = PROP_BOUNDS): PropTransform {
  const box = propBox(kind, { ...prop, size: 1 });
  const maximum = Math.min(PROP_SIZE.max, 2 * Math.min(prop.x - bounds.x, bounds.x + bounds.width - prop.x) / box.extentWidth,
    2 * Math.min(prop.y - bounds.y, bounds.y + bounds.height - prop.y) / box.extentHeight);
  return { ...prop, size: clamp(size, PROP_SIZE.min, maximum) };
}
export const rotateProp = (kind: PropKind, prop: PropTransform, degrees: number, bounds = PROP_BOUNDS) => clampProp(kind, { ...prop, rotation: normalizeRotation(degrees) }, bounds);
/** The ring center in the original 10×31 sprite is (5, 6.5). */
export function wandMouth(prop: PropTransform) {
  const angle = propRotation('wand', prop) * Math.PI / 180;
  return { x: prop.x + Math.sin(angle) * 54 * prop.size, y: prop.y - Math.cos(angle) * 54 * prop.size };
}
export const upper = (text: string) => text.replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[a-z]/g, c => c.toUpperCase()).replace(/\r\n?/g, '\n').replace(/([❤♥★])[\ufe0e\ufe0f]/g, '$1').replace(/\u00a0/g, ' ');
const space = (char: string) => char === ' ' || char === '\u3000';
export const unsupported = (text: string) => Array.from(new Set(Array.from(upper(text)).filter(c => !space(c) && c !== '\n' && !glyphFor(c))));
export const editorText = (block: TextBlock) => block.letters.map(g => g.popped ? ' ' : g.char).join('');
export const countLetters = (draft: Draft) => draft.blocks.reduce((n, b) => n + b.letters.length, 0);

export function createBlock(x: number, y: number, text = '', size: Size = 3, spacing: Spacing = 'airy', bounds = LEGACY_TEXT_BOUNDS): TextBlock {
  const left = clamp(x, bounds.x, bounds.x + bounds.width - 180);
  const block = { id: uid(), x: left, y, width: Math.min(480, bounds.x + bounds.width - left), size, spacing,
    letters: Array.from(upper(text)).map(char => ({ id: uid(), char })) };
  return moveBlock(block, left, y, bounds);
}
/** Unchanged tokens retain popped slots and their original advance widths. */
export function editBlock(block: TextBlock, input: string): TextBlock {
  const previous = Array.from(editorText(block)), next = Array.from(upper(input)).slice(0, MAX_TEXT);
  let start = 0, end = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) start++;
  while (end < previous.length - start && end < next.length - start && previous[previous.length - 1 - end] === next[next.length - 1 - end]) end++;
  return { ...block, letters: [...block.letters.slice(0, start), ...next.slice(start, next.length - end).map(char => ({ id: uid(), char })), ...(end ? block.letters.slice(block.letters.length - end) : [])] };
}
export function popLetter(draft: Draft, blockId: string, letterId: string): Draft {
  return { ...draft, blocks: draft.blocks.map(b => b.id === blockId ? { ...b, letters: b.letters.map(g => g.id === letterId ? { ...g, popped: true } : g) } : b) };
}
export function layoutText(block: TextBlock, bounds = LEGACY_TEXT_BOUNDS): TextLayout {
  const unit = block.size, height = 24 * unit, gap = (block.spacing === 'close' ? -1 : 2) * unit;
  const maxWidth = Math.max(100, Math.min(block.width, bounds.x + bounds.width - block.x));
  let offset = 0;
  const tokens = block.letters.map(letter => {
    const art = glyphFor(letter.char), scale = art?.capHeight ? 24 / art.capHeight * unit : 0;
    const width = space(letter.char) ? (letter.char === ' ' ? 10 : 24) * unit : art ? scale ? art.width * scale : Math.round(art.width / art.height * 24) * unit : height;
    const h = scale && art ? art.height * scale : height;
    const baseline = scale && art?.baseline ? art.baseline * scale : height;
    const advance = scale && art?.advance ? art.advance * scale : art?.fullwidth ? Math.max(width, height) : width;
    const token = { letter, art, width, height: h, baseline, advance, index: offset }; offset += letter.popped ? 1 : letter.char.length;
    return token;
  });
  type Token = typeof tokens[number];
  const lines: Token[][] = [[]];
  const explicitStarts = new Map<Token[], number>([[lines[0], 0]]);
  const lineWidth = (line: Token[]) => line.reduce((n, t) => n + t.advance + gap, -gap);
  const latin = (char: string) => /^[A-Z0-9]$/.test(char);
  const closing = (char: string) => '，。！？：；、）］｝〉》」』】”’…—,.!?:;)]}>'.includes(char);
  const opening = (char: string) => '（［｛〈《「『【“‘([{<'.includes(char);
  const startLine = () => { const previous = lines[lines.length - 1];let at = previous.length;
    while (at > 0 && opening(previous[at - 1].letter.char)) at--;
    if (at > 0) lines.push(previous.splice(at)); else lines.push([]);
  };
  let awkwardBreak = false;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i], char = token.letter.char;
    if (char === '\n') { const next: Token[] = []; lines.push(next); explicitStarts.set(next, token.index + 1); continue; }
    let line = lines[lines.length - 1];
    if (latin(char) && (i === 0 || !latin(tokens[i - 1].letter.char))) {
      let j = i + 1;while (j < tokens.length && latin(tokens[j].letter.char)) j++;
      while (j < tokens.length && closing(tokens[j].letter.char)) j++;
      const word = tokens.slice(i, j);
      if (line.length && lineWidth(word) <= maxWidth && lineWidth([...line, ...word]) > maxWidth) { startLine(); line = lines[lines.length - 1]; }
    }
    if (line.length && lineWidth([...line, token]) > maxWidth) {
      let carry: Token[] = [];
      if (closing(char)) {
        let at = line.length - 1;
        while (at > 0 && closing(line[at].letter.char)) at--;
        while (at > 0 && opening(line[at - 1].letter.char)) at--;
        const tail = line.slice(at);
        if (at > 0 && lineWidth([...tail, token]) <= maxWidth) carry = line.splice(at);
        else awkwardBreak = true;
      } else {
        let at = line.length;
        while (at > 0 && opening(line[at - 1].letter.char)) at--;
        if (at > 0) carry = line.splice(at);
      }
      lines.push(carry); line = carry;
    }
    line.push(token);
  }
  const glyphs: PlacedGlyph[] = [], carets = new Map<number, TextCaret>(); let y = 0, widest = 0;
  lines.forEach((line, row) => {
    const ascent = Math.max(height, ...line.map(t => t.baseline));
    const descent = Math.max(0, ...line.map(t => t.height - t.baseline));
    const placeCaret = (index: number, x: number) => carets.set(index, { index, x, y, height: ascent + descent });
    placeCaret(line[0]?.index ?? explicitStarts.get(line) ?? 0, 0);
    let x = 0;
    for (const t of line) {
      placeCaret(t.index, Math.max(0, x - gap / 2));
      if (!space(t.letter.char)) glyphs.push({ id: t.letter.id, char: t.letter.char, index: t.index,
        x: x + (t.advance - t.width) / 2, y: y + ascent - t.baseline, width: t.width, height: t.height, row,
        file: t.art?.file, popped: !!t.letter.popped });
      x += t.advance + gap;
      placeCaret(t.index + (t.letter.popped ? 1 : t.letter.char.length), x - gap / 2);
    }
    widest = Math.max(widest, Math.max(0, x - gap)); y += ascent + descent + (row < lines.length - 1 ? 7 * unit : 0);
  });
  return { glyphs, carets: [...carets.values()].sort((a, b) => a.index - b.index), width: Math.max(72, widest), height: y, rows: lines.length, overflow: block.y + y > bounds.y + bounds.height + 1e-6 || widest > maxWidth + 1e-6 || awkwardBreak };
}
export function textCaret(layout: TextLayout, index: number): TextCaret {
  const positions = layout.carets.filter(p => p.index <= index);
  return positions[positions.length - 1] || layout.carets[0];
}
export function caretAtPoint(layout: TextLayout, x: number, y: number): number {
  const glyph = layout.glyphs.find(g => !g.popped && x >= g.x && x <= g.x + g.width && y >= g.y && y <= g.y + g.height);
  if (glyph) return glyph.index + glyph.char.length;
  // Whitespace and empty lines remain editable, including slots left by pops.
  return nearestCaretAtPoint(layout, x, y);
}
/** Dragging a caret snaps to insertion boundaries, rather than whole glyphs. */
export function nearestCaretAtPoint(layout: TextLayout, x: number, y: number): number {
  return layout.carets.reduce((best, p) => {
    const distance = (c: TextCaret) => (x - c.x) ** 2 + (Math.max(c.y - y, y - c.y - c.height, 0) * 4) ** 2;
    return distance(p) < distance(best) ? p : best;
  }).index;
}
export const visibleGlyphs = (block: TextBlock, bounds?: CanvasBounds) => layoutText(block, bounds).glyphs.filter(g => !g.popped);
export function moveBlock(block: TextBlock, x: number, y: number, bounds = LEGACY_TEXT_BOUNDS): TextBlock {
  const placed = { ...block, width: Math.min(block.width, bounds.width), x: clamp(x, bounds.x, bounds.x + bounds.width - Math.min(block.width, bounds.width)) };
  const layout = layoutText(placed, bounds);
  return { ...placed, y: clamp(y, bounds.y, bounds.y + bounds.height - layout.height) };
}
/** Resize from the original gesture snapshot to avoid cumulative drift. */
export function resizeText(block: TextBlock, edge: 'scale' | 'left' | 'right', dx: number, dy = 0, bounds = LEGACY_TEXT_BOUNDS): TextBlock {
  const right = block.x + block.width;
  let candidate: TextBlock;
  if (edge === 'scale') {
    const h = layoutText(block, bounds).height;
    const factor = 1 + (dx * block.width + dy * h) / (block.width ** 2 + h ** 2);
    const maximum = Math.min(TEXT_SIZE.max / block.size, (bounds.x + bounds.width - block.x) / block.width);
    const ratio = clamp(factor, Math.max(TEXT_SIZE.min / block.size, 100 / block.width), maximum);
    candidate = { ...block, size: block.size * ratio, width: block.width * ratio };
  } else if (edge === 'left') {
    const x = clamp(block.x + dx, bounds.x, right - 100);
    candidate = { ...block, x, width: right - x };
  } else candidate = { ...block, width: clamp(block.width + dx, 100, bounds.x + bounds.width - block.x) };
  candidate = moveBlock(candidate, candidate.x, candidate.y, bounds);
  // Reject only newly introduced clipping. Existing long text can still be made smaller.
  const before = layoutText(block, bounds), after = layoutText(candidate, bounds);
  if (after.overflow && (!before.overflow || after.height > before.height)) return block;
  return candidate;
}
/** Pinch and handles keep the center fixed and respect rotated artwork extents. */
export function resizeSticker(sticker: Sticker, size: number, bounds = LEGACY_STICKER_BOUNDS): Sticker {
  const box = stickerExtent({ ...sticker, size: 1 });
  const max = Math.min(STICKER_SIZE.max, 2 * Math.min(sticker.x - bounds.x, bounds.x + bounds.width - sticker.x) / box.width,
    2 * Math.min(sticker.y - bounds.y, bounds.y + bounds.height - sticker.y) / box.height);
  return { ...sticker, size: clamp(size, Math.min(STICKER_SIZE.min, max), max) };
}
export function stickerBox(sticker: Sticker) {
  const art = sticker.kind === 'photo' && sticker.photo ? { id: 'photo', name: '照片泡泡', url: sticker.photo, width: 44, height: 44 } : DECORATIONS.find(d => d.id === sticker.kind)!;
  const unit = art.id === 'bikini-bottom' ? 84 / art.width : 1;
  return { art, width: art.width * sticker.size * unit, height: art.height * sticker.size * unit };
}
export const normalizeRotation = (degrees: number) => ((degrees + 180) % 360 + 360) % 360 - 180;
export function stickerExtent(sticker: Sticker) {
  const { width, height } = stickerBox(sticker), radians = (sticker.rotation || 0) * Math.PI / 180;
  const cos = Math.abs(Math.cos(radians)), sin = Math.abs(Math.sin(radians));
  return { width: width * cos + height * sin, height: width * sin + height * cos };
}
export function clampSticker(sticker: Sticker, bounds = LEGACY_STICKER_BOUNDS): Sticker {
  const { width, height } = stickerExtent(sticker);
  return { ...sticker, x: clamp(sticker.x, bounds.x + width / 2, bounds.x + bounds.width - width / 2), y: clamp(sticker.y, bounds.y + height / 2, bounds.y + bounds.height - height / 2) };
}
export const rotateSticker = (sticker: Sticker, degrees: number, bounds = LEGACY_STICKER_BOUNDS) => clampSticker({ ...sticker, rotation: normalizeRotation(degrees) }, bounds);

export function addDecoration(draft: Draft, kind: string, photo?: string): Sticker {
  const item: Sticker = { id: uid(), kind, x: 360, y: 500, size: kind === 'photo' ? 4 : 3, ...(photo ? { photo } : {}) };
  const { width, height } = stickerBox(item);
  const occupied = [
    ...draft.blocks.reduce<{ x: number; y: number; width: number; height: number }[]>((all, b) => all.concat(visibleGlyphs(b, draft.bounds).map(g => ({ x: b.x + g.x, y: b.y + g.y, width: g.width, height: g.height }))), []),
    ...draft.stickers.map(s => { const box = stickerBox(s); return { x: s.x - box.width / 2, y: s.y - box.height / 2, width: box.width, height: box.height }; }),
  ];
  let best = { x: 360, y: 500 }, score = Infinity;
  for (const y of [350, 520, 690, 180, 820]) for (const x of [360, 160, 560]) {
    const candidate = clampSticker({ ...item, x, y }, draft.bounds);
    const left = candidate.x - width / 2, top = candidate.y - height / 2;
    const overlap = occupied.reduce((sum, r) => sum + Math.max(0, Math.min(left + width + 20, r.x + r.width) - Math.max(left - 20, r.x)) * Math.max(0, Math.min(top + height + 20, r.y + r.height) - Math.max(top - 20, r.y)), 0);
    if (overlap < score) { score = overlap; best = candidate; }
  }
  return clampSticker({ ...item, x: best.x, y: best.y }, draft.bounds);
}
export function parseDraft(value: string | null): Draft | null {
  if (!value) return null;
  try {
    const d = JSON.parse(value);
    if (!d || typeof d !== 'object') return null;
    const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
    if (d.version === 1) {
      if (typeof d.text !== 'string' || d.text.length > MAX_TEXT || ![3, 4, 5].includes(d.size) || !['airy', 'close'].includes(d.spacing) || !d.position || !finite(d.position.x) || !finite(d.position.y) || !Array.isArray(d.stickers)) return null;
      const b = createBlock(80, clamp(d.position.y / 800 * 900, 90, 650), d.text, (d.size - 1) as Size, d.spacing);
      const box = layoutText(b); b.x = clamp(d.position.x / 960 * 720 - box.width / 2, PAPER.padding, PAPER.width - PAPER.padding - box.width); b.y = clamp(b.y - box.height / 2, 80, PAPER.bottom - box.height);
      return parseDraft(JSON.stringify({ version: 2, blocks: d.text ? [b] : [], stickers: d.stickers.map((s: Sticker) => ({ ...s, x: s.x / 960 * 720, y: s.y / 800 * 900, size: clamp(s.size - 1, 2, 5) })) }));
    }
    if (d.version !== 2 || !Array.isArray(d.blocks) || d.blocks.length > MAX_BLOCKS || !Array.isArray(d.stickers) || d.stickers.length > MAX_STICKERS) return null;
    if (d.background !== undefined && !validBackground(d.background)) return null;
    if (d.bounds && (!finite(d.bounds.x) || !finite(d.bounds.y) || !finite(d.bounds.width) || !finite(d.bounds.height) || Math.abs(d.bounds.x) > 5000 || Math.abs(d.bounds.y) > 5000 || d.bounds.width < 100 || d.bounds.height < 100 || d.bounds.width * d.bounds.height > 6000000)) return null;
    if (d.props !== undefined && (!d.props || typeof d.props !== 'object' || Array.isArray(d.props) || PROP_KINDS.some(kind => {
      const p = d.props[kind]; return !p || !finite(p.x) || !finite(p.y) || !finite(p.size) || p.size < PROP_SIZE.min || p.size > PROP_SIZE.max || (p.rotation !== undefined && (!finite(p.rotation) || Math.abs(p.rotation) > 180));
    }))) return null;
    const ids = new Set<string>();
    const unique = (id: unknown) => { if (typeof id !== 'string' || !id || ids.has(id)) return false; ids.add(id); return true; };
    const textBounds = d.bounds || { x: PAPER.padding, y: 0, width: PAPER.width - PAPER.padding * 2, height: PAPER.bottom };
    for (const b of d.blocks) {
      if (!b || !unique(b.id) || !finite(b.x) || !finite(b.y) || b.x < textBounds.x - 1e-6 || b.x > textBounds.x + textBounds.width - 72 + 1e-6 || b.y < textBounds.y - 1e-6 || b.y > textBounds.y + textBounds.height + 1e-6 || !finite(b.width) || b.width < 100 - 1e-6 || b.width > Math.max(PAPER.width, textBounds.width) + 1e-6 || (!finite(b.size) || b.size < TEXT_SIZE.min || b.size > TEXT_SIZE.max) || !['airy', 'close'].includes(b.spacing) || !Array.isArray(b.letters) || b.letters.length > MAX_TEXT) return null;
      for (const l of b.letters) if (!l || !unique(l.id) || typeof l.char !== 'string' || Array.from(l.char).length !== 1 || (l.popped !== undefined && typeof l.popped !== 'boolean')) return null;
    }
    if (countLetters(d) > MAX_TOTAL) return null;
    for (const s of d.stickers) if (!s || !unique(s.id) || !(s.kind === 'photo' ? typeof s.photo === 'string' && s.photo.length <= 400000 && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(s.photo) : DECORATIONS.some(a => a.id === s.kind) && s.photo === undefined) || !finite(s.x) || !finite(s.y) || !finite(s.size) || s.size < STICKER_SIZE.min || s.size > STICKER_SIZE.max || (s.rotation !== undefined && (!finite(s.rotation) || Math.abs(s.rotation) > 180))) return null;
    if (d.stickers.reduce((n: number, s: Sticker) => n + (s.photo?.length || 0), 0) > MAX_PHOTO_DATA) return null;
    return { version: 2, blocks: d.blocks, stickers: d.stickers.map((s: Sticker) => clampSticker(s, d.bounds)), ...(d.bounds ? { bounds: d.bounds } : {}), ...(d.background ? { background: d.background } : {}),
      ...(d.props ? { props: { bottle: clampProp('bottle', d.props.bottle, d.bounds), wand: clampProp('wand', d.props.wand, d.bounds) } } : {}) };
  } catch { return null; }
}
