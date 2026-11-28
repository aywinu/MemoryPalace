import type { ModelSearchResult } from '@memory-palace/shared';
export interface LibraryEntry { key: string; name: string; pack: string; path: string; tags: string[]; animations: string[]; skinned: boolean; bytes: number; rawSize: [number,number,number] }
let manifest: readonly LibraryEntry[] = [];
let loading: Promise<readonly LibraryEntry[]> | undefined;
export function setModelLibrary(entries: readonly LibraryEntry[]): void {
  if(entries.some(e=>!/^\/assets\/models\/[\w./ -]+\.(glb|gltf)$/i.test(e.path)||e.path.includes('..')||e.rawSize.some(n=>!Number.isFinite(n)||n<0))) throw new Error('Invalid local model manifest');
  // The downloaded index rounds to millimetres, so very thin assets contain zero extents.
  manifest=entries.map(e=>({...e,rawSize:e.rawSize.map(n=>Math.max(0.001,n)) as [number,number,number]}));
}
export function getModelLibrary(): readonly LibraryEntry[] { return manifest; }
/** Same-origin static asset only. One successful request per browser session; failures can retry. */
export function loadModelLibrary(): Promise<readonly LibraryEntry[]> {
  if(manifest.length) return Promise.resolve(manifest);
  loading ??= fetch('/assets/model-library.json').then(async r=>{if(!r.ok)throw new Error('Model library unavailable');const data=await r.json() as {models: LibraryEntry[]};setModelLibrary(data.models);return manifest;}).catch(e=>{loading=undefined;throw e;});
  return loading;
}
const aliases: Record<string,string[]>={idle:['idle','standing'],walk:['walk'],run:['run','gallop'],eat:['eat','graze'],attack:['attack','punch','bite'],jump:['jump'],death:['death','die'],sit:['sit'],wave:['wave'],cheer:['cheer','dance'],swim:['swim'],fly:['fly','flight']};
export function resolveAnimation(clips: readonly string[], requested='idle'): string | undefined {
  const exact=clips.find(c=>c.toLowerCase()===requested.toLowerCase());if(exact)return exact;
  const terms=aliases[requested.toLowerCase()]??[requested.toLowerCase()];
  return [...clips].sort((a,b)=>a.length-b.length||a.localeCompare(b)).find(c=>terms.some(t=>c.split('|').at(-1)!.toLowerCase().includes(t)));
}
export function animationAliases(clips: readonly string[]): string[] { return Object.keys(aliases).filter(a=>resolveAnimation(clips,a)); }
function tokens(s:string):string[]{return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);}
function editDistance(a:string,b:string):number {let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]!+1,row[j]!+1,row[j-1]!+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length]!;}
export function searchModels(entries:readonly LibraryEntry[],query:string,limit=5):ModelSearchResult[]{
  const words=tokens(query);
  return entries.map(e=>{const name=tokens(e.name),tags=tokens([e.key,e.pack,...e.tags].join(' '));const score=words.reduce((n,w)=>n+(name.includes(w)?20:tags.includes(w)?8:tags.some(t=>t.includes(w)||w.includes(t))?3:0),0);return {e,score,distance:editDistance(words.join('-'),tokens(e.name).join('-'))};})
    .sort((a,b)=>b.score-a.score||a.distance-b.distance||a.e.key.localeCompare(b.e.key)).slice(0,Math.max(1,Math.min(10,limit)))
    .map(({e})=>({key:e.key,name:e.name,animations:animationAliases(e.animations),size:e.rawSize}));
}
