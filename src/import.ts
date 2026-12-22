import {ids} from './model.ts'
import type {Division} from './model.ts'

export function csv(raw:string) {
  const s=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  const rows:string[][]=[]
  let row:string[]=[], field='', quoted=false, closed=false
  for(let i=0;i<=s.length;i++){
    const c=s[i]??'\n'
    if(quoted){
      if(c!=='"')field+=c
      else if(s[i+1]==='"'){field+='"';i++}
      else {quoted=false;closed=true}
    }else if(c===','||c==='\n'){
      row.push(field.trim());field='';closed=false
      if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
    }else if(c==='"'&&!field&&!closed)quoted=true
    else if(closed||c==='"')throw Error('Invalid CSV quotes. Export as UTF-8 CSV.')
    else field+=c
  }
  if(quoted)throw Error('Missing closing quote.')
  return rows
}
export function table(rows:string[][]){
  const [headers,...body]=rows
  if(!headers?.length||!body.length||body.length>10000)throw Error('Choose a file with headers and 1–10,000 registrations.')
  if(headers.some(h=>!h)||new Set(headers.map(h=>h.toLowerCase())).size!==headers.length)throw Error('Column titles must be unique and nonempty.')
  if(body.some(r=>r.length!==headers.length))throw Error('Column counts vary. Check the export.')
  return {headers,body}
}
export type Mapping={division:number,status:number,id:number,include:string[],groups:Map<string,string>}
export function guess(label:string) {
  const matches=label.toLowerCase().match(/\b(rally\s*cap|11\s*u|13\s*u|15\s*u|18\s*u)\b/g)
  if(!matches||matches.length!==1)return ''
  const key=matches[0].replace(/\s/g,'').replace('rallycap','rally')
  return ids.find(id=>id===key)??''
}
export function summarize(rows:string[][],m:Mapping) {
  const seen=new Map<string,string>()
  const counts:Partial<Record<Division,number>>={}
  let skipped=0,duplicates=0,unresolved=0
  for(const row of rows){
    const group=m.groups.get(row[m.division])
    if(group==='skip'||(m.status>=0&&!m.include.includes(row[m.status]))){skipped++;continue}
    if(!group||!ids.includes(group as Division)){unresolved++;continue}
    if(m.id>=0){
      const key=row[m.id]
      if(!key){unresolved++;continue}
      if(seen.has(key)){
        if(seen.get(key)!==group)unresolved++
        else duplicates++
        continue
      }
      seen.set(key,group)
    }
    const d=group as Division
    counts[d]=(counts[d]??0)+1
  }
  return {counts,skipped,duplicates,unresolved}
}
