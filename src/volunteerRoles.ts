import type {Role} from './publishing.ts'

export const volunteerRoles = ['Administrator','Editor','Coach','Grounds'] as const
export type VolunteerRole = typeof volunteerRoles[number]
export const isVolunteerRole = (value:unknown):value is VolunteerRole => volunteerRoles.some(role=>role===value)
export const contentRole = (role:VolunteerRole):Role => role==='Administrator'?'Editor':role
export const roleDescriptions:Record<VolunteerRole,string> = {
  Administrator:'Manage volunteer access, contact form messages and all editor tasks.',
  Editor:'Review, publish and manage site content, photographs and field reports.',
  Coach:'Create announcements and player spotlights for editorial review.',
  Grounds:'Post or clear all or selected diamond conditions.',
}

export type VolunteerAccount = {
  email:string; name:string; role:VolunteerRole; active:boolean; revision:number; updatedAt:string
}
export type AccessEvent = {
  id:number; email:string; actor:string; action:string; previousRole:VolunteerRole|null;
  role:VolunteerRole; previousActive:boolean|null; active:boolean; at:string
}
export type VolunteerDirectory = { currentEmail:string; items:VolunteerAccount[]; history:AccessEvent[] }
export type VolunteerProfile = { email:string; name:string; role:VolunteerRole; revision:number }

export function normalizeDisplayName(value:unknown) {
  if(typeof value!=='string'||value.trim().length>100||/[\u0000-\u001f\u007f]/.test(value))throw Error('Enter a name of up to 100 characters (or leave it blank).')
  return value.trim()
}

export function normalizeEmail(value:unknown) {
  if(typeof value!=='string')throw Error('Enter a valid email address.')
  const email=value.trim().toLowerCase()
  if(email.length>254||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z0-9]{2,63}$/.test(email)||email.includes('..')||email.split('@')[0].length>64)throw Error('Enter a valid email address.')
  const local=email.split('@')[0]
  if(local.startsWith('.')||local.endsWith('.'))throw Error('Enter a valid email address.')
  return email
}
