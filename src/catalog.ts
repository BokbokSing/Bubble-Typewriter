import type { Recipe, SizeKey } from './types';
import { ART, ART_GRID } from './art';
import additions from './manifests/presets.json';
import icons from './manifests/icons.json';
import { asset } from './art-path';
export { asset } from './art-path';
const presetRevisions=new Map(Object.entries(additions.sourceSha256).map(([source,hash])=>[
  'bubble-'+source.split('/').slice(-2)[0].replace(/^bubble /,'').replace(/ /g,'-'),hash.slice(0,12),
]));
const presetAsset=(id:string,file:string)=>asset(file)+(presetRevisions.has(id)?`?v=${presetRevisions.get(id)}`:'');
const palette = ['#feffff', '#dfc2f8', '#7cc4ff', '#858edd', '#67b4be', '#95d3c2', '#c4d4f6'];
export const RECIPES: Recipe[] = [
  { id:'jellyfish', name:'水母', description:'一朵软乎乎的海底云', reference:asset('jellyfish-reference.webp'), palette,
    variants:[{key:'S',width:13,height:15,url:asset('jellyfish-s.png')},{key:'M',width:19,height:23,url:asset('jellyfish-m.png')},{key:'L',width:40,height:40,url:asset('jellyfish-l.png')}] },
  { id:'butterfly', name:'蝴蝶', description:'把一小片春天吹进海里', reference:asset('butterfly-l.png'), palette,
    variants:[{key:'S',width:13,height:14,url:asset('butterfly-s.png')},{key:'M',width:24,height:24,url:asset('butterfly-m.png')},{key:'L',width:45,height:45,url:asset('butterfly-l.png')}] },
  { id:'duck', name:'鸭子', description:'今天也要慢悠悠地游', reference:ART.duckL, palette,
    variants:[{key:'S',width:17,height:16,url:ART.duckS},{key:'M',width:27,height:25,url:ART.duckM},{key:'L',...ART_GRID.duckL,url:ART.duckL}] },
  ...additions.recipes.map(r=>({id:r.id,name:r.name,description:'',authorId:'pixel-fiber-ball' as const,
    reference:presetAsset(r.id,r.variants[r.variants.length-1].file),palette:r.palette,
    variants:r.variants.map(v=>({key:v.key as SizeKey,width:v.width,height:v.height,url:presetAsset(r.id,v.file)}))})),
];
const randomIcon=icons.assets.find(icon=>icon.id==='random')!;
const randomIconUrl=asset(`icons/${randomIcon.file}?v=${randomIcon.revision}`);
export const RANDOM_RECIPE:Recipe={id:'random',name:'随机',description:'',reference:randomIconUrl,palette,
  variants:(['S','M','L'] as const).map(key=>({key,width:randomIcon.width,height:randomIcon.height,url:randomIconUrl}))};
export const isRandomRecipe=(recipe:Recipe)=>recipe.id===RANDOM_RECIPE.id;
export function randomRecipe(catalog:Recipe[],sample=Math.random()):Recipe{
  const presets=catalog.filter(r=>!isRandomRecipe(r)&&!r.id.startsWith('custom-'));
  if(!presets.length)throw new Error('暂无可用的预设泡泡。');
  return presets[Math.min(presets.length-1,Math.max(0,Math.floor(sample*presets.length)))];
}
