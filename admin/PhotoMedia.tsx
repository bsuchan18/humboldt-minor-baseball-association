import {useEffect,useId,useRef,useState} from 'react'
import {builtinPhotos,maxPhotoBytes,maxPhotos,type MediaItem} from '../src/content'
import {defaultPhotoFilters,emptyTags,filterPhotos,photoCategories,photoDivisions,photoPage,photoTagLabels,type PhotoChoice,type PhotoFilters,type PhotoTags} from '../src/media'
import {stripWebpMetadata} from '../src/webp'

export type Library={items:MediaItem[];limit:number;maxBytes:number;usedBytes:number;uploaded?:MediaItem}
export const builtins:PhotoChoice[]=builtinPhotos.map((path,i)=>({path,name:['Dodgers team huddle','2024 11U champions','HMBA crest'][i],alt:['Humboldt Dodgers team huddle','Humboldt Dodgers championship team','HMBA crest'][i],builtin:true,tags:{category:['Team photos','Championships','Logos & branding'][i],division:i===1?'11U':'',season:i===1?2024:null}}))
export const imgSrc=(path:string)=>'/'+path+(path.startsWith('assets/uploads/')?'?preview=1':'')
export const moneyKB=(bytes:number)=>`${Math.ceil(bytes/1000)} KB`
export async function api<T>(endpoint:string,body?:unknown):Promise<T>{
 const res=await fetch('/api/'+endpoint,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Demo-Role':'Editor'},body:body?JSON.stringify(body):undefined,cache:'no-store'})
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Please sign in again, then reload the dashboard.')
 const data=await res.json() as T&{error?:string};if(!res.ok)throw Error(data.error||'Unable to save your changes.');return data
}

export function TagFields({tags,onChange}:{tags:PhotoTags;onChange:(tags:PhotoTags)=>void}){
 return <div className="photo-tag-fields"><p>Optional tags <small>Make this photo easier to find later.</small></p><div className="photo-filter-grid">
  <label>Category<select value={tags.category} onChange={e=>onChange({...tags,category:e.target.value})}><option value="">No category</option>{photoCategories.map(c=><option key={c}>{c}</option>)}</select></label>
  <label>Division<select value={tags.division} onChange={e=>onChange({...tags,division:e.target.value})}><option value="">No division</option>{photoDivisions.map(d=><option key={d}>{d}</option>)}</select></label>
  <label>Season<input type="number" min={1900} max={2100} step={1} inputMode="numeric" placeholder="e.g. 2027" value={tags.season??''} onChange={e=>onChange({...tags,season:e.target.value===''?null:Number(e.target.value)})}/></label>
 </div></div>
}
export const validSeason=(tags:PhotoTags)=>tags.season===null||(Number.isInteger(tags.season)&&tags.season>=1900&&tags.season<=2100)
export function TagLabels({tags}:{tags:PhotoTags}){const labels=photoTagLabels(tags);return labels.length?<div className="photo-tags">{labels.map((tag,i)=><span key={i}>{tag}</span>)}</div>:<small className="photo-untagged">No tags yet</small>}

export function usePhotoBrowser<T extends PhotoChoice>(photos:readonly T[]){
 const [filters,setFilters]=useState<PhotoFilters>(defaultPhotoFilters),[page,setPage]=useState(0)
 const change=(next:PhotoFilters)=>{setFilters(next);setPage(0)}
 const results=photoPage(filterPhotos(photos,filters),page)
 return {filters,change,results,setPage,reset:()=>change(defaultPhotoFilters)}
}
export function PhotoFilterBar({photos,filters,onChange}:{photos:readonly PhotoChoice[];filters:PhotoFilters;onChange:(filters:PhotoFilters)=>void}){
 const seasons=[...new Set(photos.flatMap(p=>p.tags.season===null?[]:[p.tags.season]))].sort((a,b)=>b-a)
 const active=JSON.stringify(filters)!==JSON.stringify(defaultPhotoFilters)
 return <div className="photo-filters">
  <div className="photo-search-row"><label>Search photos<input type="search" value={filters.query} placeholder="Name, description or tags" onChange={e=>onChange({...filters,query:e.target.value})}/></label><label>Sort by<select value={filters.sort} onChange={e=>onChange({...filters,sort:e.target.value as PhotoFilters['sort']})}><option value="recent">Newest first</option><option value="name">Name A–Z</option></select></label></div>
  <div className="photo-filter-grid"><label>Category<select value={filters.category} onChange={e=>onChange({...filters,category:e.target.value})}><option value="">All categories</option>{photoCategories.map(c=><option key={c}>{c}</option>)}<option value="untagged">Untagged</option></select></label><label>Division<select value={filters.division} onChange={e=>onChange({...filters,division:e.target.value})}><option value="">Any division</option>{photoDivisions.map(d=><option key={d}>{d}</option>)}</select></label><label>Season<select value={filters.season} onChange={e=>onChange({...filters,season:e.target.value})}><option value="">Any season</option>{seasons.map(s=><option key={s}>{s}</option>)}</select></label></div>
  <div className="photo-filter-actions"><div className="photo-source" role="group" aria-label="Photo source">{(['all','uploaded','builtin'] as const).map(source=><button key={source} type="button" aria-pressed={filters.source===source} onClick={()=>onChange({...filters,source})}>{source==='all'?'All photos':source==='uploaded'?'Uploaded':'Built-in'}</button>)}</div>{active&&<button type="button" className="photo-clear" onClick={()=>onChange(defaultPhotoFilters)}>Clear filters</button>}</div>
 </div>
}
export function PhotoPagination({page,pages,total,onPage}:{page:number;pages:number;total:number;onPage:(page:number)=>void}){
 return <div className="photo-pagination"><small role="status">{total===0?'0 photos':`${total} ${total===1?'photo':'photos'} · Page ${page+1} of ${pages}`}</small>{pages>1&&<div><button type="button" className="secondary" disabled={page===0} onClick={()=>onPage(page-1)}>Previous</button><button type="button" className="secondary" disabled={page===pages-1} onClick={()=>onPage(page+1)}>Next</button></div>}</div>
}

async function optimize(file:File):Promise<Blob>{
 if(file.size>25_000_000)throw Error('Choose an image under 25 MB.');if(!/^image\//.test(file.type)||/svg|gif/i.test(file.type))throw Error('Choose a JPG, PNG or WebP photo.')
 const source=await createImageBitmap(file);try{let scale=Math.min(1,1600/Math.max(source.width,source.height));const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d');if(!ctx)throw Error('Your browser cannot resize this photo.')
 for(let attempt=0;attempt<5;attempt++){canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));ctx.drawImage(source,0,0,canvas.width,canvas.height);for(const quality of [.85,.72,.58]){const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(blob?.type==='image/webp'&&blob.size<=maxPhotoBytes){const clean=stripWebpMetadata(new Uint8Array(await blob.arrayBuffer()));return new Blob([clean],{type:'image/webp'})}}scale*=.75}
 throw Error('Could not optimize the photo. Choose a smaller image.')}finally{source.close()}
}
async function base64(blob:Blob){const bytes=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(raw)}
export function PhotoUploadForm({disabled=false,onUploaded,onPendingChange,onBusyChange}:{disabled?:boolean;onUploaded:(library:Library)=>void;onPendingChange:(value:boolean)=>void;onBusyChange?:(value:boolean)=>void}){
 const [name,setName]=useState(''),[alt,setAlt]=useState(''),[tags,setTags]=useState<PhotoTags>(emptyTags),[permission,setPermission]=useState(false),[photo,setPhoto]=useState<Blob>(),[preview,setPreview]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');const input=useRef<HTMLInputElement>(null)
 const pending=!!photo||busy
 useEffect(()=>{onPendingChange(pending);return()=>onPendingChange(false)},[pending,onPendingChange])
 useEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false)},[busy,onBusyChange])
 useEffect(()=>{if(!pending)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[pending])
 useEffect(()=>{if(!photo){setPreview('');return}const url=URL.createObjectURL(photo);setPreview(url);return()=>URL.revokeObjectURL(url)},[photo])
 function reset(){setPhoto(undefined);setName('');setAlt('');setTags(emptyTags);setPermission(false);setError('');if(input.current)input.current.value=''}
 async function choose(file?:File){if(!file)return;reset();setBusy(true);setName(file.name.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ').slice(0,120));try{setPhoto(await optimize(file))}catch(e){setError((e as Error).message||'Cannot read this image. Try a JPG or PNG.')}finally{setBusy(false)}}
 async function upload(){if(!photo)return;setBusy(true);setError('');try{const list=await api<Library>('media',{action:'upload',name,alt,tags,permission,image:await base64(photo)});reset();onUploaded(list)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <div className="photo-upload-form">
  <p>Photos are automatically resized and compressed. Original files stay on your device.</p>
  {error&&<div className="cms-error" role="alert">{error}</div>}
  <label className="cms-drop">Choose JPG, PNG or WebP<input ref={input} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||disabled} onChange={e=>void choose(e.target.files?.[0])}/></label>
  {photo&&preview&&<><img className="cms-upload-preview" src={preview} alt="Selected photo preview"/><small>{moneyKB(photo.size)} optimized image</small><label>Photo name<input value={name} maxLength={120} onChange={e=>setName(e.target.value)}/></label><label>Describe what is in the photo (alt text)<textarea rows={3} maxLength={180} value={alt} onChange={e=>setAlt(e.target.value)} placeholder="e.g. The 11U Dodgers team celebrating on the diamond"/></label><TagFields tags={tags} onChange={setTags}/><label className="cms-check"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)}/><span>I confirm HMBA has permission to publish this photo, including the necessary permissions for any youth shown.</span></label><button type="button" className="primary" disabled={disabled||busy||!name.trim()||!alt.trim()||!permission||!validSeason(tags)} onClick={()=>void upload()}>Add to photo library</button><button type="button" disabled={busy} onClick={reset}>Cancel upload</button></>}
  {busy&&<p role="status">Working…</p>}
 </div>
}

export function PhotoPicker({media,value,onChoose,onClose,onLibraryChange}:{media:MediaItem[];value:string;onChoose:(item:PhotoChoice|undefined)=>void;onClose:()=>void;onLibraryChange:(items:MediaItem[])=>void}){
 const dialog=useRef<HTMLDialogElement>(null),title=useId(),body=useRef<HTMLDivElement>(null)
 const [selected,setSelected]=useState(value),[mode,setMode]=useState<'browse'|'upload'>('browse'),[pending,setPending]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 const photos:PhotoChoice[]=[...media,...builtins],browser=usePhotoBrowser(photos),current=photos.find(p=>p.path===selected)
 useEffect(()=>{const el=dialog.current!;el.showModal();return()=>el.close()},[])
 function allowLeave(){return !busy&&(!pending||confirm('Discard the unfinished photo upload?'))}
 function close(){if(allowLeave()){dialog.current?.close();onClose()}}
 function choose(item:PhotoChoice|undefined){dialog.current?.close();onChoose(item)}
 function switchMode(next:'browse'|'upload'){if(next===mode||!allowLeave())return;setMode(next);setPending(false);setNotice('');body.current?.scrollTo(0,0)}
 function uploaded(list:Library){onLibraryChange(list.items);if(list.uploaded)setSelected(list.uploaded.path);browser.reset();setMode('browse');setPending(false);setNotice('Photo uploaded to your private library. Choose Use photo to attach it to this draft.');body.current?.scrollTo(0,0)}
 return <dialog className="cms-photo-picker" ref={dialog} aria-labelledby={title} onCancel={e=>{e.preventDefault();close()}}>
  <div className="photo-picker-head"><div><h2 id={title}>Choose a photo</h2><p>Find an existing image or upload a new one.</p></div><button type="button" className="photo-close" aria-label="Close photo picker" disabled={busy} onClick={close}>×</button></div>
  <div className="photo-picker-tabs" role="group" aria-label="Photo picker view"><button type="button" aria-pressed={mode==='browse'} disabled={busy} onClick={()=>switchMode('browse')}>Browse library</button><button type="button" aria-pressed={mode==='upload'} disabled={busy||media.length>=maxPhotos} onClick={()=>switchMode('upload')}>+ Upload photo</button></div>
  <div className="photo-picker-body" ref={body}>
  {mode==='upload'?<PhotoUploadForm onUploaded={uploaded} onPendingChange={setPending} onBusyChange={setBusy}/>:<>
   {notice&&<div className="cms-success" role="status">{notice}</div>}
   <PhotoFilterBar photos={photos} filters={browser.filters} onChange={browser.change}/>
   <p className="photo-result-count" role="status">{browser.results.total} matching {browser.results.total===1?'photo':'photos'}</p>
   {!browser.results.total?<p className="cms-empty">No matching photos. Try different filters or upload a new image.</p>:<div className="photo-picker-grid" role="group" aria-label="Matching photos">{browser.results.items.map(item=><button key={item.path} type="button" className="photo-choice" aria-pressed={selected===item.path} aria-label={`Select ${item.name}`} onClick={()=>setSelected(item.path)}><div className={'photo-choice-image'+(item.tags.category==='Logos & branding'||item.tags.category==='Sponsors'?' photo-contain':'')}><img src={imgSrc(item.path)} alt={item.alt} loading="lazy"/>{selected===item.path&&<span className="photo-tick" aria-hidden="true">✓</span>}</div><div className="photo-choice-info"><strong>{item.name}</strong><small>{item.builtin?'Built-in asset':photoTagLabels(item.tags).join(' · ')||'Uploaded photo'}</small></div></button>)}</div>}
   <PhotoPagination {...browser.results} onPage={page=>{browser.setPage(page);body.current?.scrollTo(0,0)}}/>
  </>}
  </div>
  <div className="photo-picker-foot"><div className="photo-selected-summary">{current?<><img src={imgSrc(current.path)} alt=""/><div><small>Selected</small><strong>{current.name}</strong></div></>:<small>{selected?'Selected photo unavailable. Choose another.':'No photo selected'}</small>}</div><div className="photo-picker-actions"><button type="button" disabled={busy} onClick={close}>Cancel</button><button type="button" className="secondary" disabled={busy||mode==='upload'||!value} onClick={()=>choose(undefined)}>Remove photo</button><button type="button" className="primary" disabled={busy||mode==='upload'||!current} onClick={()=>current&&choose(current)}>Use photo</button></div></div>
 </dialog>
}
