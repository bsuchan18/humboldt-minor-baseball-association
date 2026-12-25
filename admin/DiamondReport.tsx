import { useState } from 'react'
import { diamondLabels, diamondStates, summarizeDiamonds, type DiamondRow, type DiamondState, type DiamondUpdate } from '../src/diamonds'

export function DiamondStatusList({ rows }: { rows: DiamondRow[] }) {
  const summary = summarizeDiamonds(rows)
  return <>
    <p className="diamond-counts">{summary.text}</p>
    {!rows.length && <p>Ask an editor to add fields under Website content → Ballparks.</p>}
    <ul className="diamond-status-list" aria-label="Individual diamond conditions">
      {rows.map(row => <li key={row.id}>
        <div className="diamond-name"><strong>{row.name}</strong>{row.park && <small>{row.park}</small>}</div>
        <span className={'badge ' + row.state}><i />{diamondLabels[row.state]}</span>
        {row.state !== 'UNPOSTED' && <div className="diamond-note"><span>{row.message}</span><small>Updated {new Date(row.updatedAt).toLocaleString('en-CA', {timeZone:'America/Regina',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})} SK time</small></div>}
      </li>)}
    </ul>
  </>
}

export function DiamondEditor({ rows, save, close }: { rows: DiamondRow[]; save: (updates: DiamondUpdate[], message: string) => void; close: () => void }) {
  const [pending, setPending] = useState<Record<string,DiamondState|''>>({})
  const [bulk,setBulk] = useState<DiamondState|''>('')
  const [note,setNote] = useState('')
  const updates = rows.flatMap(row => pending[row.id] ? [{id:row.id,state:pending[row.id] as DiamondState}] : [])
  const options = diamondStates.map(state => <option key={state} value={state}>{diamondLabels[state]}</option>)
  return <form onSubmit={e => { e.preventDefault(); if(updates.length)save(updates,note) }}>
    <p>Set every listed diamond at once, or change only the fields mentioned in the City update. Changes appear on the website immediately and expire individually after 24 hours.</p>
    <div className="diamond-bulk">
      <label>Set all listed diamonds<select value={bulk} onChange={e=>setBulk(e.target.value as DiamondState|'')}><option value="">Choose a status</option>{options}</select></label>
      <button type="button" className="secondary" disabled={!bulk||!rows.length} onClick={()=>{if(bulk)setPending(Object.fromEntries(rows.map(row=>[row.id,bulk])))}}>Apply to all</button>
    </div>
    <div className="diamond-edit-heading"><strong>Individual diamonds</strong><button type="button" className="link" disabled={!updates.length} onClick={()=>{setPending({});setBulk('')}}>Reset selections</button></div>
    <div className="diamond-edit-list">
      {rows.map(row=><div className="diamond-edit-row" key={row.id}>
        <div className="diamond-name"><strong>{row.name}</strong>{row.park&&<small>{row.park}</small>}<span className={'badge '+row.state}>Current: {diamondLabels[row.state]}</span></div>
        <label><span className="diamond-sr-only">New status for {row.name} {row.park}</span><select aria-label={`New status for ${row.name}${row.park?' — '+row.park:''}`} value={pending[row.id]??''} onChange={e=>setPending(old=>({...old,[row.id]:e.target.value as DiamondState|''}))}><option value="">Keep current</option>{options}</select></label>
      </div>)}
      {!rows.length&&<p>There are no published diamonds. Ask an editor to add them under Website content → Ballparks.</p>}
    </div>
    <label>Message to families (optional)<textarea value={note} maxLength={150} rows={2} placeholder="e.g. City update: wet infields. Confirm game plans with your coach." onChange={e=>setNote(e.target.value)}/></label>
    <small>{note.length} / 150 characters · Applies only to selected diamonds; clearing a status removes its note.</small>
    <div className="buttons"><button type="button" onClick={close}>Cancel</button><button className="primary" disabled={!updates.length}>{updates.length?`Publish ${updates.length} ${updates.length===1?'diamond':'diamonds'}`:'Publish updates'}</button></div>
  </form>
}
