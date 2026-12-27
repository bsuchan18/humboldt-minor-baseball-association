import {volunteer,type AccessEnv} from './access.ts'
import {apply,empty,publicContent,viewBoard,type Board,type Change} from './publishing.ts'
import {drizzle} from 'drizzle-orm/d1'
import {desc,eq} from 'drizzle-orm'
import {seasons,publishing} from './schema.ts'
import {loadWebsite,websiteApi,mediaApi,servePhoto,renderSiteHtml} from './website.ts'
import {contentRole,isVolunteerRole} from './volunteerRoles.ts'
import {profileApi,volunteerApi} from './volunteers.ts'
import {contactApi,messagesApi,type ContactEnv} from './contact.ts'
import {diamondRows, legacyDiamondReport, validateDiamondRoster} from './diamonds.ts'

type Env = AccessEnv & ContactEnv & {MEDIA?:R2Bucket; ASSETS:Fetcher; LOCAL_ADMIN?:string}
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
export default {
  async fetch(req:Request, env:Env, ctx:ExecutionContext) {
    const url=new URL(req.url), path=url.pathname
    const local=env.LOCAL_ADMIN==='1' && ['127.0.0.1','localhost'].includes(url.hostname)
    const user=local?null:await volunteer(req,env)
    // All requests on the development hostname, including static files, are private.
    if(!local&&!user)return new Response('HMBA development site. Volunteer access required.',{status:403,headers:{'Cache-Control':'no-store'}})
    if(path==='/api/me')return profileApi(req,env.DB,user,local)
    if(path==='/api/contact')return contactApi(req,env,ctx)
    const db=drizzle(env.DB)
    const requestedRole=req.headers.get('X-Demo-Role')
    const assignedRole=user?.role??(local&&isVolunteerRole(requestedRole)?requestedRole:null)
    const role=assignedRole?contentRole(assignedRole):null
    if(path==='/api/volunteers')return volunteerApi(req,env.DB,user??(local&&assignedRole?{role:assignedRole,email:''}:null),local)
    if(path==='/api/messages')return messagesApi(req,env,assignedRole==='Administrator')
    if(path.startsWith('/assets/photos/')){
      const file=path.slice(15)
      if(!['11u-champions.jpg','dodgers-huddle.jpg'].includes(file)) return new Response(null,{status:404})
      if(!env.MEDIA)return env.ASSETS.fetch(req)
      const obj=await env.MEDIA.get(file)
      return obj ? new Response(obj.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'public,max-age=3600'}}) : new Response(null,{status:404})
    }
    const load=async()=>{
      const season=await db.select().from(seasons).orderBy(desc(seasons.year)).get()
      if(!season)return null
      const row=await db.select().from(publishing).where(eq(publishing.year,season.year)).get()
      const board=(row?.content as Board|undefined)??empty()
      return {season,board}
    }
    if(path==='/content/site-data.json'){
      const current=await load()
      if(!current)return json({error:'Run npm run setup'},503)
      const preview=url.searchParams.get('preview')==='1'
      if(preview&&role!=='Editor')return json({error:'Only editors can preview draft website content.'},403)
      const content=await loadWebsite(env.DB,current.season.year,current.season.site)
      const site=(preview?(content.draft??content.published):content.published) as {bulletins:unknown[],fieldStatus:unknown,alumni:unknown[],visibility:Record<string,boolean>}
      // Names being collected for a hidden alumni section must not reach the public feed.
      if(!preview&&!site.visibility.alumni)site.alumni=[]
      const live=publicContent(current.board)
      const rows=diamondRows(current.board,validateDiamondRoster(content.published.diamondLocations))
      return json({...site,bulletins:[...live.notices,...site.bulletins],spotlights:live.cards,fieldStatus:legacyDiamondReport(rows),diamondStatuses:rows})
    }
    if(path==='/api/media')return mediaApi(req,env.DB,role)
    if(path==='/api/website'&&role!=='Editor')return json({error:'Only editors can manage website content.'},403)
    if(path==='/api/website'||path.startsWith('/assets/uploads/')){
      const current=await load()
      if(!current)return json({error:'Run npm run setup'},503)
      if(path==='/api/website')return websiteApi(req,env.DB,current.season.year,current.season.site,role)
      return servePhoto(env.DB,path.slice(1),current.season.year,current.season.site,local&&url.searchParams.get('preview')==='1'?'Editor':role)
    }
    if(path==='/'||path==='/index.html'){
      const preview=url.searchParams.get('preview')==='1'
      if(preview&&!local&&role!=='Editor')return json({error:'Only editors can preview draft website content.'},403)
      const current=await load()
      const headers=new Headers(req.headers);headers.delete('If-None-Match');headers.delete('If-Modified-Since')
      const response=await env.ASSETS.fetch(new Request(req,{headers}))
      if(!current)return response
      const content=await loadWebsite(env.DB,current.season.year,current.season.site)
      return renderSiteHtml(response,preview?(content.draft??content.published):content.published,preview)
    }
    if(!path.startsWith('/api/')&&!path.startsWith('/admin')) return env.ASSETS.fetch(req)
    if(path.startsWith('/admin')) {
      const response=await env.ASSETS.fetch(req)
      if(!response.headers.get('Content-Type')?.includes('text/html'))return response
      const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store')
      return new Response(response.body,{status:response.status,headers})
    }
    if(path!=='/api/board')return json({error:'Unknown resource'},404)
    const current=await load()
    if(!current)return json({error:'Run npm run setup'},503)
    const {season,board}=current
    const year=season.year
    if(role!=='Coach'&&role!=='Editor'&&role!=='Grounds')return json({error:'Select a preview role'},403)
    const published=(await loadWebsite(env.DB,year,season.site)).published
    const guideYear=Number(published.season), roster=validateDiamondRoster(published.diamondLocations)
    const view=(b:Board)=>({...viewBoard(b,role,user?.id),year,guideYear,diamondRoster:roster})
    if(req.method==='GET')return json(view(board))
    if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||req.headers.get('Content-Type')!=='application/json')return json({error:'Request denied'},403)
    const raw=await req.text()
    if(raw.length>4096)return json({error:'Request too large'},413)
    let next:Board
    try{
      const command=JSON.parse(raw) as Change & {year:number,revision:number}
      if(command.year!==year||command.revision!==board.revision)return json({error:'Content changed. Reload before saving.'},409)
      next=apply(board,role,command,Date.now(),user?.id,roster)
    }catch(e){return json({error:e instanceof Error?e.message:'Invalid update'},400)}
    const result=await db.insert(publishing).values({year,revision:next.revision,content:next})
      .onConflictDoUpdate({target:publishing.year,set:{revision:next.revision,content:next},setWhere:eq(publishing.revision,board.revision)}).returning({year:publishing.year})
    if(!result.length)return json({error:'Content changed. Reload before saving.'},409)
    return json(view(next))
  }
}
