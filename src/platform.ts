/** Optional Xiaohongshu mini-tool bridge. The ordinary web MOCK remains runnable. */
type Result = { errMsg?: string; errCode?: number; [key: string]: unknown };
type NativeMethod = (options?: Record<string, unknown>) => Promise<Result>;
interface XhsBridge {
  launchOptions?: { miniToolEnv?: { buildVersion?: number | string } };
  miniTool?: Record<string, NativeMethod | undefined>;
}
declare global { interface Window { xhs?: XhsBridge } }

export const nativeMethod = (name: string) => {
  const bridge = typeof window === 'undefined' ? undefined : window.xhs?.miniTool;
  return typeof bridge?.[name] === 'function' ? bridge[name]!.bind(bridge) : undefined;
};

async function clientVersion() {
  let version = Number(window.xhs?.launchOptions?.miniToolEnv?.buildVersion) || 0;
  if (!version) {
    try {
      const options = await nativeMethod('getLaunchOptions')?.();
      version = Number((options?.miniToolEnv as {buildVersion?: number} | undefined)?.buildVersion) || 0;
    } catch { return 0; }
  }
  return Math.floor(version / 1000);
}

export async function isClientVersionAtLeast(minimum: number) {
  return await clientVersion() >= minimum;
}

export async function hasNativeStorage() {
  if (!nativeMethod('getStorage') || !nativeMethod('setStorage')) return false;
  if (await isClientVersionAtLeast(9460)) return true;
  // The official simulator may report 9.40 while implementing native storage.
  // Confirm the read-only capability instead of guessing from a user agent or
  // falling straight through to browser storage, which the container can block.
  const getInfo = nativeMethod('getStorageInfo');
  if (!getInfo) return false;
  try { return Array.isArray((await getInfo()).keys); }
  catch { return false; }
}

export const isNativeCancel = (error: unknown) => (error as Result | null)?.errCode === 20002;
export function platformMessage(error: unknown, fallback: string) {
  const code = (error as Result | null)?.errCode;
  if (code === 15404) return '今天的关注提示次数已用完，请明天再试。';
  if (code === 10003) return '请先完成当前操作。';
  return fallback;
}

export function downloadImage(data: string, name: string) {
  // Only browser development previews may download from the xhs target.
  // Native containers and the published xhs bundle always use the album API.
  if (window.xhs || (import.meta.env.VITE_EDITION === 'xhs' && !import.meta.env.DEV)) throw new Error('请在小红书中使用保存到相册。');
  const link = document.createElement('a');
  link.href = data; link.download = name; document.body.append(link); link.click(); link.remove();
}

async function saveImage(data: string, name: string, label:string) {
  if (!window.xhs) {
    if (import.meta.env.VITE_EDITION === 'xhs' && !import.meta.env.DEV) throw new Error('请在小红书小工具中打开，再保存到相册。');
    downloadImage(data, name); return `${label}已下载。`;
  }
  const save = nativeMethod('saveImageToPhotosAlbum');
  const version = await clientVersion();
  if (version > 0 && version < 9420) throw new Error('保存图片需要小红书 9.42 或以上版本，请更新后重试。');
  if (!save) throw new Error('相册功能暂未连接，请退出小工具后重新打开。');
  if (!version) throw new Error('暂时无法确认小红书版本，请重新打开小工具后再试。');
  await save({filePath: data}); return `${label}已保存到相册。`;
}
export const savePatternImage=(data:string,name:string)=>saveImage(data,name,'图纸');
export const savePhotoImage=(data:string,name:string)=>saveImage(data,name,'照片');
