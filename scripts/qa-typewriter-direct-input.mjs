import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { finishText } from './qa-typewriter-helpers.mjs';
const browser = await chromium.launch({ executablePath: process.env.BUBBLE_CHROMIUM || chromium.executablePath() });
const base = process.env.TYPEWRITER_URL || 'http://127.0.0.1:4177/';
const out = new URL('../qa-output/typewriter-direct-input/', import.meta.url).pathname;
const key = 'bubble-typewriter.draft.v2', report = [];
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const read = async p => { await p.waitForTimeout(350); return p.evaluate(k => JSON.parse(localStorage.getItem(k)), key); };
async function tap(p, node) { const b = await node.boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); }
async function boot(width, setup) {
  const p = await browser.newPage({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errors = []; p.on('pageerror', e => errors.push(e.message)); p.errors = errors;
  await p.addInitScript(() => {
    const v = new EventTarget(); Object.assign(v, { height: 844, offsetTop: 0, width: innerWidth, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: v, configurable: true });
    window.keyboardHeight = height => { v.height = height; v.dispatchEvent(new Event('resize')); };
  });
  if (setup) await p.addInitScript(setup);
  // Test editing on a returning visitor's blank canvas. First visits have a sample message.
  await p.addInitScript(() => localStorage.setItem('bubble-typewriter.welcome.v1', 'true'));
  await p.goto(base); await p.waitForSelector('[data-ready=true][data-hanzi-ready=true]');
  await p.emulateMedia({ reducedMotion: 'reduce' }); return p;
}
try {
  await mkdir(out, { recursive: true });
  for (const width of [320, 390, 430]) {
    const p = await boot(width), field = p.getByLabel('这一段文字', { exact: true });
    await p.touchscreen.tap(55, 200);
    assert.equal(await field.evaluate(n => n === document.activeElement), true);
    assert.equal(await field.evaluate(n => getComputedStyle(n).opacity), '0');
    assert.equal(await p.locator('.tw-editor-dock,.tw-editor-actions').count(), 0);
    await p.keyboard.type('ABC');
    assert.equal(await p.locator('[data-glyph]').count(), 3);
    await tap(p, p.locator('[data-glyph="B"]'));
    assert.equal(await field.evaluate(n => n.selectionStart), 2);
    await p.keyboard.type('Z'); assert.equal(await field.inputValue(), 'ABZC');
    await p.keyboard.press('Backspace'); assert.equal(await field.inputValue(), 'ABC');
    await field.fill('A你好B'); await tap(p, p.locator('[data-glyph="你"]'));
    await p.keyboard.insertText('海'); assert.equal(await field.inputValue(), 'A你海好B');
    await p.keyboard.press('Backspace'); assert.equal(await field.inputValue(), 'A你好B');
    await field.press('Control+End'); await p.keyboard.press('Enter');
    assert.equal(await field.inputValue(), 'A你好B\n');
    const last = await p.locator('.tw-caret').boundingBox(), glyph = await p.locator('[data-glyph="B"]').boundingBox();
    assert.ok(last.y > glyph.y, 'caret moves onto empty line after Enter');
    await field.fill('A'); await field.dispatchEvent('compositionstart'); await field.fill('A中文');
    assert.equal(await p.locator('[data-glyph]').count(), 1, 'unconfirmed IME stays out of art');
    await tap(p, p.locator('[data-glyph="A"]'));
    assert.equal(await field.inputValue(), 'A中文'); assert.equal(await field.evaluate(n => n === document.activeElement), true);
    await field.dispatchEvent('compositionend', { data: '中文' });
    assert.equal(await p.locator('[data-glyph]').count(), 3);
    await finishText(p); assert.equal(await p.locator('[data-block]').count(), 1);
    assert.equal(await field.evaluate(n => n === document.activeElement), false);
    await p.touchscreen.tap(width - 15, 470); assert.equal(await p.locator('[data-block]').count(), 2);
    await finishText(p); assert.equal(await p.locator('[data-block]').count(), 1, 'empty next paragraph is removed');
    await tap(p, p.locator('[data-glyph="文"]')); await field.dispatchEvent('compositionstart'); await field.fill('泡泡');
    await finishText(p); assert.equal(await p.locator('[data-glyph]').count(), 2, 'finishing does not lose final IME text');
    await tap(p, p.locator('[data-glyph]').last());
    await field.dispatchEvent('compositionstart'); await field.fill('nihao'); await finishText(p);
    await field.evaluate(n => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(n, '你好');
      n.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '你好' }));
    });
    assert.equal(await p.locator('[data-glyph]').evaluateAll(ns => ns.map(n => n.dataset.glyph).join('')), '你好', 'late IME candidate replaces fallback after blur');
    assert.equal(await p.locator('.is-editing').count(), 0, 'late IME never reopens keyboard');
    await btn(p, '撤销').click();
    assert.equal(await p.locator('[data-glyph]').evaluateAll(ns => ns.map(n => n.dataset.glyph).join('')), '泡泡', 'undo skips temporary IME fallback');
    await btn(p, '重做').click();
    await tap(p, p.locator('[data-glyph]').last());
    const before = await read(p), initialTop = await p.locator('.tw-stage').evaluate(n => n.style.top);
    await p.evaluate(() => keyboardHeight(230)); await p.waitForTimeout(100);
    const caret = await p.locator('.tw-caret').boundingBox();
    assert.ok(caret.y >= 65 && caret.y + caret.height <= 230, 'caret visible above keyboard');
    assert.deepEqual(await read(p), before, 'keyboard only moves camera, not the document');
    await p.screenshot({ path: `${out}${width}-typing.png`, clip: { x: 0, y: 0, width, height: 230 } });
    await p.evaluate(() => keyboardHeight(844)); await p.waitForTimeout(100);
    assert.equal(await p.locator('.is-editing').count(), 0, 'system keyboard dismissal finishes editing');
    assert.deepEqual(await read(p), before);
    assert.equal(await p.locator('.tw-stage').evaluate(n => n.style.top), initialTop);
    await p.screenshot({ path: `${out}${width}-sea.png` });
    assert.deepEqual(p.errors, []); report.push({ width, directTyping: true, insertion: true, ime: true, blankTap: true, keyboard: true }); await p.close();
    console.log(`PASS direct typing ${width}px`);
  }
  for (const failure of ['corrupt', 'read', 'write']) {
    const p = await boot(390, { content: `
      window.failWrites=true; window.draftWrites=0;
      const originalSet=Storage.prototype.setItem;
      ${failure === 'corrupt' ? `localStorage.setItem('${key}','{');` : ''}
      ${failure === 'read' ? `Storage.prototype.getItem=function(k){if(k==='${key}')throw Error('unavailable');return null;};` : ''}
      Storage.prototype.setItem=function(k,v){if(k==='${key}'){window.draftWrites++;${failure === 'write' ? "if(window.failWrites)throw Error('quota');" : ''}}return originalSet.call(this,k,v);};
    ` });
    await p.touchscreen.tap(55, 200); await p.locator('textarea').fill('SEA'); await finishText(p);
    await p.locator('.tw-toast').waitFor();
    assert.match(await p.locator('.tw-toast').textContent(), /草稿/);
    assert.equal(await btn(p, '查看草稿异常').count(), 0);
    assert.equal(await btn(p, '保存').isEnabled(), true);
    if (failure === 'write') {
      await p.evaluate(() => { window.failWrites = false; }); await btn(p, '重试').click();
      await p.locator('.tw-toast').waitFor({ state: 'detached' });
      assert.equal((await read(p)).blocks[0].letters.map(l => l.char).join(''), 'SEA');
    } else {
      await p.waitForTimeout(3200); assert.equal(await p.locator('.tw-toast').count(), 0);
      assert.equal(await p.evaluate(() => window.draftWrites), 0, 'unread draft is never overwritten');
      if (failure === 'corrupt') assert.equal(await p.evaluate(k => localStorage.getItem(k), key), '{');
    }
    assert.deepEqual(p.errors, []); await p.close(); report.push({ failure, noticeCleared: true, retainedDot: false, readProtected: true }); console.log(`PASS ${failure} notice`);
  }
  await writeFile(`${out}checks.json`, JSON.stringify(report, null, 2) + '\n');
} finally { await browser.close(); }
