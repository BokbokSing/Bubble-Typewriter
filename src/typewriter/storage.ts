import { hasNativeStorage, isClientVersionAtLeast, nativeMethod } from '../platform';
import { DRAFT_KEY, LEGACY_KEY, initialDraft, parseDraft, type Draft } from './model';
import { createStarterDraft } from './starter';

export interface DraftStore { native: boolean; read: () => Promise<Draft>; save: (draft: Draft) => Promise<void> }
export async function createDraftStore(): Promise<DraftStore> {
  const native = await hasNativeStorage();
  let queue: Promise<void> = Promise.resolve();
  const prefix = 'bubble-typewriter.photo.v1.';
  const backgroundPrefix = 'bubble-typewriter.background.v1.';
  const written = new Set<string>();
  let retained = new Set<string>();
  const decode = async (value: string) => {
    const stored = JSON.parse(value);
    if (native && stored?.version === 2 && Array.isArray(stored.stickers)) {
      const keys = new Set<string>();
      for (const s of stored.stickers) if (s?.photoRef !== undefined) {
        if (s.kind !== 'photo' || typeof s.id !== 'string' || s.photo !== undefined || s.photoRef !== prefix + s.id) throw new Error('照片记录无法读取。');
        const result = await nativeMethod('getStorage')!({ key: s.photoRef });
        if (typeof result.data !== 'string') throw new Error('照片记录无法读取。');
        s.photo = JSON.parse(result.data); keys.add(s.photoRef); delete s.photoRef;
      }
      const bg = stored.background;
      if (bg?.imageRef !== undefined) {
        if (typeof bg.id !== 'string' || bg.image !== undefined || bg.imageRef !== backgroundPrefix + bg.id) throw new Error('背景记录无法读取。');
        const result = await nativeMethod('getStorage')!({ key: bg.imageRef });
        if (typeof result.data !== 'string') throw new Error('背景记录无法读取。');
        bg.image = JSON.parse(result.data); keys.add(bg.imageRef); delete bg.imageRef;
      }
      retained = keys; keys.forEach(key => written.add(key));
    }
    const draft = parseDraft(JSON.stringify(stored));
    if (!draft) throw new Error('草稿格式无法读取，原记录已保留。');
    return draft;
  };
  const save = (draft: Draft) => {
    queue = queue.catch(() => {}).then(async () => {
      if (!native) { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); return; }
      const nextKeys = new Set<string>();
      const stickers = [];
      // Each photo is below 400 KB; the layout record stays far below the
      // native 1 MB/key limit. Write photos first so a failed write cannot
      // leave the previously saved layout pointing at incomplete data.
      for (const s of draft.stickers) {
        if (!s.photo) { stickers.push(s); continue; }
        const key = prefix + s.id; nextKeys.add(key);
        if (!written.has(key)) { await nativeMethod('setStorage')!({ key, data: JSON.stringify(s.photo) }); written.add(key); }
        const { photo: _photo, ...placement } = s;
        stickers.push({ ...placement, photoRef: key });
      }
      let background;
      if (draft.background) {
        const { image, ...placement } = draft.background, key = backgroundPrefix + placement.id;
        nextKeys.add(key);
        if (!written.has(key)) { await nativeMethod('setStorage')!({ key, data: JSON.stringify(image) }); written.add(key); }
        background = { ...placement, imageRef: key };
      }
      await nativeMethod('setStorage')!({ key: DRAFT_KEY, data: JSON.stringify({ ...draft, stickers, background }) });
      const obsolete = Array.from(new Set([...retained, ...written])).filter(key => !nextKeys.has(key));
      retained = nextKeys;
      const remove = nativeMethod('removeStorage');
      if (remove) for (const key of obsolete) {
        try { await remove({ key }); written.delete(key); } catch { /* Retry cleanup on the next successful save. */ }
      }
    });
    return queue;
  };
  return {
    native, save,
    async read() {
      let value: string | null = null;
      if (native) {
        const result = await nativeMethod('getStorage')!({ key: DRAFT_KEY });
        if (typeof result.data === 'string') value = result.data;
      }
      if (value === null) {
        try { value = localStorage.getItem(DRAFT_KEY) || localStorage.getItem(LEGACY_KEY); }
        catch (error) { if (!native) throw error; }
        if (value && native) {
          const migrated = await decode(value);
          await save(migrated); return migrated;
        }
      }
      if (!value) {
        // Existing empty drafts are real user choices and take the decode
        // path below. Also respect the previous release's dismissal marker.
        const seenKey = 'bubble-typewriter.welcome.v1';
        let seen: unknown;
        try { seen = native ? (await nativeMethod('getStorage')!({ key: seenKey })).data : localStorage.getItem(seenKey); }
        catch { return initialDraft(); }
        if (native && seen == null) {
          try { seen = localStorage.getItem(seenKey); } catch { /* Native read succeeded; browser storage is optional. */ }
        }
        return seen === 'true' ? initialDraft() : createStarterDraft();
      }
      return decode(value);
    },
  };
}

export async function nativeInsets() {
  const method = nativeMethod('getWindowInfo');
  if (!method || !await isClientVersionAtLeast(9490)) return { top: 0, bottom: 0 };
  try {
    const info = await method();
    const safe = info.safeArea as { top?: number; bottom?: number } | undefined;
    const buttons = info.menuButtons as Record<string, { bottom?: number } | null> | undefined;
    const top = Math.max(safe?.top || 0, ...Object.values(buttons || {}).map(rect => rect?.bottom || 0));
    const bottom = Math.max(0, Number(info.windowHeight || 0) - Number(safe?.bottom || info.windowHeight || 0));
    return { top: Math.min(140, top), bottom: Math.min(80, bottom) };
  } catch { return { top: 0, bottom: 0 }; }
}
