import {useEffect,useState} from 'react'
import {contactTopics,type ContactInbox,type ContactMessage} from '../src/contact'

const stamp=(date:string)=>new Date(date).toLocaleString('en-CA',{timeZone:'America/Regina',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
export async function requestMessages(local:boolean,change?:{action:'setHandled'|'delete';id:string;handled?:boolean}):Promise<ContactInbox>{
 const response=await fetch('/api/messages',{method:change?'POST':'GET',headers:{...(local?{'X-Demo-Role':'Administrator'}:{}),...(change?{'Content-Type':'application/json'}:{})},body:change?JSON.stringify(change):undefined,cache:'no-store'})
 if(!response.headers.get('Content-Type')?.includes('application/json'))throw Error('Your session may have ended. Sign in again and reload.')
 const data=await response.json() as ContactInbox&{error?:string}
 if(!response.ok)throw Error(data.error??'Unable to load messages.')
 return data
}
export const newMessages=(inbox:ContactInbox)=>inbox.items.filter(m=>!m.handled).length

export function MessagesAdmin({local,onCount}:{local:boolean;onCount:(count:number)=>void}){
 const [inbox,setInbox]=useState<ContactInbox>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState<'new'|'done'>('new')
 async function run(change?:Parameters<typeof requestMessages>[1]){
  setBusy(true);setError('')
  try{const next=await requestMessages(local,change);setInbox(next);onCount(newMessages(next))}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 useEffect(()=>{void run()},[])
 function remove(message:ContactMessage){if(confirm(`Permanently delete the message from ${message.name}?`))void run({action:'delete',id:message.id})}
 const items=inbox?.items??[],visible=items.filter(m=>m.handled===(status==='done'))
 return <main className="cms-main">
  <div className="cms-title"><div><h1>Messages</h1><p>Sent through the contact form on the website. Only administrators can read them.</p></div><button className="secondary" disabled={busy} onClick={()=>void run()}>Refresh</button></div>
  {error&&<div className="cms-error" role="alert">{error}</div>}
  {inbox&&<p className={'message-alerts'+(inbox.alertsTo?'':' is-off')}>{inbox.alertsTo?<>New messages are also emailed to <strong>{inbox.alertsTo}</strong>.</>:<><strong>Email alerts are off.</strong> New messages only appear here until email is connected.</>}</p>}
  <section className="cms-panel" aria-label="Messages">
   <div className="message-filter" role="group" aria-label="Show messages">
    <button aria-pressed={status==='new'} onClick={()=>setStatus('new')}>To answer ({items.filter(m=>!m.handled).length})</button>
    <button aria-pressed={status==='done'} onClick={()=>setStatus('done')}>Done ({items.filter(m=>m.handled).length})</button>
   </div>
   {inbox?visible.length?visible.map(m=><article className="message" key={m.id}>
    <div className="message-head"><div><h2>{m.name}</h2><small>{contactTopics[m.topic]??m.topic}</small></div><small>{stamp(m.createdAt)} SK time</small></div>
    <p className="message-text">{m.message}</p>
    <p className="message-contact"><a href={`mailto:${m.email}`}>{m.email}</a>{m.phone&&<a href={'tel:'+m.phone.replace(/[^0-9+]/g,'')}>{m.phone}</a>}</p>
    {m.alert==='failed'&&<p className="message-alerts is-off">The email alert for this message did not go out.</p>}
    <div className="cms-toolbar-buttons"><a className="primary" href={`mailto:${m.email}?subject=${encodeURIComponent('Your message to Humboldt Minor Baseball')}`}>Reply by email</a><button className="secondary" disabled={busy} onClick={()=>void run({action:'setHandled',id:m.id,handled:!m.handled})}>{m.handled?'Move back to To answer':'Mark as done'}</button><button className="danger" disabled={busy} onClick={()=>remove(m)}>Delete</button></div>
   </article>):<p className="cms-empty">{status==='new'?'No messages waiting for an answer.':'Nothing marked as done yet.'}</p>:<p>{busy?'Loading messages…':'Messages unavailable.'}</p>}
  </section>
 </main>
}
