import { useEffect, useRef, useState } from 'react';
import { initialDraft, type Draft } from './model';
import { createDraftStore, type DraftStore } from './storage';

// Photos are immutable data URLs. Compare their references/values without
// serializing megabytes on every pointer move; persistence stays debounced.
function sameDraft(a: Draft, b: Draft) {
  const ab = a.background, bb = b.background;
  const sameBackground = ab === bb || (!!ab && !!bb && ab.id === bb.id && ab.image === bb.image && ab.width === bb.width && ab.height === bb.height && ab.x === bb.x && ab.y === bb.y && ab.zoom === bb.zoom);
  return a === b || ((a.bounds === b.bounds || JSON.stringify(a.bounds) === JSON.stringify(b.bounds)) &&
    sameBackground && (a.props === b.props || JSON.stringify(a.props) === JSON.stringify(b.props)) && a.blocks.length === b.blocks.length && a.stickers.length === b.stickers.length &&
    a.blocks.every((block, i) => {
      const other = b.blocks[i];
      return block === other || (block.id === other.id && block.x === other.x && block.y === other.y && block.width === other.width && block.size === other.size && block.spacing === other.spacing && block.letters.length === other.letters.length && block.letters.every((l, j) => {
        const r = other.letters[j]; return l === r || (l.id === r.id && l.char === r.char && !!l.popped === !!r.popped);
      }));
    }) && a.stickers.every((s, i) => { const t = b.stickers[i]; return s === t || (s.id === t.id && s.kind === t.kind && s.x === t.x && s.y === t.y && s.size === t.size && s.photo === t.photo && (s.rotation || 0) === (t.rotation || 0)); }));
}

export function useDocument() {
  const [history, setHistory] = useState<{ past: Draft[]; present: Draft; future: Draft[] }>({ past: [], present: initialDraft(), future: [] });
  const current = useRef(history); current.current = history;
  const [ready, setReady] = useState(false), [revision, setRevision] = useState(0);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed' | 'read-failed'>('idle');
  const store = useRef<DraftStore | undefined>(undefined);
  const last = useRef({ group: '', time: 0 });
  useEffect(() => {
    let alive = true;
    void createDraftStore().then(async backend => {
      const draft = await backend.read();
      if (!alive) return;
      store.current = backend;
      const value = { past: [], present: draft, future: [] };
      current.current = value; setHistory(value); setReady(true);
      if (draft.blocks.length || draft.stickers.length) setSaveState('saved');
    }).catch(() => { if (alive) { setSaveState('read-failed'); setReady(true); } });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (!ready || !revision || !store.current) return;
    setSaveState('saving');
    const snapshot = history.present;
    const timer = setTimeout(() => {
      void store.current!.save(snapshot).then(() => { if (current.current.present === snapshot) setSaveState('saved'); }).catch(() => setSaveState('failed'));
    }, 250);
    return () => clearTimeout(timer);
  }, [history.present, revision, ready]);
  useEffect(() => {
    const save = () => { if (store.current && revision) void store.current.save(current.current.present).catch(() => setSaveState('failed')); };
    const hidden = () => { if (document.hidden) save(); };
    window.addEventListener('pagehide', save); document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', hidden); };
  }, [revision]);
  const commit = (next: Draft, group = '') => {
    const h = current.current;
    if (sameDraft(next, h.present)) return;
    const now = Date.now(), merge = group && group === last.current.group && (group.indexOf('drag:') === 0 || now - last.current.time < 800);
    const value = { past: merge ? h.past : [...h.past.slice(-59), h.present], present: next, future: [] };
    current.current = value; setHistory(value); setRevision(n => n + 1); last.current = { group, time: now };
  };
  const travel = (redo: boolean) => {
    const h = current.current;
    if (redo ? !h.future.length : !h.past.length) return;
    const value = redo ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) }
      : { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
    current.current = value; setHistory(value); setRevision(n => n + 1); last.current.group = '';
  };
  return { draft: history.present, current, ready, saveState, commit, undo: () => travel(false), redo: () => travel(true), canUndo: !!history.past.length, canRedo: !!history.future.length, endGroup: () => { last.current.group = ''; }, retrySave: () => setRevision(n => n + 1) };
}
