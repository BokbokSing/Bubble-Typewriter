import { burstPose, interiorOpacity, INTERIOR_LIFE, SPARK_CONTAIN, type BurstPiece, type BurstShape } from './burst';

interface Tile {x:number;y:number}
export interface BurstArtwork {
  interior:HTMLCanvasElement;mask:HTMLCanvasElement;atlas:HTMLCanvasElement;
  scratch:HTMLCanvasElement;tiles:Tile[];
}
export interface ShapeBurst {
  x:number;y:number;pixel:number;age:number;duration:number;image:CanvasImageSource;
  shape:BurstShape;artwork?:BurstArtwork;pieces:BurstPiece[];reducedMotion:boolean;
}

function canvas(width:number,height:number){
  const result=document.createElement('canvas');result.width=width;result.height=height;return result;
}

/** Cache exact, individually masked contour fragments in one small atlas.
 * Drawing a fragment's bounding box must never pull in other source pixels. */
export function prepareBurstArtwork(shape:BurstShape):BurstArtwork|undefined{
  const {width,height,rgba}=shape;if(!rgba)return;
  const interior=canvas(width,height),mask=canvas(width,height),scratch=canvas(width,height);
  const interiorContext=interior.getContext('2d'),maskContext=mask.getContext('2d');
  if(!interiorContext||!maskContext)return;
  const inside=interiorContext.createImageData(width,height),silhouette=maskContext.createImageData(width,height);
  for(const index of shape.interior)inside.data.set(rgba.subarray(index*4,index*4+4),index*4);
  // Binary coverage avoids squaring partial source alpha on the stationary layer.
  for(let i=3;i<rgba.length;i+=4)if(rgba[i])silhouette.data[i]=255;
  interiorContext.putImageData(inside,0,0);maskContext.putImageData(silhouette,0,0);
  const atlasWidth=Math.max(128,...shape.pieces.map(piece=>piece.width+2)),tiles:Tile[]=[];
  let x=0,y=0,rowHeight=0;
  for(const piece of shape.pieces){
    if(x+piece.width+2>atlasWidth){x=0;y+=rowHeight;rowHeight=0;}
    tiles.push({x:x+1,y:y+1});x+=piece.width+2;rowHeight=Math.max(rowHeight,piece.height+2);
  }
  const atlas=canvas(atlasWidth,Math.max(1,y+rowHeight)),context=atlas.getContext('2d');if(!context)return;
  const data=context.createImageData(atlas.width,atlas.height);
  shape.pieces.forEach((piece,i)=>{
    const tile=tiles[i];
    for(const index of piece.pixels){
      const target=(tile.y+Math.floor(index/width)-piece.sy)*atlas.width+tile.x+index%width-piece.sx;
      data.data.set(rgba.subarray(index*4,index*4+4),target*4);
    }
  });
  context.putImageData(data,0,0);
  return {interior,mask,atlas,scratch,tiles};
}

export function drawBurst(ctx:CanvasRenderingContext2D,burst:ShapeBurst,pixel:number){
  const {shape,artwork,image,age}=burst;
  const unit=burst.pixel/pixel,left=burst.x/pixel-shape.width*unit/2,top=burst.y/pixel-shape.height*unit/2;
  if(age>=burst.duration)return;
  ctx.save();ctx.imageSmoothingEnabled=false;
  if(burst.reducedMotion||!artwork||age===0){
    ctx.globalAlpha=age===0?1:Math.max(0,1-age/burst.duration);
    ctx.drawImage(image,left,top,shape.width*unit,shape.height*unit);
    ctx.restore();return;
  }
  if(age<INTERIOR_LIFE){
    const inside=artwork.scratch.getContext('2d')!;
    inside.clearRect(0,0,shape.width,shape.height);inside.imageSmoothingEnabled=false;
    inside.globalAlpha=interiorOpacity(age);inside.drawImage(artwork.interior,0,0);
    for(const piece of burst.pieces){
      if(piece.edge||age>=piece.life||(piece.spark&&age>=SPARK_CONTAIN))continue;
      const pose=burstPose(piece,age);inside.globalAlpha=pose.opacity;
      inside.drawImage(artwork.interior,piece.sx,piece.sy,1,1,
        piece.sx+pose.dx/burst.pixel+(1-pose.scale)/2,piece.sy+pose.dy/burst.pixel+(1-pose.scale)/2,pose.scale,pose.scale);
    }
    // Clip the entire particle footprint, not just its center or the sprite's
    // rectangle. Holes, concavities and thin tips stay protected from frame one.
    inside.globalAlpha=1;inside.globalCompositeOperation='destination-in';inside.drawImage(artwork.mask,0,0);
    inside.globalCompositeOperation='source-over';
    ctx.drawImage(artwork.scratch,left,top,shape.width*unit,shape.height*unit);
  }
  for(const piece of burst.pieces){
    if(piece.spark){
      if(age<SPARK_CONTAIN||age>=piece.life)continue;
      const pose=burstPose(piece,age);ctx.globalAlpha=pose.opacity;
      ctx.drawImage(artwork.interior,piece.sx,piece.sy,1,1,
        left+piece.sx*unit+pose.dx/pixel+unit*(1-pose.scale)/2,
        top+piece.sy*unit+pose.dy/pixel+unit*(1-pose.scale)/2,unit*pose.scale,unit*pose.scale);
      continue;
    }
    if(!piece.edge||age>=piece.life)continue;
    const pose=burstPose(piece,age),tile=artwork.tiles[piece.tile];
    const w=piece.width*unit,h=piece.height*unit;ctx.globalAlpha=pose.opacity;
    ctx.drawImage(artwork.atlas,tile.x,tile.y,piece.width,piece.height,
      left+piece.sx*unit+pose.dx/pixel+w*(1-pose.scale)/2,
      top+piece.sy*unit+pose.dy/pixel+h*(1-pose.scale)/2,w*pose.scale,h*pose.scale);
  }
  ctx.restore();
}
