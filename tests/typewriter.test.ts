import { describe, expect, it } from 'vitest';
import { addDecoration, clampSticker, clone, createBlock, DECORATIONS, editBlock, editorText, GLYPHS, glyphFor, initialDraft, layoutText, moveBlock, PAPER, parseDraft, popLetter, stickerBox, unsupported, upper, visibleGlyphs } from '../src/typewriter/model';
import { caretAtPoint, nearestCaretAtPoint, textCaret } from '../src/typewriter/model';

const positions = (block: ReturnType<typeof createBlock>) => layoutText(block).glyphs.map(g => ({ id: g.id, x: g.x, y: g.y, width: g.width }));
describe('mobile typewriter document', () => {
  it('drags the caret to insertion boundaries across letters, Hanzi, whitespace and blank lines', () => {
    const layout = layoutText(createBlock(80, 100, 'AB你好\nC D\n\n'));
    for (const c of layout.carets) expect(nearestCaretAtPoint(layout, c.x, c.y + c.height / 2)).toBe(c.index);
    expect(nearestCaretAtPoint(layout, -100, 0)).toBe(0);
    expect(nearestCaretAtPoint(layout, 999, 999)).toBe(10);
  });
  it('places insertion points across spaces, blank lines, wrapping, and UTF-16 characters', () => {
    const empty = layoutText(createBlock(80, 100, ''));
    expect(textCaret(empty, 0)).toMatchObject({ index: 0, x: 0, y: 0 });
    const lines = layoutText(createBlock(80, 100, 'A \n\n你😀\n'));
    expect(textCaret(lines, 2).x).toBeGreaterThan(textCaret(lines, 1).x);
    expect(textCaret(lines, 3).y).toBeLessThan(textCaret(lines, 4).y);
    expect(textCaret(lines, 8)).toMatchObject({ index: 8, x: 0 });
    expect(textCaret(lines, 8).y).toBeGreaterThan(textCaret(lines, 7).y);
    for (const glyph of lines.glyphs) expect(caretAtPoint(lines, glyph.x + glyph.width / 2, glyph.y + glyph.height / 2)).toBe(glyph.index + glyph.char.length);
    const wrapped = layoutText({ ...createBlock(80, 100, '你好世界 ABC!'), width: 180 });
    for (const glyph of wrapped.glyphs) expect(textCaret(wrapped, glyph.index).y).toBeLessThanOrEqual(glyph.y);
    expect(new Set(wrapped.carets.map(c => c.y)).size).toBeGreaterThan(1);
  });
  it('keeps editable offsets correct after popping a supplementary character', () => {
    const b = createBlock(80, 100, 'A😀中B');
    const popped = popLetter({ ...initialDraft(), blocks: [b] }, b.id, b.letters[1].id).blocks[0];
    const layout = layoutText(popped), hanzi = layout.glyphs[2];
    expect(editorText(popped)).toBe('A 中B');
    expect(caretAtPoint(layout, hanzi.x + 5, hanzi.y + 5)).toBe(3);
    expect(textCaret(layout, editorText(popped).length).index).toBe(4);
  });
  it('keeps authored letters, accepts punctuation and covered Hanzi, and preserves missing characters', () => {
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789%&*@#') expect(GLYPHS[c]).toBeDefined();
    expect(upper('aZ\r\nb')).toBe('AZ\nB');
    expect(unsupported('love 2026\n你好!')).toEqual([]);
    expect(unsupported('你好😀𠮷')).toEqual(['😀', '𠮷']);
    expect(upper('ａｚＡ０１❤️')).toBe('AZA01❤');
    for (const c of '!"$\'()+,-./:;<=>?[\\]^_`{|}~、。…—·‘’“”「」『』【】《》〈〉¥€£×÷±°♥★！？，；：（）￥％＆＠＃＊') expect(glyphFor(c)).toBeDefined();
  });
  it('keeps punctuation padding and aligns mixed glyph baselines without enlarging dots', () => {
    const layout = layoutText(createBlock(80, 100, 'A.你好！', 3));
    const baselines = layout.glyphs.map(g => { const art = glyphFor(g.char)!;return g.y + (art.baseline ? art.baseline / art.height * g.height : g.height); });
    baselines.forEach(y => expect(y).toBeCloseTo(baselines[0]));
    const period = layout.glyphs[1];
    expect(period.height).toBeCloseTo(32 / 26 * 24 * 3);
    expect(period.width / period.height).toBeCloseTo(17 / 32);
    expect(layout.glyphs[2].file).toBe('hanzi:4f60');
    expect(unsupported('你好　世界')).toEqual([]);
  });
  it('wraps Chinese per character and keeps closing punctuation with preceding text', () => {
    const b = { ...createBlock(80, 100, '你好，世界！中文（泡泡）', 3), width: 315 };
    const layout = layoutText(b);
    const rows = Array.from({ length: layout.rows }, (_, row) => layout.glyphs.filter(g => g.row === row).map(g => g.char).join(''));
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) { expect(row).not.toMatch(/^[，！）]/); expect(row).not.toMatch(/[（]$/); }
    expect(layout.overflow).toBe(false);
    const popped = popLetter({ ...initialDraft(), blocks: [b] }, b.id, b.letters[2].id).blocks[0];
    expect(positions(popped)).toEqual(positions(b));
  });
  it('anchors independent text blocks and wraps without leaving the paper', () => {
    const a = createBlock(80, 100, 'HAPPY BIRTHDAY 2026', 2), b = createBlock(250, 450, 'LOVE');
    const before = clone(b), layout = layoutText(a);
    expect(a.x).toBe(80); expect(a.y).toBe(100);
    const word = layout.glyphs.filter(g => g.index >= 6 && g.index < 14);
    expect(new Set(word.map(g => g.row)).size).toBe(1);
    expect(layout.glyphs.map(g => g.char).join('')).toBe('HAPPYBIRTHDAY2026');
    for (const g of layout.glyphs) expect(a.x + g.x + g.width).toBeLessThanOrEqual(PAPER.width - PAPER.padding);
    expect(moveBlock(a, -100, 2000).y + layout.height).toBeLessThanOrEqual(PAPER.bottom);
    expect(b).toEqual(before);
  });
  it('preserves blank lines and warns about overflow without dropping letters', () => {
    expect(layoutText(createBlock(80, 100, 'A\n\nB')).glyphs.map(g => g.row)).toEqual([0, 2]);
    const layout = layoutText(createBlock(80, 100, 'W'.repeat(80), 4));
    expect(layout.glyphs).toHaveLength(80); expect(layout.overflow).toBe(true);
  });
  it('pops a letter without moving any surviving glyph, including word wrap', () => {
    for (const text of ['WILLIAM', 'HAPPY BIRTHDAY 2026', 'A\nB C']) {
      const b = createBlock(80, 100, text), original = positions(b);
      const draft = popLetter({ ...initialDraft(), blocks: [b] }, b.id, b.letters[1].id);
      expect(positions(draft.blocks[0])).toEqual(original);
      expect(visibleGlyphs(draft.blocks[0]).some(g => g.id === b.letters[1].id)).toBe(false);
      expect(b.letters[1].popped).toBeUndefined();
    }
  });
  it('editing an untouched popped slot keeps its original width and cannot resurrect it', () => {
    const b = createBlock(80, 100, 'WILLIAM');
    const popped = popLetter({ ...initialDraft(), blocks: [b] }, b.id, b.letters[0].id).blocks[0];
    expect(editorText(popped)).toBe(' ILLIAM');
    expect(editBlock(popped, editorText(popped))).toEqual(popped);
    const appended = editBlock(popped, ' ILLIAM 2026');
    expect(appended.letters[0]).toEqual(popped.letters[0]);
    expect(positions(appended).slice(0, 7)).toEqual(positions(popped));
    const replaced = editBlock(popped, 'WILLIAM');
    expect(replaced.letters[0].popped).toBeUndefined();
    expect(replaced.letters[0].id).not.toBe(b.letters[0].id);
    expect(replaced.letters.slice(1)).toEqual(b.letters.slice(1));
  });
  it('retains popped state across serialization and migrates a v1 draft', () => {
    const b = createBlock(80, 100, 'SEA');
    const draft = popLetter({ ...initialDraft(), blocks: [b] }, b.id, b.letters[1].id);
    expect(parseDraft(JSON.stringify(draft))).toEqual(draft);
    const legacy = { version: 1, text: 'HELLO', size: 4, spacing: 'airy', position: { x: 480, y: 350 }, stickers: [] };
    const migrated = parseDraft(JSON.stringify(legacy))!;
    expect(migrated.version).toBe(2); expect(editorText(migrated.blocks[0])).toBe('HELLO');
    expect(layoutText(migrated.blocks[0]).overflow).toBe(false);
  });
  it('rejects damaged records and duplicate identities', () => {
    for (const bad of ['{', 'null', '{}']) expect(parseDraft(bad)).toBeNull();
    const b = createBlock(80, 100, 'SEA');
    expect(parseDraft(JSON.stringify({ ...initialDraft(), blocks: [b, b] }))).toBeNull();
    expect(parseDraft(JSON.stringify({ ...initialDraft(), blocks: [{ ...b, x: null }] }))).toBeNull();
    expect(parseDraft(JSON.stringify({ ...initialDraft(), stickers: [{ id: 'bad', kind: 'missing', x: 10, y: 10, size: 4 }] }))).toBeNull();
  });
  it('places gallery artwork in a free spot and clamps all decoration sizes', () => {
    const draft = initialDraft(), first = addDecoration(draft, 'jellyfish');
    draft.stickers.push(first);
    const next = addDecoration(draft, 'jellyfish');
    expect([next.x, next.y]).not.toEqual([first.x, first.y]);
    for (const art of DECORATIONS) for (const size of [2, 5]) {
      const s = clampSticker({ id: 's', kind: art.id, x: -1000, y: 2000, size }), box = stickerBox(s);
      expect(s.x - box.width / 2).toBeGreaterThanOrEqual(PAPER.padding);
      expect(s.y + box.height / 2).toBeLessThanOrEqual(PAPER.bottom);
    }
  });
});

describe('direct sizing and local photos', () => {
  it('reflows from both sides without changing font size, and scales corner proportionally', async () => {
    const { resizeText } = await import('../src/typewriter/model');
    const original = createBlock(80, 100, '你好世界泡泡', 2.6);
    const right = resizeText(original, 'right', -250);
    expect(right.size).toBe(original.size); expect(right.x).toBe(original.x);
    expect(layoutText(right).rows).toBeGreaterThan(layoutText(original).rows);
    const left = resizeText(original, 'left', 120);
    expect(left.x + left.width).toBe(original.x + original.width);expect(left.size).toBe(original.size);
    const scaled = resizeText(original, 'scale', -96, -40);
    expect(scaled.size).toBeLessThan(original.size);
    expect(scaled.width / original.width).toBeCloseTo(scaled.size / original.size);
    expect([scaled.x, scaled.y]).toEqual([original.x, original.y]);
    expect(scaled.letters).toBe(original.letters);
    expect(parseDraft(JSON.stringify({ ...initialDraft(), blocks: [scaled] }))!.blocks[0]).toEqual(scaled);
  });
  it('caps growth at the available sea while preserving the center', async () => {
    const { resizeSticker } = await import('../src/typewriter/model');
    for (const kind of DECORATIONS.map(d => d.id)) {
      const original = clampSticker({ id: 'near-edge', kind, x: 70, y: 130, size: 2 });
      const grown = resizeSticker(original, 6), box = stickerBox(grown);
      expect([grown.x, grown.y]).toEqual([original.x, original.y]);
      expect(grown.x - box.width / 2).toBeGreaterThanOrEqual(PAPER.padding - .00001);
      expect(grown.y - box.height / 2).toBeGreaterThanOrEqual(70 - .00001);
    }
  });
  it('persists photo bubbles with normal editing state but rejects remote image references', () => {
    const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
    const d = initialDraft(), s = addDecoration(d, 'photo', photo);d.stickers.push(s);
    expect(stickerBox(s).art.url).toBe(photo);expect(stickerBox(s).width).toBe(stickerBox(s).height);
    expect(parseDraft(JSON.stringify(d))).toEqual(d);
    expect(parseDraft(JSON.stringify({ ...d, stickers: [{ ...s, photo: 'https://example.com/avatar.png' }] }))).toBeNull();
    expect(parseDraft(JSON.stringify({ ...d, stickers: [{ ...s, photo: 'data:image/svg+xml;base64,AAA' }] }))).toBeNull();
    expect(parseDraft(JSON.stringify({ ...d, stickers: [{ ...s, photo: undefined }] }))).toBeNull();
  });
});

describe('full-sea placement and rotation', () => {
  it('moves and resizes the two static props independently, preserving the transformed ring', async () => {
    const { DEFAULT_PROPS, getProp, setProp, clampProp, resizeProp, propBox, wandMouth, PROP_KINDS } = await import('../src/typewriter/model');
    const bounds = { x: -20, y: -250, width: 760, height: 1600 };
    const draft = { ...initialDraft(), bounds };
    expect(wandMouth(getProp(draft, 'wand'))).toEqual({ x: 422, y: 940 });
    for (const kind of PROP_KINDS) {
      const prop = { ...DEFAULT_PROPS[kind], x: 350, y: 500 };
      const grown = resizeProp(kind, prop, 1.8, bounds);
      expect(grown.size).toBe(1.8); expect([grown.x, grown.y]).toEqual([prop.x, prop.y]);
      const top = clampProp(kind, { ...grown, x: -10000, y: -10000 }, bounds), box = propBox(kind, top);
      expect(top.x - box.extentWidth / 2).toBeCloseTo(bounds.x);
      expect(top.y - box.extentHeight / 2).toBeCloseTo(bounds.y);
      const bottom = clampProp(kind, { ...grown, x: 10000, y: 10000 }, bounds);
      expect(bottom.y + box.extentHeight / 2).toBeCloseTo(bounds.y + bounds.height);
      const changed = setProp(draft, kind, grown);
      expect(getProp(changed, kind === 'wand' ? 'bottle' : 'wand')).toEqual(DEFAULT_PROPS[kind === 'wand' ? 'bottle' : 'wand']);
      expect(parseDraft(JSON.stringify(changed))).toEqual(changed);
    }
    const origin = wandMouth(DEFAULT_PROPS.wand);
    expect(wandMouth({ ...DEFAULT_PROPS.wand, x: DEFAULT_PROPS.wand.x + 100, y: DEFAULT_PROPS.wand.y - 300 })).toEqual({ x: origin.x + 100, y: origin.y - 300 });
    const bigger = wandMouth({ ...DEFAULT_PROPS.wand, size: 2 });
    expect(bigger.x - DEFAULT_PROPS.wand.x).toBeCloseTo((origin.x - DEFAULT_PROPS.wand.x) * 2);
    expect(bigger.y - DEFAULT_PROPS.wand.y).toBeCloseTo((origin.y - DEFAULT_PROPS.wand.y) * 2);
  });
  it('keeps legacy drafts unchanged and rejects broken prop records', async () => {
    const { DEFAULT_PROPS } = await import('../src/typewriter/model');
    expect(parseDraft(JSON.stringify(initialDraft()))).not.toHaveProperty('props');
    for (const props of [null, [], {}, { ...DEFAULT_PROPS, wand: { x: 200, y: 300, size: 0 } }, { ...DEFAULT_PROPS, bottle: { x: null, y: 300, size: 1 } }]) {
      expect(parseDraft(JSON.stringify({ ...initialDraft(), props }))).toBeNull();
    }
  });
  it('rotates props around their centers, preserves angles on resize and clamps rotated edges', async () => {
    const { DEFAULT_PROPS, rotateProp, resizeProp, clampProp, propBox, PROP_KINDS, setProp } = await import('../src/typewriter/model');
    const bounds = { x: -20, y: -250, width: 760, height: 1600 };
    for (const kind of PROP_KINDS) {
      const prop = { ...DEFAULT_PROPS[kind], x: 350, y: 500, size: 1.2 }, box = propBox(kind, { ...prop, rotation: 0 });
      const turned = rotateProp(kind, prop, 450, bounds), extent = propBox(kind, turned);
      expect(turned).toEqual({ ...prop, rotation: 90 });
      expect(extent.extentWidth).toBeCloseTo(box.height); expect(extent.extentHeight).toBeCloseTo(box.width);
      expect(resizeProp(kind, turned, 1.8, bounds)).toEqual({ ...turned, size: 1.8 });
      for (const rotation of [-180, -137, -90, 0, 45, 90, 179]) {
        const edge = clampProp(kind, { ...prop, x: -10000, y: 10000, rotation }, bounds), e = propBox(kind, edge);
        expect(edge.rotation).toBe(rotation);
        expect(edge.x - e.extentWidth / 2).toBeCloseTo(bounds.x);
        expect(edge.y + e.extentHeight / 2).toBeCloseTo(bounds.y + bounds.height);
        const changed = setProp({ ...initialDraft(), bounds }, kind, edge);
        expect(parseDraft(JSON.stringify(changed))).toEqual(changed);
      }
    }
  });
  it('uses the actual wand angle for the emission point, including explicit zero in old drafts', async () => {
    const { DEFAULT_PROPS, propRotation, wandMouth } = await import('../src/typewriter/model');
    const prop = { x: 350, y: 500, size: 2 };
    for (const [rotation, x, y] of [[0,350,392],[90,458,500],[-90,242,500],[180,350,608]]) {
      const mouth = wandMouth({ ...prop, rotation });
      expect(mouth.x).toBeCloseTo(x); expect(mouth.y).toBeCloseTo(y);
    }
    expect(propRotation('wand', DEFAULT_PROPS.wand)).toBe(6);
    expect(propRotation('wand', { ...prop, rotation: 0 })).toBe(0);
    const old = { ...initialDraft(), props: DEFAULT_PROPS };
    expect(parseDraft(JSON.stringify(old))).toEqual(old);
    for (const rotation of [null, '90', 181, -181]) {
      expect(parseDraft(JSON.stringify({ ...old, props: { ...DEFAULT_PROPS, wand: { ...prop, rotation } } }))).toBeNull();
    }
  });
  it('creates, reflows, moves and reloads text across the full sea, including negative coordinates', async () => {
    const { resizeText } = await import('../src/typewriter/model');
    const bounds = { x: -20, y: -250, width: 760, height: 1600 };
    const top = createBlock(-20, -250, '你好泡泡', 3, 'airy', bounds);
    expect([top.x, top.y]).toEqual([-20, -250]);
    const bottom = moveBlock(top, 500, 2000, bounds);
    expect(bottom.y + layoutText(bottom, bounds).height).toBeCloseTo(1350);
    const wrapped = resizeText(bottom, 'right', -200, 0, bounds);
    expect(layoutText(wrapped, bounds).rows).toBeGreaterThan(layoutText(bottom, bounds).rows);
    expect(layoutText(wrapped, bounds).overflow).toBe(false);
    expect(wrapped.y + layoutText(wrapped, bounds).height).toBeCloseTo(1350);
    const grownText = editBlock(wrapped, '你好泡泡\n让文字飘满整片海');
    const placed = moveBlock(grownText, grownText.x, grownText.y, bounds);
    expect(layoutText(placed, bounds).overflow).toBe(false);
    const d = { ...initialDraft(), bounds, blocks: [top, { ...placed, id: 'bottom', letters: placed.letters.map(l => ({ ...l, id: `bottom-${l.id}` })) }] };
    expect(parseDraft(JSON.stringify(d))).toEqual(d);
    expect(parseDraft(JSON.stringify({ ...d, blocks: [{ ...top, y: -251 }] }))).toBeNull();
  });
  it('preserves rotated extents through undo snapshots and draft reload', async () => {
    const { rotateSticker, stickerExtent } = await import('../src/typewriter/model');
    const bounds = { x: -20, y: -250, width: 760, height: 1600 };
    const d = { ...initialDraft(), bounds }, original = addDecoration(d, 'bikini-bottom');
    const turned = rotateSticker(original, 90, bounds), normal = stickerBox(original), extent = stickerExtent(turned);
    expect(extent.width).toBeCloseTo(normal.height);expect(extent.height).toBeCloseTo(normal.width);
    expect([turned.x, turned.y]).toEqual([original.x, original.y]);
    const top = clampSticker({ ...turned, y: -1000 }, bounds), bottom = clampSticker({ ...turned, y: 5000 }, bounds);
    expect(top.y - extent.height / 2).toBeCloseTo(bounds.y);
    expect(bottom.y + extent.height / 2).toBeCloseTo(bounds.y + bounds.height);
    d.stickers.push(top,bottom);bottom.id='second';
    expect(parseDraft(JSON.stringify(d))).toEqual(d);
    expect(original.rotation).toBeUndefined();
  });
  it('rejects invalid rotation and canvas metadata without modifying old drafts', () => {
    const s=addDecoration(initialDraft(),'jellyfish');
    for (const rotation of ['90',null,181]) expect(parseDraft(JSON.stringify({...initialDraft(),stickers:[{...s,rotation}]}))).toBeNull();
    for (const bounds of [{x:0,y:0,width:0,height:100},{x:0,y:0,width:99999,height:99999}]) expect(parseDraft(JSON.stringify({...initialDraft(),bounds}))).toBeNull();
    const d={...initialDraft(),stickers:[s]};expect(parseDraft(JSON.stringify(d))).toEqual(d);
  });
});
