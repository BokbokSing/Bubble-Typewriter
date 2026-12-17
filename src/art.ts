/** First-frame artwork exported at 10x; all layout and gameplay sizes stay logical. */
import polishedArt from './manifests/polished.json';
import { asset } from './art-path';
const polished=(name:string)=>asset(`polished/${name}.png`);
const duckL=polishedArt.files.find(file=>file.file==='duck-l.png')!;
const bottleRevision=polishedArt.sourceSha256['bubble-bottle.aseprite'].slice(0,12);
/** Shared by the live SVG and the PNG renderer, in the wand's 10 × 31 grid. */
export const WAND_FILM = [
  { path: 'M4 3h2v2h1v4H6v1H4V9H3V5h1z', color: '#a8d9ec', opacity: .72 },
  { path: 'M4 3h2v2H4z', color: '#d5c2f1', opacity: .65 },
  { path: 'M3 8h4v1H6v1H4V9H3z', color: '#92dccc', opacity: .65 },
  { path: 'M4 4h1v1H4zM3 5h1v2H3z', color: '#efffff', opacity: .85 },
] as const;
export const ART={
  bottleBody:polished('bottle-body'),bottleCap:polished('bottle-cap'),bottleFront:polished('bottle-front'),
  funnel:polished('funnel'),hangingTag:polished('hanging-tag'),hangingTagCard:polished('hanging-tag-card'),
  bottleTag:`${polished('bottle-tag')}?v=${bottleRevision}`,
  jarBack:polished('jar-back'),jarFront:polished('jar-front'),jarLid:polished('jar-lid'),
  shelfLeft:polished('shelf-left'),shelfMiddle:polished('shelf-middle'),shelfRight:polished('shelf-right'),
  duckS:polished('duck-s'),duckM:polished('duck-m'),
  duckL:`${polished('duck-l')}?v=${polishedArt.sourceSha256['duck-l.aseprite'].slice(0,12)}`,
};
export const ART_GRID={
  duckL:{width:duckL.nativeWidth,height:duckL.nativeHeight},
  bottle:{width:24,height:42,mouthX:12,mouthY:6.5,openingWidth:6,frontY:8},
  funnel:{width:40,height:25,outletX:20.5,outletY:24},
  tag:{width:26,height:42,left:0,top:0,widthRatio:26/24,imageX:17,imageY:25,imageWidth:5,imageHeight:7},
} as const;
