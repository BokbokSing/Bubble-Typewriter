import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import signatureUrl from './signature/typewriter-creator-motif.png';
import { ARTWORK_AUTHORS } from '../attribution';
import { Icon } from '../Icon';
import { isNativeCancel, nativeMethod, platformMessage } from '../platform';
import { clipBubble, drawBubbleFrame } from './bubbleFrame';

export const CREATOR = ARTWORK_AUTHORS['pixel-fiber-ball'].handle;
let avatar: Promise<string> | undefined;
function avatarImage() {
  if (!avatar) avatar = new Promise((resolve, reject) => {
    const image = new Image(); image.onload = () => {
      try {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
        const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('头像暂时无法绘制');
        drawBubbleFrame(ctx, 128); ctx.save(); clipBubble(ctx, 128);
        // Same source crop, pre-rasterized to its actual display size for the
        // offline package. Keep the authored bubble frame dynamic and editable.
        ctx.drawImage(image, 32, 18, 64, 93);
        ctx.restore(); drawBubbleFrame(ctx, 128, true); resolve(canvas.toDataURL());
      } catch (error) { reject(error); } // Retain the icon if Canvas export is unavailable.
    }; image.onerror = () => reject(new Error('头像未能加载')); image.src = signatureUrl;
  });
  return avatar;
}
export function CreatorAvatar() {
  const [src, setSrc] = useState('');
  useEffect(() => { let alive = true; void avatarImage().then(value => { if (alive) setSrc(value); }).catch(() => {}); return () => { alive = false; }; }, []);
  return <span className="tw-creator-avatar" aria-hidden="true">{src ? <img src={src} alt="" draggable="false" /> : <Icon name="user" size={24} fit />}</span>;
}

type Capability = 'loading' | 'ready' | 'web' | 'unsupported';
async function followCapability(): Promise<Capability> {
  if (!window.xhs?.miniTool) return 'web';
  if (!nativeMethod('followAuthor')) return 'unsupported';
  let version = Number(window.xhs.launchOptions?.miniToolEnv?.buildVersion) || 0;
  if (!version) {
    try { const launch = await nativeMethod('getLaunchOptions')?.(); version = Number((launch?.miniToolEnv as { buildVersion?: number } | undefined)?.buildVersion) || 0; }
    catch { return 'unsupported'; }
  }
  return Math.floor(version / 1000) >= 9510 ? 'ready' : 'unsupported';
}

export function CreatorCard({ onClose }: { onClose: () => void }) {
  const [capability, setCapability] = useState<Capability>('loading'), [status, setStatus] = useState(-1);
  const [pending, setPending] = useState(false), [notice, setNotice] = useState('');
  const working = useRef(false), alive = useRef(true), interaction = useRef(0);
  useEffect(() => {
    let current = true; alive.current = true;
    void followCapability().then(async capability => {
      if (!current) return; setCapability(capability);
      if (capability !== 'ready') return;
      const revision = interaction.current;
      try { const result = await nativeMethod('getFollowStatus')?.(); if (current && revision === interaction.current) setStatus(Number(result?.follow_status ?? -1)); }
      catch { /* Unknown status still permits a user-initiated follow. */ }
    });
    return () => { current = false; alive.current = false; };
  }, []);
  const follow = async () => {
    const method = nativeMethod('followAuthor');
    if (capability !== 'ready' || !method || working.current || status === 1 || status === 2) return;
    working.current = true; interaction.current++; setPending(true); setNotice('');
    try {
      // The platform binds this call to the tool's publishing account. Do not
      // supply an account ID or interpret a resolved failure as a follow.
      const result = await method(), value = Number(result.follow_status);
      if (!alive.current) return;
      setStatus(value);
      if (value !== 1 && value !== 2) setNotice('暂时没能完成关注，请再试一次。');
    } catch (error) {
      if (alive.current && !isNativeCancel(error)) setNotice(platformMessage(error, '暂时没能完成关注，请再试一次。'));
    } finally { working.current = false; if (alive.current) setPending(false); }
  };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const nodes = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    if (e.shiftKey && document.activeElement === nodes[0]) { e.preventDefault(); nodes[nodes.length - 1]?.focus(); }
    else if (!e.shiftKey && document.activeElement === nodes[nodes.length - 1]) { e.preventDefault(); nodes[0]?.focus(); }
  };
  return <div className="tw-creator-overlay">
    <button className="tw-creator-scrim" tabIndex={-1} aria-label="收起创作者卡片" onClick={onClose} />
    <div className="tw-creator-card tw-glass" role="dialog" aria-modal="true" aria-labelledby="tw-creator-title" onKeyDown={keys}>
      <header><h2 id="tw-creator-title">这片泡泡的创作者</h2><button autoFocus aria-label="关闭创作者信息" onClick={onClose}><Icon name="close" size={18} fit /></button></header>
      <CreatorAvatar />
      <p className="tw-creator-name">{CREATOR}</p>
      <p className="tw-creator-bio">把想说的话，<br />吹成泡泡。</p>
      <button className="tw-creator-follow tw-glass" aria-busy={capability === 'loading' || pending} disabled={capability !== 'ready' || pending || status === 1 || status === 2} onClick={() => void follow()}>
        <Icon name={status === 1 ? 'check' : 'user'} size={20} fit />
        <span>{pending ? '正在关注…' : status === 1 ? '已关注' : status === 2 ? '这是你的账号' : '关注创作者'}</span>
      </button>
      {notice && <p className="tw-creator-notice" role="status">{notice}</p>}
    </div>
  </div>;
}
