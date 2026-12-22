import React, {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {divisions,ids,years,validLink} from '../src/model'
import type {Division} from '../src/model'
import {csv,table,guess,summarize} from '../src/import'
import demo from '../samples/demo.csv?raw'
import './style.css'

type Summary={division:Division,count:number,updated:string}
type Links=Record<string,string>
const unique=(rows:string[][],i:number)=>[...new Set(rows.map(r=>r[i]))]
type FormRow={division:Division,url:string}
function request(kind:'totals',year:number):Promise<Summary[]>
function request(kind:'forms',year:number):Promise<FormRow[]>
function request(kind:string,year:number,data:object):Promise<unknown>
async function request(kind:string,year:number,data?:object){
  const res=await fetch('/api/'+kind+'/'+year,data?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  if(!res.ok)throw Error('Unable to '+(data?'save':'load')+'. Check the local server and try again.')
  return res.json()
}
async function read(file:File){
  if(file.size>5_000_000)throw Error('Choose a file under 5 MB.')
  if(/\.csv$/i.test(file.name))return table(csv(await file.text()))
  if(!/\.xlsx$/i.test(file.name))throw Error('Choose a CSV or XLSX file.')
  const Excel=await import('exceljs')
  const book=new Excel.Workbook()
  await book.xlsx.load(await file.arrayBuffer())
  const sheet=book.worksheets[0]
  if(!sheet||sheet.rowCount>10001||sheet.columnCount>300)throw Error('Check the first worksheet size.')
  const rows:string[][]=[]
  sheet.eachRow(row=>{
    const cells=Array.from({length:sheet.columnCount},(_,i)=>row.getCell(i+1).text.trim())
    if(cells.some(Boolean))rows.push(cells)
  })
  return table(rows)
}
function Importer({data,example,year,previous,save}:{data:ReturnType<typeof table>,example:boolean,year:number,previous:Summary[],save:(counts:object)=>Promise<void>}){
  const {body,headers}=data
  const find=(regex:RegExp)=>headers.findIndex(h=>regex.test(h))
  const [division,setDivision]=useState(find(/^(division|age group|program|form( name)?|registration form)$/i))
  const [status,setStatus]=useState(find(/^(registration )?status$/i))
  const [id,setId]=useState(find(/^registration[ _-]?(id|number)$/i))
  const [included,setIncluded]=useState<string[]>([])
  const [overrides,setOverrides]=useState(new Map<string,string>())
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState(false)
  const labels=division<0?[]:unique(body,division)
  const states=status<0?[]:unique(body,status)
  const groups=new Map(labels.map(l=>[l,overrides.get(l)??guess(l)]))
  const result=summarize(body,{division,status,id,include:included,groups})
  const affected=ids.filter(d=>result.counts[d]!=null)
  const invalid=[division,status,id].filter(i=>i>=0)
  const blocked=division<0||labels.length>40||states.length>40||!affected.length||!!result.unresolved||new Set(invalid).size!==invalid.length
  function column(title:string,value:number,set:(n:number)=>void,blank:string){
    return <label>{title}<select value={value} onChange={e=>set(+e.target.value)}><option value="-1">{blank}</option>{headers.map((h,i)=><option key={i} value={i}>{h}</option>)}</select></label>
  }
  return <div onChangeCapture={e=>{if((e.target as HTMLInputElement).name!=='confirm')setConfirm(false)}}>
    <h3>{example?'Practice file · saving disabled':'Review file'} · {body.length} rows</h3>
    <div className="grid gap-4 md:grid-cols-3">
      {column('Division or form',division,n=>{setDivision(n);setOverrides(new Map())},'Select column')}
      {column('Registration status',status,n=>{setStatus(n);setIncluded([])},'Include every status')}
      {column('Unique registration ID',id,setId,'Count each row')}
    </div>
    {status<0&&<p>Every status will count. Use a filtered export if it includes cancellations or waitlists.</p>}
    {id<0&&<p>Without a registration ID, repeated rows count separately.</p>}
    {labels.length>40||states.length>40?<p>Too many categories. Check your columns.</p>:<>
      {status>=0&&<><h3>Include these statuses</h3><div className="flex gap-4 flex-wrap">{states.map(s=><label key={s}><input type="checkbox" checked={included.includes(s)} onChange={e=>setIncluded(e.target.checked?[...included,s]:included.filter(v=>v!==s))}/> {s||'(empty)'}</label>)}</div></>}
      <h3>Match TeamLinkt groups</h3>
      <div className="grid gap-4 md:grid-cols-3">{labels.map(l=><label key={l}>{l||'(empty)'}<select value={groups.get(l)} onChange={e=>setOverrides(new Map(overrides).set(l,e.target.value))}>
        <option value="">Choose division</option>{ids.map(d=><option key={d} value={d}>{divisions[d]}</option>)}<option value="skip">Exclude</option>
      </select></label>)}</div>
    </>}
    <h3>Preview for {year}</h3>
    <div className="grid gap-2 sm:grid-cols-3">{ids.map(d=><div key={d} className="preview">{divisions[d]} &nbsp; {previous.find(r=>r.division===d)?.count??'—'} → <b>{result.counts[d]??'unchanged'}</b></div>)}</div>
    <p>{result.skipped} excluded · {result.duplicates} repeated IDs · {result.unresolved} unresolved rows</p>
    {result.unresolved>0&&<p>Resolve unmapped groups, missing IDs or conflicting divisions before saving.</p>}
    {!example&&<><label><input name="confirm" type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> This is a complete {year} export for the divisions shown with new totals. Replace those counts.</label>
    <button className="primary" disabled={!confirm||blocked||busy} onClick={async()=>{setBusy(true);await save(result.counts);setBusy(false)}}>Save division totals</button></>}
  </div>
}

function Dashboard({year}:{year:number}){
  const [totals,setTotals]=useState<Summary[]>([])
  const [links,setLinks]=useState<Links>({})
  const [data,setData]=useState<ReturnType<typeof table>>()
  const [example,setExample]=useState(false)
  const [message,setMessage]=useState('')
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [tab,setTab]=useState('Import registrations')
  useEffect(()=>{
    Promise.all([request('totals',year),request('forms',year)]).then(([rows,forms])=>{
      setTotals(rows);setLinks(Object.fromEntries(forms.map((r:{division:string,url:string})=>[r.division,r.url])));setReady(true)
    }).catch(e=>setMessage(e.message))
  },[year])
  async function save(kind:string,values:object){
    setMessage('')
    try{
      await request(kind,year,values)
      if(kind==='totals'){setTotals(await request(kind,year));setData(undefined)}
      setMessage(kind==='forms'?'TeamLinkt links saved.':'Division totals saved. The file was not uploaded.')
    }catch(e){setMessage((e as Error).message)}
  }
  return <>
    <div className="grid grid-cols-3 gap-2 sm:gap-5">{ids.map(d=>{
      const row=totals.find(r=>r.division===d)
      return <section key={d} className="stat"><b>{divisions[d]}</b><strong>{row?.count??'—'}</strong><small>{row?new Date(row.updated).toLocaleDateString('en-CA',{timeZone:'America/Regina'}):'No import'}</small></section>
    })}</div>
    <div className="flex gap-6 mt-8">{['Import registrations','TeamLinkt links'].map(t=><button className="tab" key={t} aria-pressed={t===tab} onClick={()=>{setTab(t);setMessage('');setData(undefined)}} disabled={busy}>{t}</button>)}</div>
    <section className="panel">
    <p role="status">{message}</p>
    {ready&&tab==='TeamLinkt links'&&<>
      <h2>Registration forms</h2>
      <p>Paste the standard public form URL from TeamLinkt. Leave blank to use the HMBA directory. Only the published season appears on the site.</p>
      {ids.map(d=><label className="block mt-4" key={d}>{divisions[d]}<input type="url" value={links[d]??''} onChange={e=>setLinks({...links,[d]:e.target.value.trim()})} placeholder="https://app.teamlinkt.com/register/…"/></label>)}
      {Object.values(links).every(validLink)?<button className="primary" onClick={()=>save('forms',Object.fromEntries(ids.map(d=>[d,links[d]||''])))}>Save links for {year}</button>:<p>Use an HTTPS app.teamlinkt.com/register/ URL.</p>}
    </>}
    {ready&&tab==='Import registrations'&&<>
      <h2>TeamLinkt registration export</h2>
      <p>Use one season per file and one row per registration. Only division counts leave this browser. Payment details and player names stay out of Clubhouse.</p>
      {!data?<div className="drop">
        <label>Choose CSV or Excel file<input className="block w-full mt-3" disabled={busy} type="file" accept=".csv,.xlsx" onChange={async e=>{
          const f=e.target.files?.[0];e.target.value='';if(!f)return
          setBusy(true);setExample(false);setMessage('')
          try{setData(await read(f))}catch(err){setMessage(f.name.endsWith('.xlsx')?'Check the first worksheet or export to CSV.':(err as Error).message)}finally{setBusy(false)}
        }}/></label>
        <p>5 MB maximum · First worksheet only · Header row required</p>
        <button className="underline" disabled={busy} onClick={()=>{setMessage('');setExample(true);setData(table(csv(demo)))}}>Try a practice file</button>
      </div>:<><button className="underline" onClick={()=>setData(undefined)}>Discard file</button>
        <Importer data={data} example={example} year={year} previous={totals} save={v=>save('totals',v)}/></>}
    </>}
    </section>
  </>
}
function App(){
  const [year,setYear]=useState(2027)
  return <><header><div className="flex items-center gap-3"><img src="/assets/HMBA_Logo_white.png" width="58" alt=""/><div><small>HUMBOLDT BASEBALL</small><h2>Clubhouse</h2></div><a href="/" className="ml-auto">View site ↗</a></div></header>
  <main><div className="flex justify-between items-end mb-6 flex-wrap gap-3"><div><small>LOCAL PREVIEW &nbsp; / &nbsp; REGISTRAR</small><h1>Registration</h1></div>
  <label>Season<select value={year} onChange={e=>setYear(+e.target.value)}>{years.map(y=><option key={y}>{y}</option>)}</select></label></div>
  <Dashboard key={year} year={year}/></main></>
}
createRoot(document.getElementById('root')!).render(<App/>)
