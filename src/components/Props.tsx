import { ART, ART_GRID, WAND_FILM } from '../art';
import type { BubbleSnapshot } from '../types';
import { ArtImage, useArtwork } from './Artwork';

export function HangingTag({src}:{src:string}){
  const tag=ART_GRID.tag;
  return <span className="polished-tag" style={{left:`${tag.left*100}%`,top:`${tag.top*100}%`,width:`${tag.widthRatio*100}%`,height:'100%'}}>
    <ArtImage className="tag-art" src={ART.bottleTag} alt="" draggable="false"/>
    <span className="tag-image-window" style={{left:`${tag.imageX/tag.width*100}%`,top:`${tag.imageY/tag.height*100}%`,width:`${tag.imageWidth/tag.width*100}%`,height:`${tag.imageHeight/tag.height*100}%`}}><ArtImage src={src} alt="瓶颈挂牌原图" draggable="false"/></span>
  </span>;
}

/** Match the transparent opening in the original 10 × 31 wand sprite. */
export function WandFilm(){
  return <svg className="wand-film" viewBox="0 0 10 31" aria-hidden="true" shapeRendering="crispEdges">
    {WAND_FILM.map(part => <path key={part.path} d={part.path} fill={part.color} fillOpacity={part.opacity}/>)}
  </svg>;
}

export function BottleArt({open=false}:{open?:boolean}){
  return <span className="bottle-art" data-lid={open?'open':'closed'}>
    <ArtImage className="bottle-body-art" src={ART.bottleBody} alt="绿色像素泡泡水瓶" draggable="false"/>
    <ArtImage className={`bottle-cap-art ${open?'cap-open':''}`} src={ART.bottleCap} alt="" draggable="false"/>
  </span>;
}

export function BottleMouth(){
  const b=ART_GRID.bottle;
  return <span className="bottle-mouth" aria-hidden="true" style={{left:`${b.mouthX/b.width*100}%`,top:`${b.mouthY/b.height*100}%`}}/>;
}

/** Only the supplied lower body hides the tool below the front rim. */
export function BottleFront(){
  return <ArtImage className="bottle-front-art" src={ART.bottleFront} alt="" aria-hidden="true" draggable="false"/>;
}

export function Funnel(){return <ArtImage src={ART.funnel} alt="漏斗" draggable="false"/>;}

export function Jar({bubble,open=false,large=false,releasing=false}:{bubble?:Pick<BubbleSnapshot,'variant'|'name'>;open?:boolean;large?:boolean;releasing?:boolean}){
  return <div className={`jar polished-jar ${open?'jar-open':''} ${large?'jar-large':''} ${releasing?'jar-releasing':''}`} data-lid={open?'open':'closed'}>
    <ArtImage className="jar-back-art" src={ART.jarBack} alt="" draggable="false"/>
    {bubble&&<div className="jar-contents"><ArtImage src={bubble.variant.url} alt={`${bubble.name}泡泡`} draggable="false"/></div>}
    <ArtImage className="jar-front-art" src={ART.jarFront} alt="" draggable="false"/>
    <ArtImage className="jar-cap-art" src={ART.jarLid} alt="" draggable="false"/>
  </div>;
}

export function WoodShelf(){
  const middle=useArtwork(ART.shelfMiddle);
  return <div className="wood-board" aria-hidden="true">
    <ArtImage className="wood-end" src={ART.shelfLeft} alt=""/>
    <span className="wood-middle" data-art-state={middle} style={{backgroundImage:middle==='ready'?`url("${ART.shelfMiddle}")`:undefined}}/>
    <ArtImage className="wood-end" src={ART.shelfRight} alt=""/>
  </div>;
}
