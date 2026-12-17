import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { ART_RETRY_EVENT, ART_STATUS_EVENT, failedArtworkCount, hasFailedArtwork, loadArtwork, markArtworkFailed, retryArtwork } from '../art-loader';

export function useArtwork(src:string){
  const [state,setState]=useState({src,status:'loading'});
  useEffect(()=>{
    let active=true;
    const load=()=>{
      setState({src,status:'loading'});
      void loadArtwork(src).then(()=>{if(active)setState({src,status:'ready'});},()=>{if(active)setState({src,status:'failed'});});
    };
    const retry=()=>{if(hasFailedArtwork(src))load();};
    window.addEventListener(ART_RETRY_EVENT,retry);load();
    return()=>{active=false;window.removeEventListener(ART_RETRY_EVENT,retry);};
  },[src]);
  return state.src===src?state.status:'loading';
}

export function ArtImage({src='',...props}:ImgHTMLAttributes<HTMLImageElement>){
  const status=useArtwork(src);
  // Keep layout dimensions but don't hand failed URLs to a visible <img>.
  return <img {...props} src={status==='ready'?src:undefined} data-art-state={status} onError={event=>{
    event.currentTarget.dataset.artState='failed';markArtworkFailed(src);props.onError?.(event);
  }}/>;
}

export function ArtworkNotice(){
  const [count,setCount]=useState(failedArtworkCount);
  useEffect(()=>{
    const update=()=>setCount(failedArtworkCount());
    window.addEventListener(ART_STATUS_EVENT,update);update();
    return()=>window.removeEventListener(ART_STATUS_EVENT,update);
  },[]);
  if(!count)return null;
  return <aside className="artwork-notice" role="status"><span>部分图片没加载好</span><button type="button" className="pixel-button cream" onClick={retryArtwork}>重新加载图片</button></aside>;
}
