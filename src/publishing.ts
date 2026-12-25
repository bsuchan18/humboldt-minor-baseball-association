import { blankReport, diamondRows, isDiamondState, legacyDiamondReport, noDiamondNote, type DiamondLocation, type DiamondUpdate, type FieldReport } from './diamonds.ts'
export type Role = 'Coach' | 'Editor' | 'Grounds'
export type HistoryEvent = {
  at: string
  role: Role
  actor?: string
  label: string
  note?: string
  publishAt?: string
}
export type Post = {
  id: string
  owner?: string
  updatedAt?: string
  kind: 'Notice' | 'Spotlight'
  title: string
  text: string
  consent: boolean
  stage: 'Draft' | 'Review' | 'Scheduled' | 'Published' | 'Returned' | 'Archived'
  author: Role
  expires: string
  // Saskatchewan local time (YYYY-MM-DDTHH:mm). An approved future post
  // becomes visible on the first request at or after this time, without a cron job.
  publishAt?: string
  reviewNote?: string
  history?: HistoryEvent[]
}
export type Board = {
  revision: number
  posts: Post[]
  field?: FieldReport
  diamondReports?: Record<string, FieldReport>
}
export type Change = {
  action: 'saveDraft' | 'discardDraft' | 'saveLive' | 'submit' | 'publish' | 'return' | 'archive' | 'field' | 'diamonds'
  id?: string
  kind?: Post['kind']
  title?: string
  text?: string
  expires?: string
  publishAt?: string
  consent?: boolean
  feedback?: string
  state?: string
  message?: string
  diamondUpdates?: DiamondUpdate[]
}
export const empty = (): Board => ({ revision: 0, posts: [] })
function line(value: unknown, max: number, optional = false) {
  if (optional && value == null) return ''
  if (typeof value !== 'string' || (!optional && !value.trim()) || value.trim().length > max)
    throw Error('Check the required fields and text lengths.')
  return value.trim()
}
const SK_OFFSET = 6 * 60 * 60 * 1000
export const skMinute = (now = Date.now()) => new Date(now - SK_OFFSET).toISOString().slice(0, 16)
export function scheduleTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return NaN
  const ms = Date.parse(value + ':00-06:00')
  return Number.isFinite(ms) && skMinute(ms) === value ? ms : NaN
}
function expiryDate(value: unknown) {
  if (value == null || value === '') return ''
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  ) throw Error('Check the expiry date.')
  return value
}
function schedule(value: unknown, expires: string, now: number, draft = false) {
  if (value == null || value === '') return ''
  if (typeof value !== 'string' || !Number.isFinite(scheduleTime(value)))
    throw Error('Enter a valid Saskatchewan publication date and time.')
  if (!draft && scheduleTime(value) <= now) throw Error('Choose a future publication time, or publish now.')
  if (!draft && expires && value.slice(0, 10) > expires)
    throw Error('Publication must be on or before the last day to display.')
  return value
}
export function expired(p: Post, now = Date.now()) {
  return !!p.expires && Date.parse(p.expires + 'T23:59:59.999-06:00') < now
}
export function postStage(p: Post, now = Date.now()): Post['stage'] | 'Scheduled' | 'Expired' {
  if (p.stage !== 'Published' && p.stage !== 'Scheduled') return p.stage
  if (expired(p, now)) return 'Expired'
  // Keep future content in its own persisted stage. An older Worker rollback
  // will hide this content, rather than accidentally publishing it early.
  if (p.stage === 'Scheduled' && (!p.publishAt || !Number.isFinite(scheduleTime(p.publishAt)))) return 'Scheduled'
  if (p.publishAt && scheduleTime(p.publishAt) > now) return 'Scheduled'
  return 'Published'
}
const owns = (p: Post, role: Role, owner?: string) => p.author === role && p.owner === owner
// Private drafts are visible only to their creator, including when the viewer is
// another editor. Returned submissions stay in the review workflow until resubmitted.
export function viewBoard(board: Board, role: Role, owner?: string) {
  return {
    ...board,
    posts: board.posts
      .filter(p => role !== 'Grounds' && (owns(p, role, owner) || (role === 'Editor' && p.stage !== 'Draft')))
      .map(({ owner: _owner, history, ...p }) => ({
        ...p,
        mine: _owner === owner && p.author === role,
        history: history?.map(({ actor: _actor, ...event }) => event),
      })),
  }
}
export function apply(board: Board, role: Role, c: Change, now = Date.now(), owner?: string, roster: readonly DiamondLocation[] = []): Board {
  const next = structuredClone(board)
  next.revision++
  const at = new Date(now).toISOString()
  function event(post: Post, label: string, extra: Pick<HistoryEvent, 'note' | 'publishAt'> = {}) {
    post.updatedAt = at
    post.history = [...(post.history ?? []), { at, role, actor: owner, label, ...extra }]
  }
  if (c.action === 'field' || c.action === 'diamonds') {
    if (role !== 'Grounds' && role !== 'Editor') throw Error('Grounds or editor access required.')
    if (c.action === 'field' && !isDiamondState(c.state)) throw Error('Select a field status.')
    const message = line(c.message, 150, true) || noDiamondNote
    // Retain support for a legacy all-fields command; a scoped update always
    // validates against the currently published field list, not client labels.
    if (c.action === 'field' && !roster.length) {
      next.field = { state: c.state as FieldReport['state'], message, updatedAt: at }
      return next
    }
    const updates = c.action === 'field' ? roster.map(({id}) => ({id, state: c.state})) : c.diamondUpdates
    if (!Array.isArray(updates) || !updates.length || updates.length > roster.length) throw Error('Choose at least one listed diamond.')
    const allowed = new Set(roster.map(row => row.id)), seen = new Set<string>()
    for (const update of updates) {
      if (!update || !allowed.has(update.id) || seen.has(update.id) || !isDiamondState(update.state)) throw Error('Check the diamond selections and refresh the report.')
      seen.add(update.id)
    }
    next.diamondReports = Object.fromEntries(roster.map(({id}) => [id, board.diamondReports === undefined ? board.field ?? blankReport() : board.diamondReports[id] ?? blankReport()]))
    for (const update of updates) next.diamondReports[update.id] = { state: update.state as FieldReport['state'], message: update.state === 'UNPOSTED' ? blankReport().message : message, updatedAt: at }
    next.field = legacyDiamondReport(diamondRows(next, roster, now), now)
    return next
  }
  if (role !== 'Coach' && role !== 'Editor') throw Error('Content access required.')
  const post = next.posts.find((p) => p.id === c.id)
  if (c.action === 'discardDraft') {
    if (!post || post.stage !== 'Draft' || !owns(post, role, owner)) throw Error('Only the author can discard this draft.')
    next.posts = next.posts.filter(p => p.id !== post.id)
    return next
  }
  if (c.action === 'saveDraft' || c.action === 'submit' || c.action === 'saveLive') {
    const draft = c.action === 'saveDraft', live = c.action === 'saveLive'
    if (live && role !== 'Editor') throw Error('Only an editor can publish.')
    if (c.id && !post) throw Error('This post is no longer available.')
    if (post && post.kind !== c.kind) throw Error('Keep the original post type.')
    const existingLive = post?.stage === 'Published' || post?.stage === 'Scheduled'
    if (post && !(live && existingLive) &&
      (!['Draft', 'Returned'].includes(post.stage) || !owns(post, role, owner)))
      throw Error('Only the original author can edit this draft or returned submission.')
    if (c.kind !== 'Notice' && c.kind !== 'Spotlight') throw Error('Choose a content type.')
    if (!draft && c.kind === 'Spotlight' && c.consent !== true) throw Error('Confirm publication permission first.')
    const expires = expiryDate(c.expires)
    const title = line(c.title, 64, draft)
    const text = line(c.text, c.kind === 'Notice' ? 300 : 180, draft)
    if (draft && !title && !text) throw Error('Add a headline or message before saving a draft.')
    // Publication scheduling is an editorial decision. A live post cannot be
    // taken offline by assigning a new future start time while editing it.
    if (c.publishAt && (role !== 'Editor' || c.action === 'submit')) throw Error('Only an editor can schedule publication.')
    let publishAt = ''
    if (existingLive && postStage(post!, now) !== 'Scheduled') {
      if (c.publishAt && c.publishAt !== post!.publishAt) throw Error('A live post cannot be rescheduled.')
      publishAt = post!.publishAt ?? ''
    } else if (live || draft) publishAt = schedule(c.publishAt, expires, now, draft)
    const item: Post = {
      owner: post ? post.owner : owner,
      updatedAt: at,
      id: post?.id ?? crypto.randomUUID(),
      author: post?.author ?? role,
      kind: c.kind,
      title,
      text,
      stage: live ? (publishAt && scheduleTime(publishAt) > now ? 'Scheduled' : 'Published') : draft ? (post?.stage === 'Returned' ? 'Returned' : 'Draft') : 'Review',
      consent: c.kind === 'Spotlight' && c.consent === true,
      expires,
      publishAt: publishAt || undefined,
      reviewNote: post?.reviewNote,
      history: post?.history,
    }
    if (!draft && expired(item, now)) throw Error('The expiry date has passed.')
    event(item, draft ? 'Draft saved' : live
      ? postStage(item, now) === 'Scheduled' ? 'Publication scheduled' : existingLive ? 'Published changes' : 'Published'
      : post?.stage === 'Returned' ? 'Resubmitted for review' : 'Submitted for review',
      live && postStage(item, now) === 'Scheduled' ? { publishAt } : {})
    if (post) Object.assign(post, item)
    else next.posts.unshift(item)
    return next
  }
  if (role !== 'Editor' || !post || (post.stage === 'Draft' && !owns(post, role, owner)))
    throw Error('An editor must review this item.')
  if (c.action === 'archive' && post.stage !== 'Archived' && post.stage !== 'Draft') {
    post.stage = 'Archived'
    event(post, 'Archived')
  } else if (c.action === 'return' && post.stage === 'Review') {
    const feedback = line(c.feedback, 300)
    post.stage = 'Returned'
    post.reviewNote = feedback
    event(post, 'Returned for edits', { note: feedback })
  } else if (c.action === 'publish' && (post.stage === 'Review' || postStage(post, now) === 'Scheduled')) {
    if (expired(post, now)) throw Error('Return this item for a new expiry date.')
    if (post.kind === 'Spotlight' && !post.consent) throw Error('Publication permission is required.')
    const publishAt = schedule(c.publishAt, post.expires, now)
    post.stage = publishAt ? 'Scheduled' : 'Published'
    post.publishAt = publishAt || undefined
    event(post, publishAt ? 'Publication scheduled' : 'Published', publishAt ? { publishAt } : {})
  } else throw Error('This action is unavailable.')
  return next
}
export function publicContent(board: Board, now = Date.now()) {
  const live = board.posts.filter((p) => postStage(p, now) === 'Published')
  return {
    notices: live
      .filter((p) => p.kind === 'Notice')
      .map((p) => ({ category: 'HMBA NEWS', title: p.title, text: p.text })),
    cards: live
      .filter((p) => p.kind === 'Spotlight' && p.consent)
      .map((p) => ({
        label: 'PLAYER SPOTLIGHT',
        title: p.title,
        text: p.text,
        image: 'assets/HMBA_Logo_white.png',
        alt: 'HMBA crest',
        crest: true,
      })),
    field: board.field && now - Date.parse(board.field.updatedAt) < 86400000 ? board.field : undefined,
  }
}
