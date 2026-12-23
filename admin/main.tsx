import {useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {apply,empty,expired,type Board,type Change,type Post,type Role} from '../src/publishing'
import './style.css'

const demo=import.meta.env.MODE==='demo'
let memory=empty()
const roles:Role[]=['Editor','Coach','Grounds']
type View=Board & {year:number}
async function request(role:Role,board?:View,change?:Change):Promise<View>{
  if(demo){
    if(change)memory=apply(memory,role,change)
    return {...memory,year:2026,posts:memory.posts.filter(p=>role==='Editor'||p.author===role)}
  }
  const res=await fetch('/api/board',{method:change?'POST':'GET',headers:{'X-Demo-Role':role,'Content-Type':'application/json'},
    body:change?JSON.stringify({...change,revision:board?.revision,year:board?.year}):undefined})
  const data=await res.json() as View & {error?:string}
  if(!res.ok)throw Error(data.error||'Unable to load the board.')
  return data
}
function App({initial,local}:{initial:Role,local:boolean}){
  const [role,setRole]=useState<Role>(initial)
  const [board,setBoard]=useState<View>()
  const [draft,setDraft]=useState<Change>({action:'submit',kind:'Notice'})
  const [busy,setBusy]=useState(false)
  const [msg,setMsg]=useState('')
  const [section,setSection]=useState(initial==='Editor'?'Review':initial==='Coach'?'Write':'Diamonds')
  const [state,setState]=useState('')
  const [note,setNote]=useState('')
  useEffect(()=>{
    let active=true
    request(role).then(b=>{if(active)setBoard(b)}).catch(()=>{if(active)setMsg('Unable to load content. Check the local setup.')})
    return ()=>{active=false}
  },[role])
  async function save(c:Change){
    setBusy(true)
    try{
      setBoard(await request(role,board,c))
      setMsg(({field:'Diamond report updated.',submit:'Submitted for editor review.',publish:'Published.',return:'Returned for edits.',archive:'Archived.'})[c.action])
      if(c.action==='submit'){setDraft({action:'submit',kind:'Notice'});setSection('Review')}
      if(c.action==='field'){setNote('');setState('')}
    }catch(e){setMsg((e as Error).message)}
    finally{setBusy(false)}
  }
  function revise(p:Post){
    setDraft({action:'submit',kind:p.kind,title:p.title,text:p.text,id:p.id,expires:p.expires,consent:false})
    setSection('Write')
  }
  const posts=board?.posts??[]
  const queue=posts.filter(p=>p.stage!=='Archived')
  const tabs=role==='Grounds'?['Diamonds']:role==='Editor'?['Review','Write','Diamonds']:['Write','Review']
  const spotlight=draft.kind==='Spotlight'
  const field=board?.field
  const status=field&&Date.now()-Date.parse(field.updatedAt)<86400000?field.state:'UNPOSTED'
  return <>
    <header><div className="flex items-center gap-3">
      <img src="/assets/HMBA_Logo_white.png" width="58" alt=""/>
      <div><small>HUMBOLDT DODGERS</small><h2>Clubhouse</h2></div>
      {!demo&&<a href="/" target="_blank" rel="noopener" className="ml-auto">View site ↗</a>}
    </div></header>
    <main>
      <div className="flex items-end justify-between flex-wrap gap-3 mb-5">
        <div><small>{demo?'OFFLINE DEMO · RESETS ON REFRESH':local?'LOCAL PREVIEW':'HMBA DEVELOPMENT'} · {board?.year}</small><h1>Volunteer desk</h1></div>
        {local?<label>Preview role<select value={role} disabled={busy} onChange={e=>{
          const r=e.target.value as Role
          setBoard(undefined);setRole(r);setSection(r==='Editor'?'Review':r==='Grounds'?'Diamonds':'Write')
          setMsg('');setDraft({action:'submit',kind:'Notice'});setState('');setNote('')
        }}>{roles.map(r=><option key={r}>{r}</option>)}</select></label>:<strong>{role}</strong>}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
       {role!=='Grounds'&&<><div className="stat"><small>FOR REVIEW</small><strong>{queue.filter(p=>p.stage==='Review').length}</strong></div>
       <div className="stat"><small>PUBLISHED HERE</small><strong>{queue.filter(p=>p.stage==='Published'&&!expired(p)).length}</strong></div></>}
       <div className="stat"><small>DIAMOND REPORT</small><h3>{status==='UNPOSTED'?'Not posted':status}</h3></div>
      </div>
      <div className="flex gap-6 mt-6">{tabs.map(tab=><button key={tab} className="tab" disabled={busy} aria-pressed={section===tab} onClick={()=>{setSection(tab);setMsg('')}}>{tab}</button>)}</div>
      <section className="panel">
        <p role="status">{msg}</p>
        {board&&section==='Review'&&<>
         <h2>{role==='Editor'?'Publishing queue':'Coach submissions'}</h2>
         {!queue.length&&<div className="drop mt-5"><b>No submissions yet</b><p>Try the Coach role to submit an announcement, then switch to Editor to review it.</p><button className="primary" onClick={()=>setSection('Write')}>Write a post</button></div>}
         {queue.map(p=><article key={p.id} className="post">
          <small>{p.kind.toUpperCase()} · {p.author} · {expired(p)?'Expired':p.stage}{p.expires?' · '+p.expires:''}</small>
          <h3>{p.title}</h3><p>{p.text}</p>
          {p.consent&&p.kind==='Spotlight'&&<p>Contributor confirmed publication permission.</p>}
          <div className="flex flex-wrap items-center gap-4">
           {role==='Editor'&&p.stage==='Review'&&<>
            <button className="primary" disabled={busy||expired(p)} onClick={()=>save({action:'publish',id:p.id})}>Publish</button>
            <button disabled={busy} onClick={()=>save({action:'return',id:p.id})}>Return for edits</button></>}
           {p.stage==='Returned'&&role===p.author&&<button disabled={busy} onClick={()=>revise(p)}>Revise</button>}
           {role==='Editor'&&<button disabled={busy} onClick={()=>save({action:'archive',id:p.id})}>Archive</button>}
          </div>
         </article>)}
        </>}
        {board&&section==='Write'&&<form onSubmit={e=>{e.preventDefault();save(draft)}}>
          <h2>{draft.id?'Revise post':'New post'}</h2>
          <p>Use fictional examples during testing. An editor approves each post before it appears on the site.</p>
          <label>Post type<select value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value as Post['kind'],consent:false})}><option value="Notice">Announcement</option><option value="Spotlight">Player spotlight</option></select></label>
          <label>Headline<input required type="text" maxLength={64} value={draft.title??''} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
          <label>Message · {spotlight?180:300} characters maximum<textarea rows={4} required maxLength={spotlight?180:300} value={draft.text??''} onChange={e=>setDraft({...draft,text:e.target.value})}/></label>
          <label>Last day to display · Saskatchewan time (optional)<input type="date" value={draft.expires??''} onChange={e=>setDraft({...draft,expires:e.target.value})}/></label>
          {spotlight&&<label><input type="checkbox" required checked={!!draft.consent} onChange={e=>setDraft({...draft,consent:e.target.checked})}/> I have permission to publish this spotlight. The card will use the HMBA crest.</label>}
          <button className="primary" disabled={busy}>Submit for review</button>
        </form>}
        {board&&section==='Diamonds'&&<form onSubmit={e=>{e.preventDefault();save({action:'field',state,message:note})}}>
          <h2>Diamond conditions</h2><p>This report covers all HMBA fields. Updates appear immediately on the next page load and expire after 24 hours.</p>
          {field&&status!=='UNPOSTED'&&<div className="preview">{field.message}</div>}
          <label>New status<select required value={state} onChange={e=>setState(e.target.value)}><option value="">Choose status</option>{['OPEN','CAUTION','CLOSED','UNPOSTED'].map(s=><option key={s}>{s}</option>)}</select></label>
          <label>Message to families<input type="text" required maxLength={150} value={note} onChange={e=>setNote(e.target.value)}/></label>
          <button className="primary" disabled={busy}>Update diamond report</button>
        </form>}
      </section>
      <p>{demo?'This demo uses sample roles. Changes stay in this tab.':local?'Local test roles only. Changes are saved to this computer.':'Development site. Use sample data only.'} Registration and payments stay with TeamLinkt.</p>
    </main>
  </>
}
const root=createRoot(document.getElementById('root')!)
if(demo)root.render(<App initial="Editor" local={true}/>)
else fetch('/api/me').then(async r=>{
  if(!r.ok)throw Error()
  const me=await r.json() as {role?:Role;local:boolean}
  root.render(<App initial={me.role??'Editor'} local={me.local}/>)
}).catch(()=>root.render(<main>Sign in with an approved HMBA account and reload.</main>))
