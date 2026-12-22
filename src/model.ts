export const divisions = {rally:'Rally Cap','11u':'11U','13u':'13U'}
export type Division = keyof typeof divisions
export const ids = Object.keys(divisions) as Division[]
export const years = [2026,2027]
export function validLink(value:unknown):value is string {
  if (typeof value!=='string' || value.length>1000) return false
  if(value==='') return true
  try {
    const url=new URL(value)
    return url.origin==='https://app.teamlinkt.com' && !url.username && !url.password &&
      url.pathname.startsWith('/register/') && url.pathname.length>10
  } catch {return false}
}
export function validBody(value:unknown, kind:string) {
  if (!value || typeof value!=='object' || Array.isArray(value)) return false
  const items=Object.entries(value)
  return items.length>0 && items.every(([key,v])=> ids.includes(key as Division) &&
    (kind==='forms' ? validLink(v) : Number.isInteger(v) && v>=0 && v<=10000))
}
