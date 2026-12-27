import {useEffect,useRef,useState,type ReactNode} from 'react'
import {Icon} from './Art'
import {normalizeDisplayName,roleDescriptions,contentRole,type VolunteerProfile,type VolunteerRole} from '../src/volunteerRoles'

type Panel='profile'|'help'
const initials=(name:string)=>name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(part=>Array.from(part)[0]?.toLocaleUpperCase()).join('')
function Avatar({name}:{name:string}){return <span className="profile-avatar" aria-hidden="true">{initials(name)||<Icon name="user"/>}</span>}
function AccountDialog({title,children,close,busy=false,wide=false}:{title:string;children:ReactNode;close:()=>void;busy?:boolean;wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const el=ref.current!;el.showModal();return()=>el.close()},[])
  return <dialog ref={ref} className={'volunteer-dialog experience-dialog'+(wide?' help-dialog':'')} aria-labelledby="experience-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <div className="volunteer-dialog-head"><h2 id="experience-title">{title}</h2><button type="button" aria-label="Close dialog" onClick={close} disabled={busy}><Icon name="close"/></button></div>
    {children}
  </dialog>
}

function Profile({profile,local,onSave,close}:{profile:VolunteerProfile;local:boolean;onSave:(person:VolunteerProfile)=>void;close:()=>void}){
  const [draft,setDraft]=useState(profile.name),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false)
  const dirty=draft.trim()!==profile.name
  const dismiss=()=>{if(!dirty||confirm('Discard unsaved profile changes?'))close()}
  async function save(){
    setError('');setSaved(false);setBusy(true)
    try{
      const name=normalizeDisplayName(draft)
      if(local){onSave({...profile,name,revision:profile.revision+1});setDraft(name)}
      else{
        const res=await fetch('/api/me',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({name,revision:profile.revision})})
        if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Your session may have ended. Sign in again and reload.')
        const data=await res.json() as VolunteerProfile&{error?:string}
        if(!res.ok)throw Error(data.error??'Unable to save your profile.')
        if(data.email!==profile.email||data.role!==profile.role)throw Error('Your account changed. Reload the dashboard.')
        onSave(data);setDraft(data.name)
      }
      setSaved(true)
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  return <AccountDialog title="My profile" busy={busy} close={dismiss}>
    <div className="profile-summary"><Avatar name={profile.name}/><div><strong>{profile.name||profile.email}</strong><small>{profile.role}</small></div></div>
    <form onSubmit={e=>{e.preventDefault();void save()}}><fieldset disabled={busy}>
      <label>Display name<input autoComplete="name" value={draft} maxLength={100} onChange={e=>{setDraft(e.target.value);setSaved(false);setError('')}} placeholder="First and last name"/></label>
      <small>Shown in your dashboard header. If blank, your sign-in email is shown instead. This is not published on the website.</small>
      <label>Sign-in email<input type="email" value={profile.email} readOnly/></label>
      <label>Volunteer role<input value={profile.role} readOnly/></label>
      <p className="volunteer-role-help">{roleDescriptions[profile.role]} Ask an administrator if you need to change your access or sign-in address.</p>
      {local&&<small>Local preview: profile changes are temporary and do not affect any volunteer account.</small>}
      {error&&<p className="cms-error" role="alert">{error}</p>}
      {saved&&<p className="cms-success" role="status">Profile saved.</p>}
      <div className="buttons"><button type="button" onClick={dismiss}>{dirty?'Cancel':'Close'}</button><button type="submit" className="primary" disabled={!dirty||busy}>{busy?'Saving…':'Save profile'}</button></div>
    </fieldset></form>
  </AccountDialog>
}

type HelpTopic={title:string;steps:string[]}
function roleTopics(role:VolunteerRole):HelpTopic[]{
  const topics:HelpTopic[]=[]
  if(role!=='Grounds')topics.push({title:role==='Coach'?'Submit an announcement or player spotlight':'Create an announcement or player spotlight',steps:[
    'On the dashboard, choose Post announcement or Add player spotlight. Add a clear title and message.',
    'Save a draft to finish later, or use the preview to check how it will appear on the site.',
    role==='Coach'?'Submit for review. An Editor or Administrator must approve it before it can appear on the website.':'Publish immediately or choose a future publication time in Saskatchewan time. Verify the result with View site.',
    'Only publish photos and information you have permission to share, especially when a player is a minor.',
  ]})
  if(role==='Coach')topics.push({title:'Revise a returned post',steps:['Open the Needs edits filter on the Publishing desk.','Read the reviewer feedback, make the requested changes and resubmit for review.','A returned post is private until it is approved.']})
  if(contentRole(role)==='Editor')topics.push(
    {title:'Review, schedule or archive a post',steps:['Open an item in review and check its preview, dates and permissions.','Publish it, schedule publication for a future time, or return it with specific feedback.','Archive a published notice when it is no longer relevant. Publishing history remains visible.']},
    {title:'Update website content',steps:['Open Website content and choose the section you want to edit.','Save your draft and preview the website before publishing.','Publish when ready. Use the recovery controls to restore the previous published version if needed.']},
    {title:'Add or find a photo',steps:['Open Photo library and select a JPG, PNG or WebP.','Enter a descriptive name, alt text and useful tags. Confirm permission to publish.','Use the visual photo picker in Website content. Only published references make uploaded images visible to unauthenticated visitors.']},
  )
  if(role!=='Coach')topics.push({title:'Update diamond availability',steps:['Choose Update diamonds on the Publishing desk. Use the latest City notice, not an assumption.','Apply a status to all listed fields, or choose a new status for individual diamonds. Leave unchanged fields at Keep current.','Add a short public note if useful and publish. Check the Diamond Report and Game Day panel on the website.','Reports expire individually after 24 hours. Use Not posted to clear a status and its note.']})
  if(role==='Administrator')topics.push({title:'Answer contact form messages',steps:['Open Messages to read what families sent through the contact form on the website.','Choose Reply by email to answer, then Mark as done so other administrators know it is handled.','Delete messages you no longer need. They contain personal contact details.']})
  if(role==='Administrator')topics.push({title:'Add, change or remove a volunteer',steps:['Open Volunteers and add the exact email, display name and role. Every volunteer needs an individual account.','Arrange approval of that email in the HMBA Cloudflare Access application separately; adding a CMS record does not send an invitation or authorize sign-in.','Use Edit to change another volunteer’s role or name. Deactivate someone who leaves, and remove their Cloudflare authorization.','You may change your own name in My profile, but another Administrator must change your role or access.']})
  return topics
}
function Help({role,close}:{role:VolunteerRole;close:()=>void}){
  const [query,setQuery]=useState('')
  const topics=[...roleTopics(role),{title:'Sign in, sign out or get access',steps:['Use the email approved by HMBA. Cloudflare sends a one-time PIN to that address. Sign in with that PIN; never share it.','If the PIN is missing, check your spam folder and confirm the exact email. If you are denied access, contact an HMBA administrator and ask them to verify both your Cloudflare authorization and CMS role.','Use My profile to change the name displayed in the header. Use Sign out on a shared device.']},{title:'Troubleshoot a failed save',steps:['Keep the message or draft you are working on. Read any error shown on the form.','If another volunteer changed the same content, refresh the dashboard and check the new version before retrying.','If your session expired, sign in again. Contact the HMBA board or CMS administrator for further help; describe the page and error, but never send a PIN.']}]
  const visible=topics.filter(topic=>[topic.title,...topic.steps].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <AccountDialog title="Volunteer help" close={close} wide>
    <p className="help-role"><strong>{role}</strong> · {roleDescriptions[role]}</p>
    <label className="help-search">Find a task<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="e.g. publish, diamonds, sign in"/></label>
    <p className="help-results" role="status">{visible.length} {visible.length===1?'task':'tasks'}</p>
    <div className="help-topics">{visible.map(topic=><details key={topic.title} open={query.trim()?true:undefined}><summary>{topic.title}</summary><ol>{topic.steps.map(step=><li key={step}>{step}</li>)}</ol></details>)}{!visible.length&&<p className="cms-empty">No matching tasks. Try another search.</p>}</div>
    <div className="buttons"><button className="primary" type="button" onClick={close}>Done</button></div>
  </AccountDialog>
}

export function VolunteerAccountMenu({profile,local,demo,onSave}:{profile:VolunteerProfile;local:boolean;demo:boolean;onSave:(person:VolunteerProfile)=>void}){
  const [panel,setPanel]=useState<Panel>()
  const root=useRef<HTMLDetailsElement>(null),trigger=useRef<HTMLElement>(null)
  useEffect(()=>{
    function outside(e:PointerEvent){if(root.current?.open&&!root.current.contains(e.target as Node))root.current.open=false}
    function escape(e:KeyboardEvent){if(e.key==='Escape'&&root.current?.open){root.current.open=false;trigger.current?.focus()}}
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape)
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
  },[])
  function open(next:Panel){if(root.current)root.current.open=false;setPanel(next)}
  function close(){setPanel(undefined);requestAnimationFrame(()=>trigger.current?.focus())}
  return <>
    <button className="header-help" type="button" onClick={()=>open('help')}><Icon name="help"/> Help</button>
    <details className="account account-menu experience-menu" ref={root}>
      <summary ref={trigger} aria-label={`Account: ${profile.name||profile.email}, ${profile.role}`}><Avatar name={profile.name}/><span className="account-identity"><strong title={profile.name||profile.email}>{profile.name||profile.email}</strong><small>{profile.role}</small></span></summary>
      <div className="account-dropdown"><div className="account-dropdown-identity"><strong>{profile.name||profile.email}</strong>{profile.name&&<small>{profile.email}</small>}<span>{profile.role}</span></div><button type="button" onClick={()=>open('profile')}><Icon name="user"/> My profile</button><button type="button" onClick={()=>open('help')}><Icon name="help"/> Volunteer help</button>{!demo&&<a href="/" target="_blank" rel="noopener"><Icon name="out"/> View site</a>}{!local&&<a className="account-signout" href="/cdn-cgi/access/logout"><Icon name="logout"/> Sign out</a>}</div>
    </details>
    {panel==='profile'&&<Profile profile={profile} local={local} onSave={onSave} close={close}/>}
    {panel==='help'&&<Help role={profile.role} close={close}/>}
  </>
}
