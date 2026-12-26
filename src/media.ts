export const photoCategories = ['Team photos','Game action','Championships','Sponsors','Ballparks','Community & events','Logos & branding','Other'] as const
export const photoDivisions = ['Junior Rally Cap','Senior Rally Cap','Rally Cap','11U','13U','15U','18U','All divisions'] as const
export type PhotoTags = {category:string;division:string;season:number|null}
export const emptyTags:PhotoTags = {category:'',division:'',season:null}
export type PhotoChoice = {path:string;name:string;alt:string;tags:PhotoTags;createdAt?:string;builtin?:boolean}
export const photoPageSize=12

// Keep the tag vocabulary small and consistent even when clients submit directly to the API.
export function validatePhotoTags(value:unknown):PhotoTags {
 if(value===undefined)return {...emptyTags}
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid photo tags.')
 const input=value as Partial<PhotoTags>
 const category=input.category??'',division=input.division??'',season=input.season??null
 if(typeof category!=='string'||(category!==''&&!photoCategories.some(c=>c===category)))throw Error('Choose a valid photo category.')
 if(typeof division!=='string'||(division!==''&&!photoDivisions.some(d=>d===division)))throw Error('Choose a valid photo division.')
 if(season!==null&&(typeof season!=='number'||!Number.isInteger(season)||season<1900||season>2100))throw Error('Enter a season between 1900 and 2100.')
 return {category,division,season}
}
export type PhotoFilters = {query:string;category:string;division:string;season:string;sort:'recent'|'name';source:'all'|'uploaded'|'builtin'}
export const defaultPhotoFilters:PhotoFilters={query:'',category:'',division:'',season:'',sort:'recent',source:'all'}
export const photoTagLabels=(tags:PhotoTags)=>[tags.category,tags.division,tags.season===null?'':String(tags.season)].filter(Boolean)
export function filterPhotos<T extends PhotoChoice>(items:readonly T[],filters:PhotoFilters):T[]{
 const terms=filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean)
 return items.filter(item=>{
  const {tags}=item
  const searchable=[item.name,item.alt,...photoTagLabels(tags)].join(' ').toLowerCase()
  return terms.every(term=>searchable.includes(term))&&(!filters.category||(filters.category==='untagged'?!photoTagLabels(tags).length:tags.category===filters.category))&&(!filters.division||tags.division===filters.division)&&(!filters.season||String(tags.season)===filters.season)&&(filters.source==='all'||(filters.source==='builtin'?!!item.builtin:!item.builtin))
 }).sort((a,b)=>filters.sort==='name'?a.name.localeCompare(b.name)||a.path.localeCompare(b.path):(b.createdAt??'').localeCompare(a.createdAt??'')||a.path.localeCompare(b.path))
}
export function photoPage<T>(items:readonly T[],requestedPage:number){
 const pages=Math.max(1,Math.ceil(items.length/photoPageSize)),page=Math.max(0,Math.min(requestedPage,pages-1))
 return {page,pages,items:items.slice(page*photoPageSize,(page+1)*photoPageSize),total:items.length}
}
