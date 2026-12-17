import {afterEach,describe,expect,it,vi} from 'vitest';
import {hasNativeStorage,isClientVersionAtLeast,savePhotoImage} from '../src/platform';
import {createDraftStore,nativeInsets} from '../src/typewriter/storage';
import {DRAFT_KEY,initialDraft,editorText,layoutText,parseDraft} from '../src/typewriter/model';
import {draftFlights} from '../src/typewriter/motion';
import {backgroundPlacement,MAX_BACKGROUND_DATA,type SceneBackground} from '../src/typewriter/background';
afterEach(()=>vi.unstubAllGlobals());
describe('custom background and native draft integrity',()=>{
  const background=(id='bg-one'):SceneBackground=>({id,image:'data:image/jpeg;base64,AAAA',width:1200,height:800,x:.25,y:.75,zoom:1.5});
  function storeMock(){
    const values:Record<string,string>={},calls:string[]=[];let fail='';
    vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{
      getStorage:async({key}:{key:string})=>({data:values[key]??null}),
      setStorage:async({key,data}:{key:string;data:string})=>{calls.push(key);if(key===fail)throw Error('storage failure');values[key]=data;return{};},
      removeStorage:async({key}:{key:string})=>{delete values[key];return{};},
    }}});vi.stubGlobal('localStorage',{getItem:()=>null});
    return {values,calls,fail:(key:string)=>{fail=key;}};
  }
  it('uses identical proportional framing for phone and exported dimensions without empty margins',()=>{
    const b=background(),phone=backgroundPlacement(b,390,844),png=backgroundPlacement(b,780,1688);
    for(const key of ['left','top','width','height'] as const)expect(png[key]).toBeCloseTo(phone[key]*2);
    for(const b of [background(),{...background(),width:800,height:1200,x:1,y:0,zoom:1}]){
      for(const [w,h] of [[320,568],[667,375]]){const box=backgroundPlacement(b,w,h);expect(box.left).toBeLessThanOrEqual(0);expect(box.top).toBeLessThanOrEqual(0);expect(box.left+box.width).toBeGreaterThanOrEqual(w-.001);expect(box.top+box.height).toBeGreaterThanOrEqual(h-.001);}
    }
  });
  it('validates stored background data, transforms and the per-key budget while retaining legacy drafts',()=>{
    const draft={...initialDraft(),background:background()};expect(parseDraft(JSON.stringify(draft))).toEqual(draft);
    expect(parseDraft(JSON.stringify(initialDraft()))).toEqual(initialDraft());
    for(const bad of [{zoom:0},{x:-.1},{y:1.1},{width:1601},{height:0},{image:'https://example.com/a.jpg'},{id:'../bad'},{image:'data:image/jpeg;base64,'+'A'.repeat(MAX_BACKGROUND_DATA)}])expect(parseDraft(JSON.stringify({...draft,background:{...draft.background,...bad}}))).toBeNull();
  });
  it('writes image before layout, reuses the image when reframed and restores both on reopen',async()=>{
    const mock=storeMock(),store=await createDraftStore(),draft={...initialDraft(),background:background()};
    await store.save(draft);const key='bubble-typewriter.background.v1.bg-one';expect(mock.calls).toEqual([key,DRAFT_KEY]);
    const layout=JSON.parse(mock.values[DRAFT_KEY]);expect(layout.background.image).toBeUndefined();expect(layout.background.imageRef).toBe(key);
    const adjusted={...draft,background:{...draft.background,x:.9,zoom:2}};await store.save(adjusted);
    expect(mock.calls.filter(k=>k===key)).toHaveLength(1);expect(await(await createDraftStore()).read()).toEqual(adjusted);
  });
  it('replacement, undo and restore-sea remove only unused background keys and retain photos',async()=>{
    const mock=storeMock(),store=await createDraftStore(),a={...initialDraft(),background:background(),stickers:[{id:'photo-one',kind:'photo',photo:'data:image/png;base64,AAAA',size:2,x:200,y:200}]};
    const b={...a,background:background('bg-two')};await store.save(a);await store.save(b);
    expect(mock.values['bubble-typewriter.background.v1.bg-one']).toBeUndefined();
    await store.save(a);expect(mock.values['bubble-typewriter.background.v1.bg-two']).toBeUndefined();
    await store.save({...a,background:undefined});expect(mock.values['bubble-typewriter.background.v1.bg-one']).toBeUndefined();
    expect(mock.values['bubble-typewriter.photo.v1.photo-one']).toBeDefined();expect((await(await createDraftStore()).read()).background).toBeUndefined();
  });
  it('failed image write never changes the previous layout or image, and retry succeeds',async()=>{
    const mock=storeMock(),store=await createDraftStore(),a={...initialDraft(),background:background()},b={...initialDraft(),background:background('bg-two')};
    await store.save(a);const saved=mock.values[DRAFT_KEY];mock.fail('bubble-typewriter.background.v1.bg-two');
    await expect(store.save(b)).rejects.toThrow();expect(mock.values[DRAFT_KEY]).toBe(saved);expect(await(await createDraftStore()).read()).toEqual(a);
    mock.fail('');await store.save(b);expect(await(await createDraftStore()).read()).toEqual(b);
  });
  it('failed layout write retains the previously referenced image until a successful retry',async()=>{
    const mock=storeMock(),store=await createDraftStore(),a={...initialDraft(),background:background()},b={...initialDraft(),background:background('bg-two')};
    await store.save(a);mock.fail(DRAFT_KEY);await expect(store.save(b)).rejects.toThrow();expect(await(await createDraftStore()).read()).toEqual(a);
    mock.fail('');await store.save(b);expect(mock.values['bubble-typewriter.background.v1.bg-one']).toBeUndefined();expect(await(await createDraftStore()).read()).toEqual(b);
  });
  it('missing or mismatched background references fail safely without overwriting user data',async()=>{
    const mock=storeMock();for(const ref of ['bubble-typewriter.background.v1.bg-one','unrelated-key']){
      const {image:_image,...placement}=background();mock.values[DRAFT_KEY]=JSON.stringify({...initialDraft(),background:{...placement,imageRef:ref}});
      const saved=mock.values[DRAFT_KEY];await expect((await createDraftStore()).read()).rejects.toThrow();expect(mock.values[DRAFT_KEY]).toBe(saved);expect(mock.calls).toEqual([]);
    }
  });
});
describe('documented native capability versions',()=>{
  it('uses launch options or the asynchronous version API',async()=>{
    vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9420000}}}});
    expect(await isClientVersionAtLeast(9420)).toBe(true);
    expect(await isClientVersionAtLeast(9460)).toBe(false);
    vi.stubGlobal('window',{xhs:{miniTool:{getLaunchOptions:async()=>({miniToolEnv:{buildVersion:9510000}})}}});
    expect(await isClientVersionAtLeast(9490)).toBe(true);
  });
  it('treats missing or failed version discovery as unavailable',async()=>{
    vi.stubGlobal('window',{});expect(await isClientVersionAtLeast(9420)).toBe(false);
    vi.stubGlobal('window',{xhs:{miniTool:{getLaunchOptions:async()=>{throw Error('unavailable');}}}});
    expect(await isClientVersionAtLeast(9420)).toBe(false);
  });
  it('never calls album saving below 9.42',async()=>{
    const save=vi.fn(async()=>({}));
    vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9410000}},miniTool:{saveImageToPhotosAlbum:save}}});
    await expect(savePhotoImage('data:image/png;base64,AA==','test.png')).rejects.toThrow('更新');
    expect(save).not.toHaveBeenCalled();
    window.xhs!.launchOptions!.miniToolEnv!.buildVersion=9420000;
    await expect(savePhotoImage('data:image/png;base64,AA==','test.png')).resolves.toContain('相册');
    expect(save).toHaveBeenCalledTimes(1);
  });
  it('requires 9.46 and both storage methods',async()=>{
    vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9450000}},miniTool:{getStorage:async()=>({}),setStorage:async()=>({})}}});
    expect(await hasNativeStorage()).toBe(false);
    window.xhs!.launchOptions!.miniToolEnv!.buildVersion=9460000;
    expect(await hasNativeStorage()).toBe(true);
    delete window.xhs!.miniTool!.setStorage;expect(await hasNativeStorage()).toBe(false);
  });
  it('avoids window calls below 9.49 and uses the documented coordinates',async()=>{
    const getWindowInfo=vi.fn(async()=>({windowHeight:844,safeArea:{top:24,bottom:824},menuButtons:{back:{bottom:58},profile:null}}));
    vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9480000}},miniTool:{getWindowInfo}}});
    expect(await nativeInsets()).toEqual({top:0,bottom:0});expect(getWindowInfo).not.toHaveBeenCalled();
    window.xhs!.launchOptions!.miniToolEnv!.buildVersion=9490000;
    expect(await nativeInsets()).toEqual({top:58,bottom:20});
  });
});
describe('first-use artwork and saved user choices',()=>{
  function nativeStore(values:Record<string,string>={}){
    const getStorage=vi.fn(async({key}:{key:string})=>({data:values[key]??null}));
    const setStorage=vi.fn(async({key,data}:{key:string;data:string})=>{values[key]=data;return{};});
    vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{getStorage,setStorage}}});
    vi.stubGlobal('localStorage',{getItem:()=>null});
    return {getStorage,setStorage,values};
  }
  it('starts with editable Hello and exactly the butterfly and rooster',async()=>{
    const mock=nativeStore(),store=await createDraftStore(),draft=await store.read();
    expect(draft.blocks).toHaveLength(1);expect(editorText(draft.blocks[0])).toBe('HELLO,\nWORLD!');
    expect(layoutText(draft.blocks[0])).toMatchObject({rows:2,overflow:false});
    expect(draft.stickers.map(s=>s.kind)).toEqual(['butterfly','bubble-cock']);
    expect(draftFlights(draft)).toHaveLength(14);
    expect(parseDraft(JSON.stringify(draft))).not.toBeNull();
    expect(mock.setStorage).not.toHaveBeenCalled();
  });
  it('preserves a saved empty draft after Clear and never reinserts the example',async()=>{
    const mock=nativeStore({[DRAFT_KEY]:JSON.stringify(initialDraft())});
    expect(await(await createDraftStore()).read()).toEqual(initialDraft());
    expect(mock.getStorage).toHaveBeenCalledTimes(1);expect(mock.setStorage).not.toHaveBeenCalled();
  });
  it('restores edited and popped sample objects unchanged',async()=>{
    nativeStore();const original=await(await createDraftStore()).read();
    original.blocks[0].letters[0].popped=true;original.blocks[0].x=40;original.stickers.splice(0,1);
    const mock=nativeStore({[DRAFT_KEY]:JSON.stringify(original)});
    expect(await(await createDraftStore()).read()).toEqual(original);
    expect(mock.setStorage).not.toHaveBeenCalled();
  });
  it('respects previous-release dismissal when no draft exists',async()=>{
    nativeStore({'bubble-typewriter.welcome.v1':'true'});
    expect(await(await createDraftStore()).read()).toEqual(initialDraft());
  });
  it('does not replace unreadable user data with initial artwork',async()=>{
    const mock=nativeStore({[DRAFT_KEY]:'broken'});
    await expect((await createDraftStore()).read()).rejects.toThrow();
    expect(mock.values[DRAFT_KEY]).toBe('broken');expect(mock.setStorage).not.toHaveBeenCalled();
  });
  it('uses the same first-use and cleared behavior in the browser fallback',async()=>{
    vi.stubGlobal('window',{});const values:Record<string,string>={};
    vi.stubGlobal('localStorage',{getItem:(key:string)=>values[key]??null,setItem:(key:string,data:string)=>{values[key]=data;}});
    const store=await createDraftStore();expect((await store.read()).stickers).toHaveLength(2);
    await store.save(initialDraft());expect(await(await createDraftStore()).read()).toEqual(initialDraft());
  });
});
