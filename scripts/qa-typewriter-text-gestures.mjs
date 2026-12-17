import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.TYPEWRITER_URL || 'http://127.0.0.1:4177/';
const key = 'bubble-typewriter.draft.v2', out = new URL('../qa-output/typewriter-text-gestures/', import.meta.url).pathname;
const browser = await chromium.launch(), report = [];
const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1, `${message}: ${a} != ${b}`);
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const draft = async p => { await p.waitForTimeout(350); return p.evaluate(key => JSON.parse(localStorage.getItem(key)), key); };
const center = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
async function drag(p, from, to, mode, cancel = false) {
  if (mode === 'mouse') {
    await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move(to.x, to.y, { steps: 10 }); await p.mouse.up();
  } else {
    const c = await p.context().newCDPSession(p);
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...from, id: 1 }] });
    for (let i = 1; i <= 10; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * i / 10, y: from.y + (to.y - from.y) * i / 10, id: 1 }] });
    await c.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] }); await c.detach();
  }
}
async function tap(p, selector) { const r = await p.locator(selector).boundingBox(); await p.touchscreen.tap(...Object.values(center(r))); }
async function cursor(p) { return p.locator('textarea').evaluate(n => ({ start: n.selectionStart, end: n.selectionEnd, focused: n === document.activeElement, value: n.value })); }
try {
  await mkdir(out, { recursive: true });
  for (const width of [320, 390, 430]) for (const mode of ['touch', 'mouse']) {
    const p = await browser.newPage({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true }), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(({ width, key }) => {
      localStorage.setItem(key, JSON.stringify({ version: 2, bounds: { x: 0, y: 0, width: 720, height: 844 * 720 / width },
        blocks: [{ id: 'text', x: 80, y: 700, width: 420, size: 3, spacing: 'airy', letters: Array.from('AB你好\nC D\n').map((char, i) => ({ id: `c${i}`, char })) }], stickers: [] }));
      const v = new EventTarget(); Object.assign(v, { height: 844, offsetTop: 0, width, scale: 1 });
      Object.defineProperty(window, 'visualViewport', { value: v }); window.keyboardHeight = height => { v.height = height; v.dispatchEvent(new Event('resize')); };
      window.gestureTrace = [];
      for (const name of ['pointerdown','pointerup','gotpointercapture','lostpointercapture','click']) document.addEventListener(name, e => {
        gestureTrace.push([name, e.target.className, e.clientX, e.clientY]); if (gestureTrace.length > 20) gestureTrace.shift();
      }, true);
    }, { width, key });
    await p.goto(base); await p.waitForSelector('[data-ready=true][data-hanzi-ready=true]'); await p.emulateMedia({ reducedMotion: 'reduce' });
    const original = await draft(p), field = p.locator('textarea'), scale = await p.locator('.tw-stage').evaluate(n => Number(n.dataset.scale));
    // Text body remains draggable, with no accidental keyboard or resizing.
    let from = center(await p.locator('[data-glyph="B"]').boundingBox());
    await drag(p, from, { x: from.x + 25, y: from.y - 35 }, mode);
    let moved = await draft(p);
    near(moved.blocks[0].x, original.blocks[0].x + 25 / scale, 'body moves x');
    near(moved.blocks[0].y, original.blocks[0].y - 35 / scale, 'body moves y');
    assert.equal(moved.blocks[0].size, original.blocks[0].size); assert.equal((await cursor(p)).focused, false);
    await btn(p, '撤销').click();
    // Drag the actual dashed outline, not a letter or a resize button.
    await tap(p, '[data-glyph="B"]'); await field.blur();
    let box = await p.locator('[data-block]').boundingBox(); from = { x: box.x - 3, y: box.y + box.height / 2 };
    await drag(p, from, { x: from.x + 20, y: from.y - 25 }, mode);
    moved = await draft(p); near(moved.blocks[0].x, original.blocks[0].x + 20 / scale, 'outline moves x');
    near(moved.blocks[0].y, original.blocks[0].y - 25 / scale, 'outline moves y');
    assert.equal((await cursor(p)).focused, false); await btn(p, '撤销').click();
    // The corner button overlaps the first glyph after selection. Starting
    // a drag in that glyph must move the block instead of changing its width.
    await tap(p, '[data-glyph="B"]'); await field.blur();
    from = center(await p.locator('[data-glyph="A"]').boundingBox());
    await drag(p, from, { x: from.x + 20, y: from.y - 25 }, mode);
    moved = await draft(p); near(moved.blocks[0].x, original.blocks[0].x + 20 / scale, 'overlapped first glyph moves x');
    near(moved.blocks[0].y, original.blocks[0].y - 25 / scale, 'overlapped first glyph moves y');
    assert.equal(moved.blocks[0].width, original.blocks[0].width); assert.equal(moved.blocks[0].size, original.blocks[0].size);
    assert.equal((await cursor(p)).focused, false); await btn(p, '撤销').click();
    // Closing the keyboard while dragging must preserve the finger's anchor.
    await tap(p, '[data-glyph="D"]'); await p.evaluate(() => keyboardHeight(440)); await p.waitForTimeout(70);
    box = await p.locator('[data-block]').boundingBox(); from = center(await p.locator('[data-glyph="B"]').boundingBox());
    await drag(p, from, { x: from.x + 20, y: from.y - 20 }, mode);
    const after = await p.locator('[data-block]').boundingBox(); near(after.x, box.x + 20, 'typing drag follows finger x'); near(after.y, box.y - 20, 'typing drag follows finger y');
    assert.equal((await cursor(p)).focused, false); near(await p.locator('.tw-stage').evaluate(n => Number(n.dataset.scale)), scale, 'keyboard drag keeps scale');
    await p.evaluate(() => keyboardHeight(844)); await btn(p, '撤销').click();
    // Move the line itself, then the new grip, without moving the text block.
    await tap(p, '[data-glyph="A"]'); const beforeCaret = await draft(p);
    assert.equal((await cursor(p)).focused, true, JSON.stringify(await p.evaluate(() => gestureTrace)));
    let line = await p.locator('.tw-caret').boundingBox(); box = await p.locator('[data-block]').boundingBox(); from = center(line);
    await drag(p, from, { x: box.x + 1, y: from.y }, mode);
    assert.equal((await cursor(p)).start, 0); assert.equal((await cursor(p)).focused, true);
    assert.deepEqual(await draft(p), beforeCaret, 'cursor drag is not an artwork edit');
    await p.keyboard.insertText('X'); assert.equal((await cursor(p)).value, 'XAB你好\nC D\n');
    const beforeGrip = await draft(p); line = await p.locator('.tw-caret').boundingBox();
    const target = await p.locator('[data-glyph="D"]').boundingBox(); from = center(await btn(p, '拖动文字光标').boundingBox());
    await drag(p, from, { x: from.x + target.x - 2 - line.x, y: from.y + target.y + target.height / 2 - (line.y + line.height / 2) }, mode);
    assert.equal((await cursor(p)).start, 8, 'grip moves to a later line before D'); assert.equal((await cursor(p)).focused, true);
    assert.deepEqual(await draft(p), beforeGrip);
    await p.keyboard.insertText('海'); assert.equal((await cursor(p)).value, 'XAB你好\nC 海D\n');
    // Cancelled cursor movement and IME composition do not lose user input.
    if (mode === 'touch') {
      const index = (await cursor(p)).start; from = center(await btn(p, '拖动文字光标').boundingBox());
      await drag(p, from, { x: from.x - 50, y: from.y - 50 }, mode, true); assert.equal((await cursor(p)).start, index);
    }
    await field.dispatchEvent('compositionstart'); await field.fill('中文候选'); from = center(await btn(p, '拖动文字光标').boundingBox());
    await drag(p, from, { x: from.x + 20, y: from.y - 20 }, mode); assert.equal((await cursor(p)).value, '中文候选');
    await field.dispatchEvent('compositionend', { data: '中文候选' }); assert.equal(await p.locator('[data-glyph]').count(), 4);
    await p.evaluate(() => keyboardHeight(440)); await p.waitForTimeout(70);
    const grip = await btn(p, '拖动文字光标').boundingBox(); assert.ok(grip.y >= 60 && grip.y + grip.height <= 440, 'entire grip stays above keyboard');
    if (width === 390 && mode === 'touch') await p.screenshot({ path: `${out}390-editing.png`, clip: { x: 0, y: 0, width, height: 440 } });
    await p.evaluate(() => keyboardHeight(844)); assert.deepEqual(errors, []);
    report.push({ width, mode, bodyDrag: true, borderDrag: true, overlappingFirstGlyphDrag: true, typingDragAnchor: true, caretLineDrag: true, multilineCaretGrip: true, insertion: true, ime: true });
    console.log(`PASS text gestures ${width}px ${mode}`); await p.close();
  }
  await writeFile(`${out}checks.json`, JSON.stringify({ scope: 'Development regression, not real mobile WebView acceptance', cases: report }, null, 2) + '\n');
} finally { await browser.close(); }
