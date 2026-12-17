import icons from './manifests/icons.json';

const artwork = new Map(icons.assets.map(icon => [icon.id, icon]));

export function Icon({name,size=20,fit=false}:{name:string;size?:number;fit?:boolean}) {
  const icon = artwork.get(name) ?? artwork.get('sparkle')!;
  const [left,top,right,bottom]=icon.bounds;
  // Equal visual size despite different amounts of transparent source padding.
  const extent=Math.max(right-left,bottom-top)*1.2;
  const viewBox=fit?`${(left+right-extent)/2} ${(top+bottom-extent)/2} ${extent} ${extent}`:`0 0 ${icon.width} ${icon.height}`;
  return <svg width={size} height={size} viewBox={viewBox} shapeRendering="crispEdges" aria-hidden="true" data-icon={icon.id}>
    {icon.paths.map(path => <path key={path.color} fill={icon.paths.length===1?'currentColor':path.color} d={path.d}/>)}
  </svg>;
}
