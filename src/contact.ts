import {canWrite,readJson} from './website.ts'
import {normalizeEmail} from './volunteerRoles.ts'

// Keep these keys in step with the options in public/index.html (a test checks this).
export const contactTopics={registration:'Registration',volunteer:'Coaching, umpiring or volunteering',sponsor:'Sponsorship or support',story:'A story or photo to share',alumni:'Alumni',regional:'15U and 18U baseball',website:'The website',other:'Something else'} as const
export type ContactTopic=keyof typeof contactTopics
export type ContactMessage={id:string;topic:ContactTopic;name:string;email:string;phone:string;message:string;createdAt:string;handled:boolean;alert:'sent'|'failed'|'off'}
export type ContactInbox={alertsTo:string|null;items:ContactMessage[]}
// Alerts go through Resend. Both values are Worker settings, never committed:
// this repository is public and CONTACT_TO can be a volunteer's own address.
export type ContactEnv={DB:D1Database;RESEND_API_KEY?:string;CONTACT_TO?:string;CONTACT_FROM?:string;CONTACT_LIMIT?:RateLimit}
export const dailyLimit=100

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const alertsTo=(env:ContactEnv)=>env.RESEND_API_KEY&&env.CONTACT_TO?env.CONTACT_TO:null
const isTopic=(value:unknown):value is ContactTopic=>typeof value==='string'&&Object.hasOwn(contactTopics,value)
function line(value:unknown,label:string,max:number,optional=false){
 if(value===undefined&&optional)return ''
 if(typeof value!=='string'||value.trim().length>max||/[\u0000-\u001f\u007f]/.test(value))throw Error(`Check your ${label}.`)
 if(!value.trim()&&!optional)throw Error(`Enter your ${label}.`)
 return value.trim()
}
export function validateContact(input:Record<string,unknown>){
 const {topic,message}=input
 if(!isTopic(topic))throw Error('Choose what your message is about.')
 const name=line(input.name,'name',100),email=normalizeEmail(input.email),phone=line(input.phone,'phone number',30,true)
 if(phone&&!/^\+?[\d ().-]{7,30}$/.test(phone))throw Error('Check your phone number.')
 if(typeof message!=='string'||!message.trim())throw Error('Enter a message.')
 if(message.trim().length>3000)throw Error('Keep your message under 3,000 characters.')
 return {topic,name,email,phone,message:message.trim()}
}
async function sendAlert(env:ContactEnv,id:string,entry:ReturnType<typeof validateContact>,origin:string){
 let alert:ContactMessage['alert']='failed'
 try{
  const response=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(10_000),
   headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json'},
   body:JSON.stringify({from:env.CONTACT_FROM||'HMBA website <onboarding@resend.dev>',to:[env.CONTACT_TO],reply_to:entry.email,
    subject:`HMBA website: ${contactTopics[entry.topic]} (${entry.name})`,
    text:`${entry.message}\n\n---\nFrom: ${entry.name}\nEmail: ${entry.email}\n${entry.phone?`Phone: ${entry.phone}\n`:''}About: ${contactTopics[entry.topic]}\n\nReply to this email to answer ${entry.name}.\nAll messages: ${origin}/admin/`})})
  if(response.ok)alert='sent'
  else console.error('Contact alert refused',response.status)
 }catch(error){console.error('Contact alert failed',error instanceof Error?error.name:'unknown')}
 await env.DB.prepare('UPDATE contact_messages SET alert=? WHERE id=?').bind(alert,id).run()
}
// Public: no volunteer role is needed to send a message.
export async function contactApi(req:Request,env:ContactEnv,ctx:ExecutionContext){
 if(!canWrite(req))return json({error:'Request denied'},403)
 let entry:ReturnType<typeof validateContact>
 try{
  const input=await readJson(req,16_000)
  // People never see this field. Answer as usual so a bot learns nothing.
  if(input.website)return json({ok:true},201)
  entry=validateContact(input)
 }catch(error){return json({error:error instanceof SyntaxError||error instanceof TypeError?'Invalid message.':(error as Error).message},400)}
 const busy=()=>json({error:'We are receiving a lot of messages right now. Please try again later.'},429)
 if(env.CONTACT_LIMIT&&!(await env.CONTACT_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')??'unknown'})).success)return busy()
 const id=crypto.randomUUID(),now=Date.now()
 const saved=await env.DB.prepare(`INSERT INTO contact_messages(id,topic,name,email,phone,message,created_at)
  SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM contact_messages WHERE created_at>?)<? RETURNING id`)
  .bind(id,entry.topic,entry.name,entry.email,entry.phone,entry.message,new Date(now).toISOString(),new Date(now-86_400_000).toISOString(),dailyLimit).first()
 if(!saved)return busy()
 if(alertsTo(env))ctx.waitUntil(sendAlert(env,id,entry,new URL(req.url).origin))
 return json({ok:true},201)
}
type Row=Omit<ContactMessage,'createdAt'|'handled'>&{created_at:string;handled:number}
async function inbox(env:ContactEnv):Promise<ContactInbox>{
 const rows=await env.DB.prepare('SELECT * FROM contact_messages ORDER BY handled,created_at DESC,id LIMIT 500').all<Row>()
 return {alertsTo:alertsTo(env),items:rows.results.map(({created_at,handled,...row})=>({...row,createdAt:created_at,handled:handled===1}))}
}
// Messages hold families' contact details, so only Administrators can read them.
export async function messagesApi(req:Request,env:ContactEnv,administrator:boolean){
 if(!administrator)return json({error:'Only administrators can read messages.'},403)
 if(req.method==='GET')return json(await inbox(env))
 if(!canWrite(req))return json({error:'Request denied'},403)
 try{
  const {action,id,handled}=await readJson(req,1_000)
  if(typeof id!=='string')throw Error('Invalid message.')
  if(action==='setHandled'&&typeof handled==='boolean')await env.DB.prepare('UPDATE contact_messages SET handled=? WHERE id=?').bind(handled?1:0,id).run()
  else if(action==='delete')await env.DB.prepare('DELETE FROM contact_messages WHERE id=?').bind(id).run()
  else throw Error('Unknown message action.')
  return json(await inbox(env))
 }catch(error){return json({error:error instanceof Error?error.message:'Unable to update the message.'},400)}
}
