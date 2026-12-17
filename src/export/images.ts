import { ART } from '../art';
import { asset, RECIPES } from '../catalog';
import { bubbleName } from '../collection';
import type { BubbleSnapshot } from '../types';
import { EXTENDED_BEAD_COLORS, makePattern } from './pattern';
import { CHART_STYLE, drawChart } from './chart';
import { APP_NAME } from '../branding';
import { loadArtwork } from '../art-loader';

// Showcase-card footer remains independent from the approved chart signature/watermark.
export const EXPORT_BRANDING = {watermark:''};
export const loadImage=loadArtwork;
function canvas(width:number,height:number){
  const c=document.createElement('canvas');c.width=width;c.height=height;
  const ctx=c.getContext('2d');if(!ctx)throw new Error('当前设备暂时无法生成图片。');
  ctx.imageSmoothingEnabled=false;return {c,ctx};
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,maxWidth?:number){
  ctx.font=`${size}px Pixel, monospace`;
  if(maxWidth)while(ctx.measureText(value).width>maxWidth&&size>12){size--;ctx.font=`${size}px Pixel, monospace`;}
  ctx.fillText(value,x,y);
}
function watermark(ctx:CanvasRenderingContext2D,width:number,height:number){
  if(!EXPORT_BRANDING.watermark.trim())return;
  ctx.textAlign='center';ctx.fillStyle='#45646a';text(ctx,EXPORT_BRANDING.watermark,width/2,height-36,24,width-96);
}
export async function patternFor(bubble:BubbleSnapshot){
  const {width,height,url}=bubble.variant;
  if(width<1||height<1||width>256||height>256)throw new Error('图纸尺寸超出范围。');
  const image=await loadImage(url),{ctx}=canvas(width,height);
  ctx.drawImage(image,0,0,width,height);
  const authoredAddition=bubble.recipeId.startsWith('bubble-')&&RECIPES.some(recipe=>recipe.id===bubble.recipeId);
  const authoredDuckL=bubble.recipeId==='duck'&&bubble.variant.key==='L'&&url.split('?')[0]===ART.duckL.split('?')[0];
  return makePattern(width,height,ctx.getImageData(0,0,width,height).data,authoredAddition||authoredDuckL?{colors:EXTENDED_BEAD_COLORS,strict:true}:{});
}
export async function createPatternImage(bubble:BubbleSnapshot){
  await document.fonts?.load('24px Pixel');
  const [pattern,signature]=await Promise.all([patternFor(bubble),loadImage(asset(CHART_STYLE.signature.asset))]);
  return drawChart(pattern,signature).toDataURL('image/png');
}
export async function createShowcaseImage(bubble:BubbleSnapshot){
  await document.fonts?.load('32px Pixel');
  const [sea,back,front,lid,sprite]=await Promise.all([asset('sea.webp'),ART.jarBack,ART.jarFront,ART.jarLid,bubble.variant.url].map(loadImage));
  const {c,ctx}=canvas(1080,1440);
  const scale=Math.max(1080/sea.width,1440/sea.height),sw=sea.width*scale,sh=sea.height*scale;
  ctx.drawImage(sea,(1080-sw)/2,1440-sh,sw,sh);
  ctx.fillStyle='rgba(6,77,117,.4)';ctx.fillRect(0,0,1080,1440);
  ctx.fillStyle='#eaf4df';ctx.fillRect(72,128,936,1160);
  ctx.strokeStyle='#a1d8d1';ctx.lineWidth=8;ctx.strokeRect(88,144,904,1128);
  ctx.textAlign='center';ctx.fillStyle='#315d70';text(ctx,APP_NAME,540,238,44);
  const x=240,y=358,w=600,h=780;
  ctx.drawImage(back,x,y,w,h);
  const box={x:x+w*.175,y:y+h*21/52,w:w*.675,h:h*25/52};
  const unit=Math.max(1,Math.floor(Math.min(box.w/bubble.variant.width,box.h/bubble.variant.height)));
  const iw=bubble.variant.width*unit,ih=bubble.variant.height*unit;
  ctx.drawImage(sprite,box.x+(box.w-iw)/2,box.y+(box.h-ih)/2,iw,ih);
  ctx.drawImage(front,x,y,w,h);ctx.drawImage(lid,x,y,w,h);
  ctx.fillStyle='#315d70';text(ctx,bubbleName(bubble),540,1196,40,820);
  watermark(ctx,1080,1440);return c.toDataURL('image/png');
}
