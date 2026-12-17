import { finishText } from './qa-typewriter-helpers.mjs';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
const base = process.env.TYPEWRITER_URL || 'http://127.0.0.1:4177/';
const out = new URL('../qa-output/typewriter-photo-resize/', import.meta.url).pathname;
const key = 'bubble-typewriter.draft.v2';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.BUBBLE_CHROMIUM || chromium.executablePath() });
const report = [], photoSources = [];
const button = (p, name) => p.getByRole('button', { name, exact: true });
const snapshot = async p => { await p.waitForTimeout(350); return p.evaluate(key => JSON.parse(localStorage.getItem(key)), key); };
async function drag(p, node, dx, dy) {
  const r = await node.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 8, y: y + dy * i / 8, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach();
}
async function pinch(p, node, ratio) {
  const r = await node.boundingBox(), cx = r.x + r.width / 2, cy = r.y + r.height / 2, radius = Math.min(18, r.width / 4);
  const points = factor => [{ x: cx - radius * factor, y: cy, id: 1 }, { x: cx + radius * factor, y: cy, id: 2 }];
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(1) });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(1 + (ratio - 1) * i / 8) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });await cdp.detach();
}
async function fixture(p, transparent) {
  const url = await p.evaluate(transparent => {
    const c = document.createElement('canvas');c.width=640;c.height=400;const g=c.getContext('2d');
    if (!transparent) { g.fillStyle='#89c8dc';g.fillRect(0,0,640,400);g.fillStyle='#eebf9d';g.fillRect(0,0,160,400);g.fillStyle='#958ac6';g.fillRect(480,0,160,400); }
    g.fillStyle='#f4d68b';g.beginPath();g.arc(320,200,104,0,Math.PI*2);g.fill();
    g.fillStyle='#215d74';g.beginPath();g.arc(285,180,10,0,Math.PI*2);g.arc(355,180,10,0,Math.PI*2);g.fill();
    g.strokeStyle='#215d74';g.lineWidth=9;g.beginPath();g.arc(320,205,44,0.15,Math.PI-0.15);g.stroke();
    return c.toDataURL(transparent?'image/png':'image/jpeg',.95);
  }, transparent);
  return { name: transparent?'transparent.png':'portrait.jpg', mimeType: transparent?'image/png':'image/jpeg', buffer:Buffer.from(url.split(',')[1],'base64') };
}
async function boot(width, native = false) {
  const p=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3,acceptDownloads:true});
  const errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==new URL(base).origin){external.push(r.request().url());return r.abort();}return r.continue();});
  if (native) await p.addInitScript(() => {
    window.__photoWrites = [];window.__photoRemoves = [];
    window.xhs = { launchOptions: { miniToolEnv: { buildVersion: 9460000 } }, miniTool: {
      getStorage: async ({key}) => ({data:localStorage.getItem('native:'+key)}),
      setStorage: async ({key,data}) => { if (new TextEncoder().encode(data).length>1000000) throw new Error('1 MB per key');window.__photoWrites.push({key,bytes:data.length});localStorage.setItem('native:'+key,data);return {}; },
      removeStorage: async ({key}) => { window.__photoRemoves.push(key);localStorage.removeItem('native:'+key);return {}; },
    } };
  });
  // Test editing on a returning visitor's blank canvas. First visits have a sample message.
  await p.addInitScript(() => localStorage.setItem('bubble-typewriter.welcome.v1', 'true'));
  await p.goto(base);await p.waitForSelector('[data-ready=true][data-hanzi-ready=true]');await p.emulateMedia({reducedMotion:'reduce'});
  p.verify=()=>{assert.deepEqual(errors,[]);assert.deepEqual(external,[]);};return p;
}
async function insertPhoto(p, transparent=false) {
  await button(p,'泡泡图鉴').click();await p.getByLabel('选择照片',{exact:true}).setInputFiles(await fixture(p,transparent));
  await p.getByRole('dialog',{name:'照片构图'}).waitFor();await button(p,'放进海里').waitFor({state:'visible'});
  await p.waitForFunction(()=>!Array.from(document.querySelectorAll('button')).find(n=>n.textContent==='放进海里')?.disabled);
}
try {
  for(const width of [320,390,430]) {
    const p=await boot(width);
    await p.touchscreen.tap(35,230);const input=p.getByLabel('这一段文字',{exact:true});
    assert.ok(await input.evaluate(n => n === document.activeElement));
    await input.fill('你好世界泡泡');await finishText(p);
    assert.equal(await p.getByRole('button',{name:/字号/}).count(),0);
    for(const label of ['缩放文字','调整文本框左边','调整文本框右边']) {
      const r=await button(p,label).boundingBox();assert.ok(Math.abs(r.width-44)<.1 && Math.abs(r.height-44)<.1,'44px handles');
    }
    const before=(await snapshot(p)).blocks[0];
    await drag(p,button(p,'缩放文字'),-36,-20);
    const scaled=(await snapshot(p)).blocks[0];assert.ok(scaled.size<before.size);
    assert.ok(Math.abs(scaled.width/before.width-scaled.size/before.size)<1e-6);
    assert.equal(await input.isVisible(),false);
    await button(p,'撤销').click();assert.deepEqual((await snapshot(p)).blocks[0],before);
    await button(p,'重做').click();assert.deepEqual((await snapshot(p)).blocks[0],scaled);
    await p.locator('[data-block]').click();await finishText(p);
    await drag(p,button(p,'调整文本框右边'),-50,0);
    const wrapped=(await snapshot(p)).blocks[0];assert.equal(wrapped.size,scaled.size);assert.ok(wrapped.width<scaled.width);
    const lineCount=await p.locator('[data-glyph]').evaluateAll(ns=>new Set(ns.map(n=>n.style.top)).size);assert.ok(lineCount>=2);
    await drag(p,button(p,'调整文本框左边'),15,0);
    const narrowed=(await snapshot(p)).blocks[0];assert.equal(narrowed.size,wrapped.size);assert.ok(Math.abs(narrowed.x+narrowed.width-wrapped.x-wrapped.width)<.001);
    await p.screenshot({path:`${out}${width}-text-handles.png`});
    // One photo workflow: crop, pan, pinch, reset, confirm, size, undo, reload.
    await insertPhoto(p);
    const crop=p.getByLabel('拖动照片调整构图',{exact:true});
    const cropBefore=await crop.evaluate(c=>c.toDataURL());
    await p.getByLabel('照片构图缩放',{exact:true}).fill('1.5');await drag(p,crop,24,-10);await pinch(p,crop,1.15);
    assert.notEqual(await crop.evaluate(c=>c.toDataURL()),cropBefore);
    await button(p,'居中重置').click();assert.equal(await crop.evaluate(c=>c.toDataURL()),cropBefore);
    await p.screenshot({path:`${out}${width}-crop.png`});await button(p,'放进海里').click();
    const photo=p.locator('[data-kind=photo]');await photo.locator('img').waitFor();
    await p.waitForFunction(()=>document.querySelector('[data-kind=photo] img')?.complete);
    const initial=(await snapshot(p)).stickers.find(s=>s.kind==='photo');assert.ok(initial.photo.startsWith('data:image/png;base64,'));photoSources.push(initial.photo);
    if(width===390)await writeFile(`${out}photo-bubble.png`,Buffer.from(initial.photo.split(',')[1],'base64'));
    for(let i=0;i<7;i++)await button(p,'缩放图案').press('ArrowUp');
    const sized=(await snapshot(p)).stickers.find(s=>s.id===initial.id);assert.ok(Math.abs(sized.size-4.7)<.001);assert.deepEqual([sized.x,sized.y],[initial.x,initial.y]);
    await pinch(p,photo,.8);const pinched=(await snapshot(p)).stickers.find(s=>s.id===initial.id);
    assert.ok(pinched.size<sized.size-.2);assert.deepEqual([pinched.x,pinched.y],[sized.x,sized.y]);
    await button(p,'撤销').click();assert.deepEqual((await snapshot(p)).stickers.find(s=>s.id===initial.id),sized,'one pinch = one undo');
    await button(p,'重做').click();assert.deepEqual((await snapshot(p)).stickers.find(s=>s.id===initial.id),pinched);
    await p.reload();await p.waitForSelector('[data-ready=true][data-hanzi-ready=true]');assert.equal(await photo.locator('img').getAttribute('src'),pinched.photo);
    await button(p,'戳泡泡').click();await photo.click();assert.equal(await photo.count(),0);await button(p,'撤销').click();assert.equal(await photo.count(),1);await button(p,'结束戳泡泡').click();
    // Transparent PNG: untouched interior stays translucent, outside stays empty.
    await insertPhoto(p,true);await button(p,'放进海里').click();
    const transparent=(await snapshot(p)).stickers.filter(s=>s.kind==='photo').at(-1);
    const alpha=await p.evaluate(async src=>{const im=new Image();im.src=src;await im.decode();const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.drawImage(im,0,0);return [x.getImageData(0,0,1,1).data[3],x.getImageData(128,48,1,1).data[3],x.getImageData(128,128,1,1).data[3]];},transparent.photo);
    assert.equal(alpha[0],0);assert.ok(alpha[1]<100 && alpha[2]===255);
    await p.keyboard.press('Escape');
    await button(p,'吹一遍').click();await p.waitForTimeout(450);
    await p.screenshot({path:`${out}${width}-scene.png`});
    await button(p,'保存').click();const pending=p.waitForEvent('download');await button(p,'透明贴纸').click();const download=await pending;
    await download.saveAs(`${out}${width}-transparent.png`);const exported=await readFile(`${out}${width}-transparent.png`);
    const area=(await snapshot(p)).bounds;
    const pixels=await p.evaluate(async ({src,x,y})=>{const im=new Image();im.src=src;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);return {width:im.width,height:im.height,corner:g.getImageData(0,0,1,1).data[3],center:Array.from(g.getImageData(Math.round(x*2),Math.round(y*2),1,1).data)};},{src:'data:image/png;base64,'+exported.toString('base64'),x:transparent.x-area.x,y:transparent.y-area.y});
    assert.equal(pixels.width,Math.round(area.width*2));assert.equal(pixels.height,Math.round(area.height*2));assert.equal(pixels.corner,0);assert.equal(pixels.center[3],255);assert.ok(pixels.center[0]>pixels.center[2]+50,'photo is included in exported artwork');
    if(await button(p,'关闭提示').count())await button(p,'关闭提示').click();
    // Cancellation leaves the document alone; invalid types are explained.
    const kept=await snapshot(p);await insertPhoto(p);await button(p,'取消照片').click();assert.deepEqual(await snapshot(p),kept);
    await p.getByLabel('选择照片',{exact:true}).setInputFiles({name:'bad.txt',mimeType:'text/plain',buffer:Buffer.from('invalid')});
    await p.getByRole('status').filter({hasText:'请选择 PNG'}).waitFor();assert.deepEqual(await snapshot(p),kept);
    p.verify();report.push({width,passed:true,textScale:true,reflow:true,handles44px:true,crop:true,pinch:true,centerFixed:true,undo:true,localReload:true,transparentPNG:true,export:true,externalRequests:0});
    await p.close();console.log(`PASS photo / direct resize ${width}px`);
  }
  assert.equal(photoSources[0],photoSources[1]);assert.equal(photoSources[1],photoSources[2]);
  const native = await boot(390,true);
  await insertPhoto(native);await button(native,'放进海里').click();await native.waitForTimeout(400);
  const raw = await native.evaluate(key => JSON.parse(localStorage.getItem('native:'+key)),key);
  const ref = raw.stickers[0].photoRef;assert.ok(ref.startsWith('bubble-typewriter.photo.v1.'));assert.equal(raw.stickers[0].photo,undefined);
  const writesBefore = await native.evaluate(()=>window.__photoWrites.length);
  await button(native,'缩放图案').press('ArrowUp');await native.waitForTimeout(400);
  const later = await native.evaluate(n=>window.__photoWrites.slice(n),writesBefore);
  assert.equal(later.length,1);assert.equal(later[0].key,key);assert.ok(later[0].bytes<2000,'moving a photo only stores the small layout');
  await native.reload();await native.waitForSelector('[data-ready=true][data-hanzi-ready=true]');assert.equal(await native.locator('[data-kind=photo]').count(),1);
  await button(native,'一键清空').click();await native.waitForTimeout(400);
  assert.ok(await native.evaluate(ref=>window.__photoRemoves.includes(ref),ref));
  await native.locator('.tw-header').getByRole('button',{name:'撤销',exact:true}).click();await native.waitForTimeout(400);assert.equal(await native.locator('[data-kind=photo]').count(),1);
  assert.ok(await native.evaluate(ref=>!!localStorage.getItem('native:'+ref),ref),'undo restores the local photo resource');
  const preserved = await native.evaluate(key=>localStorage.getItem('native:'+key),key);
  await native.evaluate(ref=>localStorage.removeItem('native:'+ref),ref);await native.reload();await native.waitForSelector('[data-ready=true]');
  await native.getByRole('status').filter({hasText:'草稿暂时无法读取'}).waitFor();
  assert.equal(await native.evaluate(key=>localStorage.getItem('native:'+key),key),preserved);
  native.verify();await native.close();report.push({nativePhotoStorage:true,perKeyLimit:true,photoWrittenOnce:true,deleteCleanup:true,undoRestores:true,missingPhotoPreservesDraft:true});
  console.log('PASS native photo storage / cleanup / recovery');
  await writeFile(`${out}checks.json`,JSON.stringify(report,null,2)+'\n');
} finally {await browser.close();}
