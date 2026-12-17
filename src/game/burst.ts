import type { SizeKey } from '../types';

export const BURST_STYLES={
  S:{pieces:40,sparks:5,speed:72,duration:.24},
  M:{pieces:85,sparks:8,speed:96,duration:.30},
  L:{pieces:155,sparks:12,speed:120,duration:.36},
} as const;
export const BURST_BUDGET=900;
export const INTERIOR_FADE=.09;
export const INTERIOR_LIFE=.14;
export const SPARK_CONTAIN=.06;
export const SPARK_LIFE=.22;
export interface ShapePiece {
  sx:number;sy:number;width:number;height:number;cx:number;cy:number;
  nx:number;ny:number;pixels:number[];
}
export interface BurstShape {
  width:number;height:number;cx:number;cy:number;pieces:ShapePiece[];
  interior:number[];rgba?:Uint8ClampedArray;
}
export interface BurstPiece extends ShapePiece {
  edge:boolean;spark:boolean;tile:number;vx:number;vy:number;life:number;
}

/** Only the one-pixel alpha boundary breaks into short contour segments.
 * The interior stays a single fading layer; no rectangular tile grid is used. */
export function splitBurstShape(width:number,height:number,rgba:ArrayLike<number>|undefined,limit:number):BurstShape{
  const shape:BurstShape={width,height,cx:width/2,cy:height/2,pieces:[],interior:[],rgba:rgba?Uint8ClampedArray.from(rgba):undefined};
  // An unreadable remote image gets a simple fade, never a guessed silhouette.
  if(!rgba)return shape;
  const alpha=(x:number,y:number)=>x<0||y<0||x>=width||y>=height?0:rgba[(y*width+x)*4+3];
  const edges:number[]=[],boundary=new Uint8Array(width*height);
  let weight=0,sumX=0,sumY=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const a=alpha(x,y);if(!a)continue;
    weight+=a;sumX+=(x+.5)*a;sumY+=(y+.5)*a;
    let edge=false;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(!alpha(x+dx,y+dy))edge=true;
    const index=y*width+x;
    if(edge){boundary[index]=1;edges.push(index);}else shape.interior.push(index);
  }
  if(!weight)return shape;
  shape.cx=sumX/weight;shape.cy=sumY/weight;
  const edgeLimit=Math.max(1,limit-Math.floor(limit*.25));
  const segmentLength=Math.max(1,Math.ceil(edges.length/edgeLimit));
  const visited=new Uint8Array(width*height),groups:number[][]=[];
  for(const start of edges){
    if(visited[start])continue;
    const group:number[]=[],queue=[start];
    // Vary segment length along the contour, avoiding evenly spaced seams.
    const length=Math.max(1,Math.round(segmentLength*(.7+((start*17)%101)/100*.6)));
    while(queue.length&&group.length<length){
      const index=queue.shift()!;if(visited[index])continue;
      visited[index]=1;group.push(index);
      const x=index%width,y=Math.floor(index/width);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const xx=x+dx,yy=y+dy,next=yy*width+xx;
        if(xx>=0&&xx<width&&yy>=0&&yy<height&&boundary[next]&&!visited[next])queue.push(next);
      }
    }
    groups.push(group);
  }
  const makePiece=(pixels:number[]):ShapePiece=>{
    let left=width,top=height,right=0,bottom=0,w=0,cx=0,cy=0,nx=0,ny=0;
    for(const index of pixels){
      const x=index%width,y=Math.floor(index/width),a=alpha(x,y);
      left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
      w+=a;cx+=(x+.5)*a;cy+=(y+.5)*a;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(!alpha(x+dx,y+dy)){nx+=dx;ny+=dy;}
    }
    return {sx:left,sy:top,width:right-left+1,height:bottom-top+1,cx:cx/w,cy:cy/w,nx,ny,pixels};
  };
  shape.pieces=groups.map(makePiece);
  // Tiny disconnected tips can add segments. Merge nearest segments, keeping
  // their exact pixel masks rather than filling the intervening rectangle.
  while(shape.pieces.length>edgeLimit){
    let a=0,b=1,nearest=Infinity;
    for(let i=0;i<shape.pieces.length;i++)for(let j=i+1;j<shape.pieces.length;j++){
      const first=shape.pieces[i],second=shape.pieces[j];
      const distance=(first.cx-second.cx)**2+(first.cy-second.cy)**2;
      if(distance<nearest){nearest=distance;a=i;b=j;}
    }
    shape.pieces[a]=makePiece([...shape.pieces[a].pixels,...shape.pieces[b].pixels]);shape.pieces.splice(b,1);
  }
  return shape;
}

export function launchBurst(shape:BurstShape,size:SizeKey,reducedMotion=false,random=Math.random):BurstPiece[]{
  if(reducedMotion||!shape.rgba)return [];
  const style=BURST_STYLES[size];
  const pieces:BurstPiece[]=shape.pieces.map((piece,tile)=>{
    const dx=piece.cx-shape.cx,dy=piece.cy-shape.cy;
    const normal=Math.hypot(piece.nx,piece.ny),radial=Math.max(1,Math.hypot(dx,dy));
    const nx=(normal?piece.nx/normal:dx/radial)*.8+dx/radial*.2;
    const ny=(normal?piece.ny/normal:dy/radial)*.8+dy/radial*.2;
    const angle=Math.atan2(ny,nx)+(random()-.5)*1.8,speed=style.speed*(.35+random()*.65);
    return {...piece,edge:true,spark:false,tile,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
      life:style.duration*(.7+random()*.3)};
  });
  // Reserve a few motes for actual chromatic source colors. Balance color groups
  // so large white highlights or blue fills cannot crowd out lavender and mint.
  const colors=new Map<string,number[]>();
  for(const index of shape.interior){
    const [r,g,b,a]=shape.rgba.subarray(index*4,index*4+4);
    if(a<128||Math.max(r,g,b)-Math.min(r,g,b)<24)continue;
    const key=`${r},${g},${b}`,group=colors.get(key)??[];group.push(index);colors.set(key,group);
  }
  const groups=[...colors.values()];
  for(let i=groups.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[groups[i],groups[j]]=[groups[j],groups[i]];}
  const count=Math.min(shape.interior.length,Math.floor(style.pieces*.25)),chosen=new Set<number>();
  const addMote=(index:number,spark:boolean)=>{
    chosen.add(index);
    const x=index%shape.width,y=Math.floor(index/shape.width);
    const angle=spark?Math.atan2(y+.5-shape.cy,x+.5-shape.cx)+(random()-.5)*1.8:random()*Math.PI*2;
    const speed=spark?style.speed*(.5+random()*.4):18+random()*34;
    pieces.push({sx:x,sy:y,width:1,height:1,cx:x+.5,cy:y+.5,nx:0,ny:0,pixels:[index],edge:false,spark,tile:-1,
      vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:spark ? .16+random()*(SPARK_LIFE-.16) : .07+random()*(INTERIOR_LIFE-.07)});
  };
  for(let i=0;i<Math.min(count,style.sparks)&&groups.length;i++){
    const group=groups.shift()!,j=Math.floor(random()*group.length);
    addMote(group.splice(j,1)[0],true);if(group.length)groups.push(group);
  }
  // Remaining interior motes dissolve within 140 ms, fully masked throughout.
  const candidates=shape.interior.filter(index=>!chosen.has(index)),remaining=count-chosen.size;
  for(let i=0;i<remaining;i++){
    const j=i+Math.floor(random()*(candidates.length-i));
    [candidates[i],candidates[j]]=[candidates[j],candidates[i]];addMote(candidates[i],false);
  }
  return pieces;
}

export function interiorOpacity(age:number){return Math.max(0,1-Math.max(0,age)/INTERIOR_FADE)**2;}

/** A short impulse in a random direction, with strong drag and no curling or
 * oscillation. Even the largest fragments travel less than nine CSS pixels. */
export function burstPose(piece:BurstPiece,age:number){
  const elapsed=Math.max(0,age),t=Math.min(1,elapsed/piece.life);
  const travel=(1-Math.exp(-14*elapsed))/14;
  return {
    dx:piece.vx*travel,dy:piece.vy*travel,
    opacity:piece.edge?(1-t)**.9:piece.spark?Math.min(1,elapsed/.016)*.95*(1-t)**.7:t>=1?0:.65*Math.sin(Math.PI*t)*(1-t),
    // Two native pixels keep the few color accents readable on the blue sea.
    scale:piece.spark?2:piece.edge?1-.4*Math.max(0,(t-.6)/.4):1,
  };
}
