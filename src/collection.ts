import type { BubbleSnapshot, CollectionItem, CollectionShelf } from './types';
import { RECIPES } from './catalog';
export const JARS_PER_PAGE=12;
export const bubbleName=(bubble:BubbleSnapshot)=>bubble.customName||`${bubble.name} · ${bubble.variant.key}`;
export function firstEmptySlot(items:CollectionItem[],preferred?:number){
  const occupied=new Set(items.map(item=>item.slot));
  if(Number.isInteger(preferred)&&preferred!>=0&&!occupied.has(preferred!))return preferred!;
  let slot=0;
  while(occupied.has(slot))slot++;return slot;
}
/** Retain old browser collections and stable positions when upgrading the mock schema. */
export function normalizeShelf(data:unknown):CollectionShelf {
  const value=data as Partial<CollectionShelf>|null;
  const entries=Array.isArray(data)?data:Array.isArray(value?.items)?value.items:[];
  const items:CollectionItem[]=[];const ids=new Set<string>();const slots=new Set<number>();
  for(const raw of entries){
    const preset=RECIPES.find(recipe=>recipe.id===raw?.recipeId);
    const variant=preset?.variants.find(variant=>variant.key===raw?.variant?.key);
    if((!variant&&!raw?.variant?.url)||!raw.collectionId||ids.has(raw.id))continue;
    const slot=Number.isInteger(raw.slot)&&raw.slot>=0&&!slots.has(raw.slot)?raw.slot:firstEmptySlot(items);
    // Persisted preset URLs can belong to an older release or container root.
    // Resolve known artwork by recipe + size, preserving identity/name/slot.
    items.push({...raw,...(variant?{variant:{...variant},palette:[...preset!.palette]}:{}),slot});ids.add(raw.id);slots.add(slot);
  }
  const required=Math.floor(Math.max(-1,...items.map(item=>item.slot))/JARS_PER_PAGE)+1;
  const saved=Number.isInteger(value?.pageCount)&&value!.pageCount!>0?value!.pageCount!:1;
  return {items:items.sort((a,b)=>a.slot-b.slot),pageCount:Math.max(1,saved,required)};
}
