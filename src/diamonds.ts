export const diamondStates = ['OPEN', 'CAUTION', 'CLOSED', 'UNPOSTED'] as const
export type DiamondState = typeof diamondStates[number]
export const diamondLabels: Record<DiamondState, string> = { OPEN: 'Open', CAUTION: 'Caution', CLOSED: 'Closed', UNPOSTED: 'Not posted' }
export const isDiamondState = (value: unknown): value is DiamondState => diamondStates.some(state => state === value)
export const noDiamondNote = 'Check with your coach before heading out.'
export const reportLifetime = 24 * 60 * 60 * 1000
export type DiamondLocation = { id: string; name: string; park: string }
export type FieldReport = { state: DiamondState; message: string; updatedAt: string }
export type DiamondRow = DiamondLocation & FieldReport
export type DiamondUpdate = { id: string; state: DiamondState }
// These are the fields already named on the HMBA ballpark guide. Editors can
// maintain the individual roster independently of the directional park cards.
export const defaultDiamonds: readonly DiamondLocation[] = [
  { id: 'centennial-5', name: 'Diamond 5', park: 'Centennial Park' },
  { id: 'bill-brecht-north', name: 'North Diamond', park: 'Bill Brecht Memorial Park' },
  { id: 'bill-brecht-south', name: 'South Diamond', park: 'Bill Brecht Memorial Park' },
  { id: 'hci-rally-cap', name: 'Rally Cap fields', park: 'HCI Green Space' },
]
export const blankReport = (): FieldReport => ({ state: 'UNPOSTED', message: noDiamondNote, updatedAt: '' })
export function freshReport(report: FieldReport | undefined, now = Date.now()): FieldReport {
  if (!report || !isDiamondState(report.state) || report.state === 'UNPOSTED') return blankReport()
  const age = now - Date.parse(report.updatedAt)
  return Number.isFinite(age) && age >= 0 && age < reportLifetime ? report : blankReport()
}
export type ReportBoard = { field?: FieldReport; diamondReports?: Record<string, FieldReport> }
export function diamondRows(board: ReportBoard, roster: readonly DiamondLocation[], now = Date.now()): DiamondRow[] {
  return roster.map(location => ({ ...location, ...freshReport(board.diamondReports === undefined ? board.field : board.diamondReports[location.id], now) }))
}
export function summarizeDiamonds(rows: readonly DiamondRow[]) {
  const counts = { OPEN: 0, CAUTION: 0, CLOSED: 0, UNPOSTED: 0 }
  for (const row of rows) counts[row.state]++
  const parts = diamondStates.filter(state => counts[state] > 0)
  const state: DiamondState | 'MIXED' = !rows.length ? 'UNPOSTED' : parts.length === 1 ? parts[0] : 'MIXED'
  return { state, counts, text: parts.map(state => `${counts[state]} ${diamondLabels[state].toLowerCase()}`).join(' · ') || 'No diamonds configured' }
}
// Compatibility summary for older clients: never present a mixed or partially
// unknown report as all open. The oldest timestamp is the conservative expiry.
export function legacyDiamondReport(rows: readonly DiamondRow[], now = Date.now()): FieldReport {
  const summary = summarizeDiamonds(rows)
  if (summary.state === 'MIXED' || summary.state === 'UNPOSTED') return { ...blankReport(), updatedAt: new Date(now).toISOString() }
  return { state: summary.state, message: rows.every(r => r.message === rows[0].message) ? rows[0].message : 'See individual diamond details.', updatedAt: rows.map(r => r.updatedAt).sort()[0] }
}
export function validateDiamondRoster(raw: unknown): DiamondLocation[] {
  if (!Array.isArray(raw) || raw.length > 25) throw Error('The diamond list must contain at most 25 fields.')
  const ids = new Set<string>(), names = new Set<string>()
  return raw.map(item => {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(item.id) || ids.has(item.id)) throw Error('Each diamond requires a unique field ID.')
    if (typeof item.name !== 'string' || !item.name.trim() || item.name.trim().length > 70 || typeof item.park !== 'string' || item.park.trim().length > 100) throw Error('Enter a diamond name and optional park (70 / 100 characters).')
    const name = item.name.trim(), park = item.park.trim(), key = `${park.toLowerCase()}\0${name.toLowerCase()}`
    if (names.has(key)) throw Error('Each diamond must have a distinct name within its park.')
    ids.add(item.id); names.add(key)
    return { id: item.id, name, park }
  })
}
