import {useEffect,useRef,useState,type FormEvent} from 'react'
import {normalizeEmail,roleDescriptions,volunteerRoles,type VolunteerAccount,type VolunteerDirectory,type VolunteerRole} from '../src/volunteerRoles'

type Mode={kind:'add'}|{kind:'edit'|'toggle';person:VolunteerAccount}
type Mutation={action:'add'|'update';email:string;name:string;role:VolunteerRole;revision?:number}|{action:'setActive';email:string;revision:number;active:boolean}
const stamp=(date:string)=>new Date(date).toLocaleString('en-CA',{timeZone:'America/Regina',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
async function request(local:boolean,change?:Mutation):Promise<VolunteerDirectory>{
 const response=await fetch('/api/volunteers',{method:change?'POST':'GET',headers:{...(local?{'X-Demo-Role':'Administrator'}:{}),...(change?{'Content-Type':'application/json'}:{})},body:change?JSON.stringify(change):undefined,cache:'no-store'})
 if(!response.headers.get('Content-Type')?.includes('application/json'))throw Error('Your session may have ended. Sign in again and reload.')
 const data=await response.json() as VolunteerDirectory&{error?:string}
 if(!response.ok)throw Error(data.error??'Unable to load volunteer accounts.')
 return data
}

function AccountDialog({mode,busy,error,close,save}:{mode:Mode;busy:boolean;error:string;close:()=>void;save:(change:Mutation)=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 const person=mode.kind==='add'?undefined:mode.person
 const [email,setEmail]=useState(person?.email??''),[name,setName]=useState(person?.name??''),[role,setRole]=useState<VolunteerRole>(person?.role??'Coach')
 const [validation,setValidation]=useState(''),[confirmed,setConfirmed]=useState(false)
 const toggle=mode.kind==='toggle',deactivating=toggle&&person?.active
 const needsConfirmation=!toggle&&(role==='Administrator'&&person?.role!=='Administrator'||!!person&&person.role!==role)
 useEffect(()=>{const dialog=ref.current!;dialog.showModal();return()=>dialog.close()},[])
 const title=toggle?(deactivating?'Deactivate volunteer':'Reactivate volunteer'):person?'Edit volunteer':'Add volunteer'
 function submit(e:FormEvent){
   e.preventDefault();setValidation('')
   if(toggle&&person){save({action:'setActive',email:person.email,revision:person.revision,active:!person.active});return}
   try{
     const normalized=normalizeEmail(email)
     if(needsConfirmation&&!confirmed)return
     save({action:person?'update':'add',email:normalized,name:name.trim(),role,...(person?{revision:person.revision}:{})})
   }catch(e){setValidation((e as Error).message)}
 }
 return <dialog className="volunteer-dialog" ref={ref} aria-labelledby="volunteer-dialog-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
  <div className="volunteer-dialog-head"><h2 id="volunteer-dialog-title">{title}</h2><button type="button" aria-label="Close volunteer form" disabled={busy} onClick={close}>×</button></div>
  <form onSubmit={submit}><fieldset disabled={busy}>
   {toggle&&person?<><p className="volunteer-confirm-person"><strong>{person.name||person.email}</strong><span>{person.name?person.email:person.role}</span></p><p>{deactivating?'This volunteer will lose dashboard access on their next request, even if they are still signed in. Existing posts and history are retained.':'This restores their CMS role. They still need approval in Cloudflare Access to sign in.'}</p></>:<>
    <label>Email address<input type="email" required maxLength={254} autoComplete="off" value={email} readOnly={!!person} onChange={e=>setEmail(e.target.value)} placeholder="volunteer@example.com"/></label>
    {person&&<small>The sign-in email is fixed. Add a new account if someone changes their email, then deactivate the old one.</small>}
    <label>Display name (optional)<input maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="First and last name"/></label>
    <label>Role<select value={role} onChange={e=>{setRole(e.target.value as VolunteerRole);setConfirmed(false)}}>{volunteerRoles.map(r=><option key={r}>{r}</option>)}</select></label>
    <div className="volunteer-role-help">{roleDescriptions[role]}</div>
    {needsConfirmation&&<label className="cms-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>{role==='Administrator'?'I authorize this person to manage volunteer access.':'I confirm this change to the volunteer’s permissions.'}</span></label>}
    {!person&&<p className="volunteer-role-help">Adding this account does not send an invitation or change Cloudflare Access. Authorize this exact email in Cloudflare separately.</p>}
   </>}
   {(validation||error)&&<div className="cms-error" role="alert">{validation||error}</div>}
   <div className="buttons"><button type="button" onClick={close}>Cancel</button><button className={deactivating?'danger volunteer-danger':'primary'} type="submit" disabled={needsConfirmation&&!confirmed}>{busy?'Saving…':toggle?(deactivating?'Deactivate access':'Reactivate access'):person?'Save changes':'Add volunteer'}</button></div>
  </fieldset></form>
 </dialog>
}

export function VolunteerAdmin({local,onDirty}:{local:boolean;onDirty:(dirty:boolean)=>void}){
 const [directory,setDirectory]=useState<VolunteerDirectory>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[mode,setMode]=useState<Mode>(),[query,setQuery]=useState(''),[role,setRole]=useState(''),[status,setStatus]=useState('active'),[showHistory,setShowHistory]=useState(false)
 async function load(){setBusy(true);setError('');try{setDirectory(await request(local))}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 useEffect(()=>{void load()},[])
 useEffect(()=>{onDirty(!!mode);return()=>onDirty(false)},[!!mode,onDirty])
 function open(next:Mode){setNotice('');setError('');setMode(next)}
 function close(){if(busy)return;setMode(undefined);setError('')}
 async function save(change:Mutation){setBusy(true);setError('');setNotice('');try{const updated=await request(local,change);setDirectory(updated);setMode(undefined);setNotice(change.action==='add'?'Volunteer added to the CMS. Confirm their Cloudflare Access approval.':change.action==='setActive'?(change.active?'CMS access reactivated.':'CMS access deactivated.'):'Volunteer details updated.')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const items=directory?.items??[]
 const active=items.filter(p=>p.active).length
 const visible=items.filter(p=>(status==='all'||p.active===(status==='active'))&&(!role||p.role===role)&&`${p.name} ${p.email}`.toLowerCase().includes(query.trim().toLowerCase()))
 return <main className="cms-main volunteer-main">
  <div className="cms-title"><div><h1>Volunteer management</h1><p>Manage who can use the clubhouse dashboard and what they can do.</p></div><button className="primary" disabled={!directory||busy} onClick={()=>open({kind:'add'})}>+ Add volunteer</button></div>
  <div className="volunteer-access-note"><strong>Sign-in and CMS permissions</strong><p>Each volunteer needs their own email approved in Cloudflare Access and an active account here. Deactivating a CMS account blocks dashboard access immediately. Also remove the email from Cloudflare Access when a volunteer leaves.</p>{local&&<small>Local preview only. Changes stay in your local database.</small>}</div>
  {notice&&<div className="cms-success" role="status">{notice}</div>}
  {error&&!mode&&<div className="cms-error" role="alert">{error} <button type="button" onClick={()=>void load()} disabled={busy}>Retry</button></div>}
  <section className="cms-panel" aria-label="Volunteer directory">
   <div className="cms-row"><div><h2>Volunteers</h2><p className="volunteer-count">{directory?`${active} active · ${items.length-active} inactive`:busy?'Loading…':'Not loaded'}</p></div><button className="secondary" disabled={busy} onClick={()=>void load()}>Refresh</button></div>
   <div className="volunteer-filters"><label>Search<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name or email"/></label><label>Role<select value={role} onChange={e=>setRole(e.target.value)}><option value="">All roles</option>{volunteerRoles.map(r=><option key={r}>{r}</option>)}</select></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All accounts</option></select></label></div>
   {directory&&<><div className="volunteer-table" role="list" aria-label="Volunteer accounts"><div className="volunteer-table-head" aria-hidden="true"><span>Volunteer</span><span>Role</span><span>Access</span><span>Actions</span></div>{visible.map(person=>{const self=person.email===directory.currentEmail;return <article className="volunteer-person" role="listitem" key={person.email}>
    <div className="volunteer-identity"><strong>{person.name||person.email}{self&&<small className="volunteer-you"> (You)</small>}</strong>{person.name&&<span>{person.email}</span>}<small>Updated {stamp(person.updatedAt)}</small></div>
    <div><span className={'volunteer-role'+(person.role==='Administrator'?' volunteer-admin-role':'')}>{person.role}</span></div><div><span className={'volunteer-status '+(person.active?'is-active':'is-inactive')}><i/>{person.active?'Active':'Inactive'}</span></div>
    <div className="volunteer-person-actions">{self?<small>Ask another administrator to change your access.</small>:<><button className="secondary" disabled={busy} aria-label={`Edit ${person.name||person.email}`} onClick={()=>open({kind:'edit',person})}>Edit</button><button className={person.active?'danger':'secondary'} disabled={busy} aria-label={`${person.active?'Deactivate':'Reactivate'} ${person.name||person.email}`} onClick={()=>open({kind:'toggle',person})}>{person.active?'Deactivate':'Reactivate'}</button></>}</div>
   </article>})}</div>{!visible.length&&<p className="cms-empty">{items.length?'No volunteers match these filters.':'No accounts yet. Add a volunteer to get started.'}</p>}<p className="volunteer-count" role="status">Showing {visible.length} of {items.length} accounts</p></>}
  </section>
  <section className="cms-panel volunteer-roles"><h2>Role permissions</h2><div className="volunteer-role-grid">{volunteerRoles.map(r=><div key={r}><strong>{r}</strong><p>{roleDescriptions[r]}</p></div>)}</div></section>
  <section className="cms-panel volunteer-history"><div className="cms-row"><div><h2>Access history</h2><p className="volunteer-count">Latest 50 recorded account changes</p></div><button className="secondary" aria-expanded={showHistory} onClick={()=>setShowHistory(v=>!v)}>{showHistory?'Hide history':'View history'}</button></div>{showHistory&&(directory?.history.length?<ul>{directory.history.map(event=><li key={event.id}><div><strong>{event.action}</strong><span>{event.email}</span><small>{event.previousRole&&event.previousRole!==event.role?`${event.previousRole} → ${event.role}`:event.role} · {event.active?'Active':'Inactive'}</small></div><div><small>By {event.actor}</small><small>{stamp(event.at)} SK time</small></div></li>)}</ul>:<p className="cms-empty">No changes recorded yet. Existing accounts were imported without fabricated history.</p>)}</section>
  {mode&&<AccountDialog key={mode.kind+(mode.kind==='add'?'':mode.person.email)} mode={mode} busy={busy} error={error} close={close} save={change=>void save(change)}/>}
 </main>
}
