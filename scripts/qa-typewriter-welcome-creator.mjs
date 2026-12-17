import { finishText } from './qa-typewriter-helpers.mjs';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const base = process.env.TYPEWRITER_URL || 'http://127.0.0.1:4177/';
const out = new URL('../qa-output/typewriter-welcome-creator/', import.meta.url).pathname;
const key = 'bubble-typewriter.draft.v2', report = [];
const browser = await chromium.launch({ executablePath: process.env.BUBBLE_CHROMIUM || chromium.executablePath() });
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const snap = async p => { await p.waitForTimeout(350); return p.evaluate(k => JSON.parse(localStorage.getItem(k)), key); };
async function boot(width = 390, native, height = 844) {
  const p = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const errors = [], external = [], missing = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('response', r => { if (r.status() >= 400) missing.push(r.url()); });
  await p.route('**/*', r => { if (new URL(r.request().url()).origin !== new URL(base).origin) { external.push(r.request().url()); return r.abort(); } return r.continue(); });
  if (native) await p.addInitScript(config => {
    window.__followCalls = []; window.__statusCalls = 0;
    const buildVersion = config.version ?? 9510000;
    window.xhs = { launchOptions: config.asyncVersion ? {} : { miniToolEnv: { buildVersion } }, miniTool: {
      getLaunchOptions: async () => ({ miniToolEnv: { buildVersion } }),
      getStorage: async ({ key }) => ({ data: localStorage.getItem('native:' + key) }),
      setStorage: async ({ key, data }) => { localStorage.setItem('native:' + key, data); return {}; },
      getFollowStatus: async () => {
        window.__statusCalls++;
        if (config.statusDelay) await new Promise(resolve => setTimeout(resolve, config.statusDelay));
        if (config.queryReject) throw { errCode: 10002 };
        return { follow_status: config.status ?? 0 };
      },
      followAuthor: async (...args) => {
        window.__followCalls.push(args);
        if (config.followDelay) await new Promise(resolve => setTimeout(resolve, config.followDelay));
        if (config.error) throw { errCode: config.error };
        return { follow_status: config.result ?? 1 };
      },
    } };
    if (config.missing) delete window.xhs.miniTool.followAuthor;
  }, native);
  await p.goto(base); await p.waitForSelector('[data-ready=true][data-hanzi-ready=true]'); await p.emulateMedia({ reducedMotion: 'reduce' });
  p.verify = () => { assert.deepEqual(errors, []); assert.deepEqual(external, []); assert.deepEqual(missing, []); };
  return p;
}
await mkdir(out, { recursive: true });
try {
  for (const width of [320, 390, 430]) {
    const p = await boot(width); await p.waitForSelector('[data-block]');
    assert.equal(await p.locator('[data-block]').count(), 1); assert.equal(await p.locator('[data-sticker]').count(), 2); assert.equal(await p.locator('[data-flight]').count(), 14);
    await p.waitForFunction(() => document.querySelector('.tw-brand .tw-creator-avatar img')?.complete);
    const brand = await btn(p, '关于泡泡打字机与创作者').boundingBox(), nav = await p.getByRole('navigation', { name: '作品操作' }).boundingBox();
    assert.ok(brand.x + brand.width <= nav.x, 'header fits the phone');
    await p.screenshot({ path: `${out}${width}-welcome.png` });
    await btn(p, '关于泡泡打字机与创作者').click(); const card = p.getByRole('dialog', { name: '这片泡泡的创作者' }); await card.waitFor();
    assert.equal(await btn(p, '关注创作者').isDisabled(), true); assert.equal(await card.locator('.tw-creator-notice').count(), 0);
    await p.screenshot({ path: `${out}${width}-creator.png` });
    await p.keyboard.press('Tab'); assert.equal(await btn(p, '关闭创作者信息').evaluate(n => n === document.activeElement), true, 'modal traps keyboard focus');
    await btn(p, '关闭创作者信息').click(); await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '关于泡泡打字机与创作者');
    assert.equal(await snap(p), null, 'opening the author card creates no draft');
    await p.locator('[data-glyph=H]').tap();
    const input = p.getByLabel('这一段文字', { exact: true }); assert.equal(await input.evaluate(n => n === document.activeElement), true, 'first tap synchronously focuses the IME');
    await input.fill('你好泡泡'); await finishText(p); const draft = await snap(p);
    assert.equal(await p.locator('.tw-welcome').count(), 0); assert.equal(draft.blocks.length, 1); assert.equal(draft.stickers.length, 2);
    await btn(p, '关于泡泡打字机与创作者').click(); await p.keyboard.press('Control+z'); assert.deepEqual(await snap(p), draft, 'author dialog does not undo the scene');
    await p.keyboard.press('Escape'); await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '关于泡泡打字机与创作者');
    assert.deepEqual(await snap(p), draft); await p.reload(); await p.waitForSelector('[data-ready=true]'); assert.equal(await p.locator('.tw-welcome').count(), 0);
    await btn(p, '一键清空').click(); assert.equal(await p.locator('[data-block],[data-sticker],.tw-welcome').count(), 0);
    await snap(p); await p.reload(); await p.waitForSelector('[data-ready=true]');
    assert.equal(await p.locator('[data-block],[data-sticker],.tw-welcome').count(), 0);
    p.verify(); report.push({ width, passed: true, firstTapFocus: true, draftUnchanged: true, clearAndReload: true, modalFocus: true, offline: true }); await p.close(); console.log(`PASS welcome / creator ${width}px`);
  }
  for (const config of [
    { label: 'follow', followDelay: 150 }, { label: 'already', status: 1 }, { label: 'self', status: 2 },
    { label: 'cancel', error: 20002 }, { label: 'rate-limit', error: 15404 }, { label: 'failure', result: -1 },
    { label: 'query-failure', queryReject: true }, { label: 'old-client', version: 9509000 }, { label: 'missing-api', missing: true },
    { label: 'async-version', asyncVersion: true }, { label: 'query-race', statusDelay: 700 },
  ]) {
    const p = await boot(390, config); await btn(p, '关于泡泡打字机与创作者').click();
    await p.waitForSelector('.tw-creator-follow[aria-busy=false]');
    assert.equal(await p.evaluate(() => window.__followCalls.length), 0, 'opening the card never follows automatically');
    const follow = p.locator('.tw-creator-follow');
    if (config.status === 1 || config.status === 2) {
      await p.waitForFunction(() => document.querySelector('.tw-creator-follow')?.disabled);
      assert.equal((await follow.textContent()).trim(), config.status === 1 ? '已关注' : '这是你的账号');
    } else if (config.version || config.missing) {
      assert.equal(await follow.isDisabled(), true); assert.equal(await p.evaluate(() => window.__statusCalls), 0);
    } else {
      await follow.click(); if (config.followDelay) await follow.dispatchEvent('click');
      await p.waitForFunction(() => !document.querySelector('.tw-creator-follow')?.textContent.includes('正在关注'));
      assert.deepEqual(await p.evaluate(() => window.__followCalls), [[]], 'one explicit call, with no account ID');
      if (config.error || config.result === -1) {
        assert.equal((await follow.textContent()).trim(), '关注创作者'); assert.equal(await follow.isEnabled(), true);
        if (config.error === 20002) assert.equal(await p.locator('.tw-creator-notice').count(), 0);
        else assert.match(await p.locator('.tw-creator-notice').textContent(), config.error === 15404 ? /次数已用完/ : /没能完成关注/);
      } else {
        if (config.statusDelay) await p.waitForTimeout(config.statusDelay + 100);
        assert.equal((await follow.textContent()).trim(), '已关注'); assert.equal(await follow.isDisabled(), true);
        if (config.label === 'follow') await p.screenshot({ path: `${out}native-followed.png` });
      }
    }
    await btn(p, '关闭创作者信息').click();
    if (config.label === 'follow') {
      await p.locator('[data-glyph=H]').tap(); await p.getByLabel('这一段文字', { exact: true }).fill('海'); await finishText(p); await p.waitForTimeout(350);
      assert.equal(await p.evaluate(k => JSON.parse(localStorage.getItem('native:' + k)).blocks[0].letters.map(l => l.char).join(''), key), '海', 'edited starter uses native storage');
      await p.reload(); await p.waitForSelector('[data-ready=true]'); assert.equal(await p.locator('.tw-welcome').count(), 0);
    }
    p.verify(); report.push({ native: config.label, passed: true }); await p.close(); console.log(`PASS native ${config.label}`);
  }
  const short = await boot(667, undefined, 375); await short.waitForSelector('[data-block]');
  await btn(short, '关于泡泡打字机与创作者').click();
  const r = await short.getByRole('dialog').boundingBox(); assert.ok(r.y >= 0 && r.y + r.height <= 375);
  await short.screenshot({ path: `${out}landscape-creator.png` }); short.verify(); await short.close();
  report.push({ landscape: true, passed: true });
  await writeFile(`${out}checks.json`, JSON.stringify(report, null, 2) + '\n');
} finally { await browser.close(); }
