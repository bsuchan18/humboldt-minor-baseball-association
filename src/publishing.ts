export type Role = 'Coach' | 'Editor' | 'Grounds'
export type Post = {
  id: string
  owner?: string
  updatedAt?: string
  kind: 'Notice' | 'Spotlight'
  title: string
  text: string
  consent: boolean
  stage: 'Review' | 'Published' | 'Returned' | 'Archived'
  author: Role
  expires: string
}
export type Board = {
  revision: number
  posts: Post[]
  field?: { state: string; message: string; updatedAt: string }
}
export type Change = {
  action: 'saveLive' | 'submit' | 'publish' | 'return' | 'archive' | 'field'
  id?: string
  kind?: Post['kind']
  title?: string
  text?: string
  expires?: string
  consent?: boolean
  state?: string
  message?: string
}
export const empty = (): Board => ({ revision: 0, posts: [] })
function line(value: unknown, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    throw Error('Check the required fields and text lengths.')
  return value.trim()
}
export function expired(p: Post, now = Date.now()) {
  return !!p.expires && Date.parse(p.expires + 'T23:59:59.999-06:00') < now
}
export function apply(board: Board, role: Role, c: Change, now = Date.now(), owner?: string): Board {
  const next = structuredClone(board)
  next.revision++
  if (c.action === 'field') {
    if (role !== 'Grounds' && role !== 'Editor') throw Error('Grounds or editor access required.')
    if (!c.state || !['OPEN', 'CAUTION', 'CLOSED', 'UNPOSTED'].includes(c.state))
      throw Error('Select a field status.')
    next.field = { state: c.state, message: line(c.message, 150), updatedAt: new Date(now).toISOString() }
    return next
  }
  if (role !== 'Coach' && role !== 'Editor') throw Error('Content access required.')
  const post = next.posts.find((p) => p.id === c.id)
  if (c.action === 'submit' || c.action === 'saveLive') {
    const live = c.action === 'saveLive'
    if (live && role !== 'Editor') throw Error('Only an editor can publish.')
    if (live && c.id && (!post || post.stage !== 'Published'))
      throw Error('This post is no longer published.')
    if (live && post && post.kind !== c.kind) throw Error('Keep the original post type.')
    if (
      !live &&
      c.id &&
      (!post || post.stage !== 'Returned' || post.author !== role || post.owner !== owner)
    )
      throw Error('This submission cannot be revised.')
    if (c.kind !== 'Notice' && c.kind !== 'Spotlight') throw Error('Choose a content type.')
    if (c.kind === 'Spotlight' && c.consent !== true) throw Error('Confirm publication permission first.')
    const expires = c.expires ?? ''
    if (
      expires &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(expires) ||
        !Number.isFinite(Date.parse(expires)) ||
        new Date(expires).toISOString().slice(0, 10) !== expires)
    )
      throw Error('Check the expiry date.')
    const item: Post = {
      owner: post ? post.owner : owner,
      updatedAt: new Date(now).toISOString(),
      id: post?.id ?? crypto.randomUUID(),
      author: post?.author ?? role,
      kind: c.kind,
      title: line(c.title, 64),
      text: line(c.text, c.kind === 'Notice' ? 300 : 180),
      stage: live ? 'Published' : 'Review',
      consent: c.kind === 'Spotlight' && c.consent === true,
      expires,
    }
    if (expired(item, now)) throw Error('The expiry date has passed.')
    if (post) Object.assign(post, item)
    else next.posts.unshift(item)
    return next
  }
  if (role !== 'Editor' || !post) throw Error('An editor must review this item.')
  if (c.action === 'archive' && post.stage !== 'Archived') post.stage = 'Archived'
  else if (c.action === 'return' && post.stage === 'Review') post.stage = 'Returned'
  else if (c.action === 'publish' && post.stage === 'Review') {
    if (expired(post, now)) throw Error('Return this item for a new expiry date.')
    if (post.kind === 'Spotlight' && !post.consent) throw Error('Publication permission is required.')
    post.stage = 'Published'
  } else throw Error('This action is unavailable.')
  post.updatedAt = new Date(now).toISOString()
  return next
}
export function publicContent(board: Board, now = Date.now()) {
  const live = board.posts.filter((p) => p.stage === 'Published' && !expired(p, now))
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
