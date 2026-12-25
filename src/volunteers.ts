import {isVolunteerRole,normalizeEmail,normalizeDisplayName as name,type VolunteerDirectory,type VolunteerProfile,type VolunteerRole} from './volunteerRoles.ts'

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status=400)=>json({error},status)
const localEmail='local-administrator@example.invalid'
type Actor={role:VolunteerRole;email:string;local?:boolean}

// Self-service can change only the authenticated account's display name.
// The sign-in address, role and active flag are never accepted from the client.
export async function profileApi(req:Request,db:D1Database,actor:VolunteerProfile|null,local=false){
  if(req.method==='GET')return json(local?{local:true}:actor?{local:false,role:actor.role,name:actor.name,email:actor.email,revision:actor.revision}:{error:'Sign in with an approved HMBA account.'},local||actor?200:403)
  if(req.method!=='POST')return fail('Method not allowed.',405)
  if(local||!actor)return fail('Profile editing requires an approved volunteer account.',403)
  if(req.headers.get('Origin')!==new URL(req.url).origin||req.headers.get('Content-Type')!=='application/json')return fail('Request denied.',403)
  if(Number(req.headers.get('Content-Length'))>4096)return fail('Request too large.',413)
  const raw=await req.text()
  if(raw.length>4096)return fail('Request too large.',413)
  let displayName:string,revision:number
  try{
    const body=JSON.parse(raw)
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['name','revision'].includes(key))||!Number.isSafeInteger(body.revision)||body.revision<0)throw Error('Invalid profile update.')
    displayName=name(body.name);revision=body.revision
  }catch(e){return fail(e instanceof SyntaxError?'Invalid profile update.':(e as Error).message)}
  const at=new Date().toISOString(),mutation=crypto.randomUUID()
  try{
    const [write]=await db.batch<VolunteerProfile>([
      db.prepare(`UPDATE volunteer_accounts SET name=?,revision=revision+1,updated_at=?,updated_by=?,mutation_id=?
        WHERE email=? AND active=1 AND revision=? AND role=? RETURNING email,name,role,revision`).bind(displayName,at,actor.email,mutation,actor.email,revision,actor.role),
      db.prepare(`INSERT INTO volunteer_access_history(email,actor,action,previous_role,role,previous_active,active,at)
        SELECT email,email,'Profile updated',role,role,active,active,updated_at FROM volunteer_accounts WHERE email=? AND mutation_id=?`).bind(actor.email,mutation),
    ])
    if(write.meta.changes!==1||!write.results[0])return fail('Your profile or access changed. Reload the dashboard before saving.',409)
    return json({...write.results[0],local:false})
  }catch{return fail('Unable to update your profile. Please reload and try again.',500)}
}

// Recheck the administrator within each SQL statement, not just at JWT
// verification, so a concurrent deactivation cannot authorize a late change.
const adminGuard=`(? = 1 OR EXISTS (SELECT 1 FROM volunteer_accounts actor WHERE actor.email=? AND actor.role='Administrator' AND actor.active=1))`

async function directory(db:D1Database,email:string):Promise<VolunteerDirectory>{
  const [people,history]=await Promise.all([
    db.prepare('SELECT email,name,role,active,revision,updated_at AS updatedAt FROM volunteer_accounts ORDER BY active DESC, lower(name), email').all<Omit<VolunteerDirectory['items'][number],'active'>&{active:number}>(),
    db.prepare('SELECT id,email,actor,action,previous_role AS previousRole,role,previous_active AS previousActive,active,at FROM volunteer_access_history ORDER BY id DESC LIMIT 50').all<Omit<VolunteerDirectory['history'][number],'active'|'previousActive'>&{active:number;previousActive:number|null}>(),
  ])
  return {currentEmail:email,items:people.results.map(p=>({...p,active:p.active===1})),history:history.results.map(h=>({...h,active:h.active===1,previousActive:h.previousActive===null?null:h.previousActive===1}))}
}

export async function volunteerApi(req:Request,db:D1Database,actor:Actor|null,local=false){
  if(actor?.role!=='Administrator')return fail('Administrator access required.',403)
  // The preview actor is only supplied by the Worker on localhost with LOCAL_ADMIN enabled.
  const email=local?localEmail:actor.email
  const guard=[local?1:0,email] as const
  try{
    if(req.method==='GET'){
      if(!local&&!await db.prepare("SELECT email FROM volunteer_accounts WHERE email=? AND role='Administrator' AND active=1").bind(email).first())return fail('Administrator access required.',403)
      return json(await directory(db,email))
    }
    if(req.method!=='POST')return fail('Method not allowed.',405)
    if(req.headers.get('Origin')!==new URL(req.url).origin||req.headers.get('Content-Type')!=='application/json')return fail('Request denied.',403)
    if(Number(req.headers.get('Content-Length'))>4096)return fail('Request too large.',413)
    const raw=await req.text()
    if(raw.length>4096)return fail('Request too large.',413)
    let body:Record<string,unknown>
    try{body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error()}catch{return fail('Invalid request.')}
    if(!['add','update','setActive'].includes(String(body.action)))return fail('Unknown volunteer action.')
    let target:string
    try{target=normalizeEmail(body.email)}catch(e){return fail((e as Error).message)}
    // Self-role changes and deactivation are always prohibited. An active
    // administrator must be the actor for every mutation, preserving at least one.
    if(target===email)return fail('You cannot change your own account. Ask another administrator.',403)
    const at=new Date().toISOString()
    const mutation=crypto.randomUUID()
    let write:D1PreparedStatement
    let previous:{role:VolunteerRole;active:number;revision:number}|null=null
    let action='Added'
    if(body.action==='add'){
      if(!isVolunteerRole(body.role))return fail('Choose a valid role.')
      let displayName:string
      try{displayName=name(body.name??'')}catch(e){return fail((e as Error).message)}
      write=db.prepare(`INSERT INTO volunteer_accounts(email,name,role,active,revision,updated_at,updated_by,mutation_id)
        SELECT ?,?,?,1,0,?,?,? WHERE ${adminGuard} ON CONFLICT(email) DO NOTHING`).bind(target,displayName,body.role,at,email,mutation,...guard)
    }else{
      if(!Number.isSafeInteger(body.revision)||Number(body.revision)<0)return fail('Refresh the directory before editing.')
      previous=await db.prepare('SELECT role,active,revision FROM volunteer_accounts WHERE email=?').bind(target).first<{role:VolunteerRole;active:number;revision:number}>()
      if(!previous||previous.revision!==body.revision)return fail('This account has changed. Refresh the directory and try again.',409)
      if(body.action==='update'){
        if(!isVolunteerRole(body.role))return fail('Choose a valid role.')
        let displayName:string
        try{displayName=name(body.name??'')}catch(e){return fail((e as Error).message)}
        action=previous.role===body.role?'Details updated':'Role changed'
        write=db.prepare(`UPDATE volunteer_accounts SET name=?,role=?,revision=revision+1,updated_at=?,updated_by=?,mutation_id=?
          WHERE email=? AND revision=? AND ${adminGuard}`).bind(displayName,body.role,at,email,mutation,target,body.revision,...guard)
      }else{
        if(typeof body.active!=='boolean')return fail('Choose whether access is active.')
        action=body.active?'Reactivated':'Deactivated'
        write=db.prepare(`UPDATE volunteer_accounts SET active=?,revision=revision+1,updated_at=?,updated_by=?,mutation_id=?
          WHERE email=? AND revision=? AND active<>? AND ${adminGuard}`).bind(body.active?1:0,at,email,mutation,target,body.revision,body.active?1:0,...guard)
      }
    }
    // A D1 batch is transactional. Every follow-up write is gated by the
    // unguessable mutation ID; failed optimistic writes cannot alter the
    // compatibility table or create misleading history entries.
    const [result]=await db.batch([
      write,
      db.prepare(`UPDATE volunteers SET role=(SELECT CASE WHEN role='Administrator' THEN 'Editor' ELSE role END FROM volunteer_accounts WHERE email=? AND mutation_id=?)
        WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM volunteer_accounts WHERE email=? AND mutation_id=? AND active=1)`).bind(target,mutation,target,target,mutation),
      db.prepare(`INSERT INTO volunteers(email,role) SELECT a.email,CASE WHEN a.role='Administrator' THEN 'Editor' ELSE a.role END
        FROM volunteer_accounts a WHERE a.email=? AND a.mutation_id=? AND a.active=1 AND NOT EXISTS (SELECT 1 FROM volunteers v WHERE v.email=a.email COLLATE NOCASE)`).bind(target,mutation),
      db.prepare(`DELETE FROM volunteers WHERE email=? COLLATE NOCASE AND EXISTS (SELECT 1 FROM volunteer_accounts WHERE email=? AND mutation_id=? AND active=0)`).bind(target,target,mutation),
      db.prepare(`INSERT INTO volunteer_access_history(email,actor,action,previous_role,role,previous_active,active,at)
        SELECT email,updated_by,?, ?,role,?,active,updated_at FROM volunteer_accounts WHERE email=? AND mutation_id=?`).bind(action,previous?.role??null,previous?.active??null,target,mutation),
    ])
    if(result.meta.changes!==1)return fail(body.action==='add'?'This email is already in the directory or your access changed. Refresh to continue.':'This account or your access has changed. Refresh the directory and try again.',409)
    return json(await directory(db,email))
  }catch{
    // Don't expose database internals or volunteer records in error messages.
    return fail('Unable to update the volunteer directory. Refresh before trying again.',500)
  }
}
