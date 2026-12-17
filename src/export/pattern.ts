/** The authors' fixed bubble palette, not an automatically selected MARD palette. */
export const BEAD_COLORS = [
  {hex:'#FEFFFF',code:'H2'}, {hex:'#DFC2F8',code:'D26'}, {hex:'#7CC4FF',code:'C24'},
  {hex:'#858EDD',code:'D2'}, {hex:'#67B4BE',code:'C22'}, {hex:'#95D3C2',code:'B10'},
  {hex:'#C4D4F6',code:'D17'},
] as const;
export interface BeadColor {hex:string;code:string}
/** Additional source colors confirmed by the artist; two shades may share a bead code. */
export const EXTENDED_BEAD_COLORS:readonly BeadColor[]=[...BEAD_COLORS,
  {hex:'#50AAF0',code:'C6'},{hex:'#3DA3F0',code:'C6'},{hex:'#3677D2',code:'C7'},
];
export class UnmappedBeadColorsError extends Error {
  constructor(public readonly colors:string[]){super('这份图纸还有待确认的 MARD 色号，校色完成后即可下载。');}
}
function lab(r:number,g:number,b:number){
  const linear=(n:number)=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;};
  const [R,G,B]=[r,g,b].map(linear);
  const f=(t:number)=>t>.008856?Math.cbrt(t):7.787*t+16/116;
  const x=f((.4124564*R+.3575761*G+.1804375*B)/.95047);
  const y=f(.2126729*R+.7151522*G+.072175*B);
  const z=f((.0193339*R+.119192*G+.9503041*B)/1.08883);
  return [116*y-16,500*(x-y),200*(y-z)];
}
export interface BeadPattern {width:number;height:number;cells:(number|null)[];counts:number[];total:number;normalizedPixels:number;colors:readonly BeadColor[]}
export function makePattern(width:number,height:number,rgba:ArrayLike<number>,options:{colors?:readonly BeadColor[];strict?:boolean}={}):BeadPattern {
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>256||height>256||rgba.length!==width*height*4)throw new Error('图纸尺寸无效。');
  // All export paths, including older collection snapshots and web-generated
  // recipes, must recognise the same confirmed colors before any approximation.
  const colors=options.colors||EXTENDED_BEAD_COLORS;
  const paletteLab=colors.map(c=>lab(...([1,3,5].map(i=>parseInt(c.hex.slice(i,i+2),16)) as [number,number,number])));
  const counts=colors.map(()=>0),cells:(number|null)[]=[],cache=new Map<string,number>(),unmapped=new Set<string>();let normalizedPixels=0;
  for(let i=0;i<rgba.length;i+=4){
    if(rgba[i+3]<128){cells.push(null);continue;}
    const rgb=[rgba[i],rgba[i+1],rgba[i+2]] as [number,number,number];
    const hex='#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
    let color=cache.get(hex);
    if(color===undefined){
      color=colors.findIndex(c=>c.hex===hex);
      if(color<0&&options.strict){unmapped.add(hex);cells.push(null);continue;}
      if(color<0){const value=lab(...rgb);let min=Infinity;paletteLab.forEach((p,j)=>{const d=p.reduce((sum,n,k)=>sum+(n-value[k])**2,0);if(d<min){min=d;color=j;}});}
      cache.set(hex,color);
    }
    if(colors[color].hex!==hex)normalizedPixels++;
    cells.push(color);counts[color]++;
  }
  if(unmapped.size)throw new UnmappedBeadColorsError([...unmapped].sort());
  return {width,height,cells,counts,total:counts.reduce((a,b)=>a+b,0),normalizedPixels,colors};
}
