const pending=new Map<string,Promise<HTMLImageElement>>();
const failed=new Set<string>();
export const ART_STATUS_EVENT='bubble-art-status';
export const ART_RETRY_EVENT='bubble-art-retry';
const notify=(name:string)=>{if(typeof window!=='undefined'&&typeof window.dispatchEvent==='function')window.dispatchEvent(new Event(name));};
export const failedArtworkCount=()=>failed.size;
export const hasFailedArtwork=(url:string)=>failed.has(url);
export function markArtworkFailed(url:string){failed.add(url);notify(ART_STATUS_EVENT);}
export function retryArtwork(){
  for(const url of failed)void loadArtwork(url).catch(()=>undefined);
  notify(ART_RETRY_EVENT);
}

/** Coalesce shared jar layers; retry a local URL at most twice, without adding
 * random query strings that can break container file lookup or bypass caches. */
export function loadArtwork(url:string):Promise<HTMLImageElement>{
  const existing=pending.get(url);if(existing)return existing;
  const job=new Promise<HTMLImageElement>((resolve,reject)=>{
    let attempt=0;
    const start=()=>{
      const image=new Image();let settled=false;
      const timer=setTimeout(()=>finish(false),5000);
      const finish=(ok:boolean)=>{
        if(settled)return;settled=true;clearTimeout(timer);image.onload=image.onerror=null;
        if(ok){resolve(image);return;}
        if(attempt<2){const delay=[300,900][attempt++];setTimeout(start,delay);}
        else reject(new Error('图片暂时无法读取，请重试。'));
      };
      image.onload=()=>finish(image.naturalWidth>0);image.onerror=()=>finish(false);image.src=url;
    };
    start();
  });
  pending.set(url,job);
  void job.then(()=>{pending.delete(url);if(failed.delete(url))notify(ART_STATUS_EVENT);},()=>{pending.delete(url);markArtworkFailed(url);});
  return job;
}
