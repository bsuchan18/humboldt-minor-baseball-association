import {createRemoteJWKSet,jwtVerify} from 'jose'
import {isVolunteerRole,type VolunteerProfile} from './volunteerRoles.ts'

export type AccessEnv={DB:D1Database;ACCESS_ISSUER?:string;ACCESS_AUD?:string}
const keys = new Map<string,ReturnType<typeof createRemoteJWKSet>>()

export async function volunteer(req:Request,env:AccessEnv){
  const issuer=env.ACCESS_ISSUER, audience=env.ACCESS_AUD
  const assertion=req.headers.get('Cf-Access-Jwt-Assertion')
  if(!assertion||!issuer||!audience||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)) return null
  if(!keys.has(issuer)) keys.set(issuer,createRemoteJWKSet(new URL('/cdn-cgi/access/certs',issuer)))
  try{
    const {payload}=await jwtVerify(assertion,keys.get(issuer)!,{
      issuer,audience,algorithms:['RS256'],requiredClaims:['exp','email','sub']
    })
    if(typeof payload.email!=='string'||typeof payload.sub!=='string'||!payload.sub)return null
    const email=payload.email.trim().toLowerCase()
    const entry=await env.DB.prepare('SELECT role,name,revision FROM volunteer_accounts WHERE email=? AND active=1').bind(email).first<Omit<VolunteerProfile,'email'>>()
    if(!entry||!isVolunteerRole(entry.role))return null
    return {role:entry.role,name:entry.name,revision:entry.revision,id:payload.sub,email}
  }catch{return null}
}
