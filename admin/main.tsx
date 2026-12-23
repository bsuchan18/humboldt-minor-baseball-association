import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { apply, empty, expired, type Board, type Change, type Post, type Role } from '../src/publishing'
import { Icon, Park } from './Art'
import './style.css'

const demo = import.meta.env.MODE === 'demo'
let memory = empty()
type Item = Post & { mine?: boolean }
type View = Omit<Board, 'posts'> & { posts: Item[]; year: number }
type Screen = 'write' | 'preview' | 'report' | 'read' | 'archive'
const kinds = { Notice: 'Announcement', Spotlight: 'Player spotlight' }
const stages = {
  Review: 'In review',
  Published: 'Published',
  Returned: 'Needs edits',
  Archived: 'Archived',
  Expired: 'Expired',
}
const reports: Record<string, string> = {
  OPEN: 'Open',
  CAUTION: 'Caution',
  CLOSED: 'Closed',
  UNPOSTED: 'Not posted',
}
const zone = 'America/Regina'
const stamp = (date: string) =>
  new Date(date).toLocaleString('en-CA', {
    timeZone: zone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
const status = (p: Post, now: number) => (p.stage === 'Published' && expired(p, now) ? 'Expired' : p.stage)
async function request(role: Role, board?: View, change?: Change): Promise<View> {
  if (demo) {
    if (change) memory = apply(memory, role, change)
    return {
      ...memory,
      year: 2026,
      posts: memory.posts
        .filter((p) => role === 'Editor' || p.author === role)
        .map((p) => ({ ...p, mine: p.author === role })),
    }
  }
  const res = await fetch('/api/board', {
    method: change ? 'POST' : 'GET',
    headers: { 'X-Demo-Role': role, 'Content-Type': 'application/json' },
    body: change ? JSON.stringify({ ...change, revision: board?.revision, year: board?.year }) : undefined,
  })
  if (res.status === 409)
    throw Error(
      'Someone else made an update. Refresh the dashboard and check their changes before trying again.',
    )
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw Error('Please sign in again and reload the page.')
  const data = (await res.json()) as View & { error?: string }
  if (!res.ok) throw Error(data.error || 'Unable to load the dashboard.')
  return data
}
function Modal({
  title,
  children,
  close,
  busy,
}: {
  title: string
  children: ReactNode
  close: () => void
  busy: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="heading"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="row">
        <h2 id="heading">{title}</h2>
        <button disabled={busy} aria-label="Close dialog" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <fieldset disabled={busy}>{children}</fieldset>
    </dialog>
  )
}
function Dashboard({ role, local }: { role: Role; local: boolean }) {
  const [board, setBoard] = useState<View>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [filter, setFilter] = useState('All')
  const [screen, show] = useState<Screen>()
  const [selected, select] = useState<Item>()
  const [draft, setDraft] = useState<Change>({ action: 'submit' })
  const [state, setState] = useState('')
  const [note, setNote] = useState('')
  const [now, tick] = useState(Date.now)
  const editor = role === 'Editor',
    writer = role !== 'Grounds',
    grounds = role !== 'Coach'
  const posts = board?.posts ?? []
  const field = board?.field
  const current = field && field.state !== 'UNPOSTED' && now - Date.parse(field.updatedAt) < 86400000 ? field : undefined
  const code = current?.state ?? 'UNPOSTED'
  const spotlight = draft.kind === 'Spotlight'
  const max = spotlight ? 180 : 300
  const sorted = [...posts].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
  const visible = sorted.filter((p) =>
    filter === 'All' ? p.stage !== 'Archived' : status(p, now) === filter,
  )
  const count = (stage: string) => posts.filter((p) => status(p, now) === stage).length
  const changes = sorted
    .filter((p) => p.updatedAt)
    .map((p) => ({ at: p.updatedAt!, title: p.title, label: stages[p.stage] }))
  if (field) changes.push({ at: field.updatedAt, title: 'Diamond report', label: reports[field.state] })
  const activity = changes.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3)
  async function load() {
    setBusy(true)
    setError('')
    setMsg('')
    try {
      setBoard(await request(role))
      tick(Date.now())
    } catch {
      setError('Could not load the dashboard. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void load()
    const id = setInterval(() => tick(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  function close() {
    show(undefined)
    setError('')
  }
  function open(next: Screen, p?: Item) {
    select(p)
    setMsg('')
    setError('')
    show(next)
  }
  function write(kind: Post['kind'], p?: Item) {
    if (
      draft.kind &&
      (draft.kind !== kind || draft.id !== p?.id) &&
      (draft.text || draft.title) &&
      !confirm('Discard your unfinished post?')
    )
      return
    if (draft.kind !== kind || draft.id !== p?.id)
      setDraft({
        kind,
        id: p?.id,
        title: p?.title,
        text: p?.text,
        expires: p?.expires,
        consent: false,
        action: editor && p?.stage !== 'Returned' ? 'saveLive' : 'submit',
      })
    open('write', p)
  }
  async function save(change: Change) {
    setBusy(true)
    setError('')
    try {
      const result = await request(role, board, change)
      setBoard(result)
      tick(Date.now())
      close()
      setMsg(
        {
          field: 'Diamond report updated.',
          submit: 'Sent for editor review.',
          saveLive: 'Published on the website.',
          publish: 'Published on the website.',
          return: 'Returned to the author for edits.',
          archive: 'Post archived and removed from the site.',
        }[change.action],
      )
      if (
        change.action === 'submit' ||
        change.action === 'saveLive' ||
        (draft.id && draft.id === change.id)
      )
        setDraft({ action: 'submit' })
      if (change.action === 'field') {
        setState('')
        setNote('')
      } else setFilter('All')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const alert = error && (
    <div role="alert">
      {error}{' '}
      <button
        onClick={() => {
          close()
          void load()
        }}
      >
        Refresh dashboard
      </button>
    </div>
  )
  const actions = [
    {
      icon: 'notice',
      title: 'Post announcement',
      desc: 'Share news with families',
      run: () => write('Notice'),
      allowed: writer,
    },
    {
      icon: 'star',
      title: 'Add player spotlight',
      desc: 'Create a baseball card',
      run: () => write('Spotlight'),
      allowed: writer,
    },
    {
      icon: 'field',
      title: 'Update diamonds',
      desc: 'Report field conditions',
      run: () => open('report'),
      allowed: grounds,
    },
  ] as const
  return (
    <main>
      <section className="hero">
        <Park />
        <div className="intro">
          <div className="date">
            {new Date(now).toLocaleDateString('en-CA', {
              timeZone: zone,
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </div>
          <h1>Volunteer dashboard</h1>
          {editor && count('Review') > 0 ? (
            <button onClick={() => setFilter('Review')}>
              {count('Review')} waiting for review <Icon name="arrow" />
            </button>
          ) : (
            <p>
              {editor
                ? 'Manage posts and diamond conditions for the Dodgers.'
                : writer
                  ? 'Share team news and player highlights with families.'
                  : 'Keep families informed about field conditions.'}
            </p>
          )}
        </div>
      </section>
      {msg && (
        <div role="status">
          <Icon name="check" />
          {msg}
          <button aria-label="Dismiss" onClick={() => setMsg('')}>
            <Icon name="close" />
          </button>
        </div>
      )}
      {!screen && alert}
      {!board ? (
        busy && <p>Loading dashboard…</p>
      ) : (
        <>
          <h2 className="quick">Quick actions</h2>
          <div className="actions">
            {actions
              .filter((a) => a.allowed)
              .map((a) => (
                <button key={a.icon} disabled={busy} onClick={a.run}>
                  <span className={'tile ' + a.icon}>
                    <Icon name={a.icon} />
                  </span>
                  <span>
                    <b>{a.title}</b>
                    <small>{a.desc}</small>
                  </span>
                  <Icon name="arrow" />
                </button>
              ))}
          </div>
          <div className={'layout ' + (!writer ? 'grounds' : '')}>
            {writer && (
              <section className="panel posts">
                <div className="row">
                  <h2>{editor ? 'Website posts' : 'My submissions'}</h2>
                  <button
                    className="refresh"
                    aria-label="Refresh dashboard"
                    title="Refresh dashboard"
                    disabled={busy}
                    onClick={load}
                  >
                    <Icon name="refresh" />
                  </button>
                </div>
                <nav aria-label="Filter posts">
                  {[
                    'All',
                    'Review',
                    'Published',
                    'Returned',
                    'Archived',
                    ...(count('Expired') ? ['Expired'] : []),
                  ].map((key) => (
                    <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                      {key === 'All' ? 'All posts' : stages[key as keyof typeof stages]}
                      {key === 'Review' && <span>{count(key)}</span>}
                    </button>
                  ))}
                </nav>
                {!visible.length ? (
                  <div className="empty">
                    <span className="ball" aria-hidden="true">
                      ⚾
                    </span>
                    <h3>
                      {filter === 'All'
                        ? 'No posts yet'
                        : filter === 'Review'
                          ? 'All caught up'
                          : 'No posts in this view'}
                    </h3>
                    <p>
                      {filter === 'All'
                        ? 'Start with an announcement or a player spotlight.'
                        : 'Choose another tab to see more posts.'}
                    </p>
                    {filter === 'All' && (
                      <button className="link" onClick={() => write('Notice')}>
                        Write an announcement <Icon name="arrow" />
                      </button>
                    )}
                  </div>
                ) : (
                  visible.map((p) => (
                    <button className="post" key={p.id} disabled={busy} onClick={() => open('read', p)}>
                      <span>
                        <b>{p.title}</b>
                        <small>
                          {kinds[p.kind]} · {p.author}
                          {p.expires ? ' · Ends ' + p.expires : ''}
                        </small>
                      </span>
                      <span className={'badge ' + status(p, now)}>{stages[status(p, now)]}</span>
                      <Icon name="arrow" />
                    </button>
                  ))
                )}
              </section>
            )}
            <aside className="panel report">
              <div className="row">
                <h2>Diamond report</h2>
                <Icon name="field" />
              </div>
              <div className={'badge ' + code}>
                <i />
                {reports[code]}
              </div>
              <p>{current?.message ?? 'No current update for HMBA diamonds.'}</p>
              {current && <small>Updated {stamp(current.updatedAt)} · SK time</small>}
              {grounds && (
                <button className="outline" disabled={busy} onClick={() => open('report')}>
                  <Icon name="edit" />
                  Update report
                </button>
              )}
            </aside>
            <aside className="panel recent">
              <div className="row">
                <h2>Recent activity</h2>
                <Icon name="clock" />
              </div>
              {activity.length ? (
                activity.map((a, i) => (
                  <div className="event" key={i}>
                    <b>{a.title}</b>
                    <small>
                      {a.label} · {stamp(a.at)}
                    </small>
                  </div>
                ))
              ) : (
                <p>Post and diamond updates will appear here.</p>
              )}
            </aside>
          </div>
          <footer>
            {demo
              ? 'Offline demo · Resets on refresh'
              : local
                ? 'Local preview'
                : 'Development site'}{' '}
            · {board.year} season · Use sample data only
          </footer>
        </>
      )}
      {screen && (
        <Modal
          key={screen}
          close={close}
          busy={busy}
          title={
            {
              write: selected ? 'Edit post' : spotlight ? 'New player spotlight' : 'New announcement',
              preview: 'Preview post',
              report: 'Update diamond report',
              read: selected ? kinds[selected.kind] : 'Post',
              archive: 'Archive post?',
            }[screen]
          }
        >
          {screen === 'write' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                show('preview')
              }}
            >
              <p>
                {spotlight
                  ? 'Appears as a baseball card with the HMBA crest.'
                  : 'Appears on the homepage noticeboard.'}{' '}
                {!editor && 'An editor reviews your post first.'}
              </p>
              <label>
                Headline
                <input
                  required
                  maxLength={64}
                  pattern=".*\S.*"
                  placeholder={spotlight ? 'Player or team name' : 'e.g. Spring equipment pickup'}
                  value={draft.title ?? ''}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </label>
              <label>
                Message
                <textarea
                  rows={4}
                  required
                  maxLength={max}
                  placeholder="What should families know?"
                  value={draft.text ?? ''}
                  onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                />
              </label>
              <small>
                {draft.text?.length ?? 0} / {max} characters
              </small>
              <label>
                Last day to display (optional)
                <input
                  type="date"
                  min={new Date(now - 21600000).toISOString().slice(0, 10)}
                  value={draft.expires ?? ''}
                  onChange={(e) => setDraft({ ...draft, expires: e.target.value })}
                />
              </label>
              <small>Visible through midnight Saskatchewan time.</small>
              {spotlight && (
                <label className="consent">
                  <input
                    type="checkbox"
                    required
                    checked={!!draft.consent}
                    onChange={(e) => setDraft({ ...draft, consent: e.target.checked })}
                  />{' '}
                  I have permission to publish this spotlight.
                </label>
              )}
              <div className="buttons">
                <button type="button" onClick={close}>
                  Close
                </button>
                <button className="primary" disabled={!draft.text?.trim()}>
                  Preview post <Icon name="arrow" />
                </button>
              </div>
            </form>
          )}
          {screen === 'report' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                save({ action: 'field', state, message: state === 'UNPOSTED' ? 'Check with your coach before heading out.' : note })
              }}
            >
              <p>Applies to all HMBA diamonds. Families see this immediately for 24 hours.</p>
              <div className="choices">
                {Object.entries(reports).map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={state === key}
                    onClick={() => setState(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {state === 'UNPOSTED' ? <p>Clearing the report asks families to check with their coach.</p> : <>
              <label>
                Message to families
                <textarea
                  rows={3}
                  required
                  maxLength={150}
                  placeholder="e.g. Fields are wet. Check with your coach before leaving."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <small>{note.length} / 150 characters</small>
              </>}
              <div className="buttons">
                <button type="button" onClick={close}>
                  Cancel
                </button>
                <button className="primary" disabled={!state || (state !== 'UNPOSTED' && !note.trim())}>
                  {state === 'UNPOSTED' ? 'Clear report' : 'Update report'}
                </button>
              </div>
            </form>
          )}
          {screen === 'preview' && (
            <>
              <Preview post={draft} />
              <div className="buttons">
                <button onClick={() => show('write')}>Back to edit</button>
                <button className="primary" onClick={() => save(draft)}>
                  {draft.action === 'saveLive'
                    ? draft.id
                      ? 'Publish changes'
                      : 'Publish now'
                    : 'Submit for review'}
                </button>
              </div>
            </>
          )}
          {screen === 'read' && selected && (
            <>
              <Preview post={selected} />
              <p>
                {selected.author} · {stages[status(selected, now)]}
                {selected.consent ? ' · Permission confirmed' : ''}
              </p>
              {selected.stage === 'Review' && expired(selected, now) && (
                <p>This post has expired. Return it for a new date.</p>
              )}
              <div className="buttons">
                {editor && selected.stage !== 'Archived' && (
                  <button className="danger" onClick={() => show('archive')}>
                    Archive
                  </button>
                )}
                {editor && selected.stage === 'Review' && (
                  <>
                    <button onClick={() => save({ action: 'return', id: selected.id })}>
                      Return for edits
                    </button>
                    <button
                      className="primary"
                      disabled={expired(selected, now)}
                      onClick={() => save({ action: 'publish', id: selected.id })}
                    >
                      Publish now
                    </button>
                  </>
                )}
                {((selected.stage === 'Returned' && selected.mine) ||
                  (editor && selected.stage === 'Published')) && (
                  <button className="primary" onClick={() => write(selected.kind, selected)}>
                    Edit post
                  </button>
                )}
              </div>
            </>
          )}
          {screen === 'archive' && selected && (
            <>
              <p>
                “{selected.title}” will leave the website and move to Archived. You can still read it there.
              </p>
              <div className="buttons">
                <button onClick={() => show('read')}>Cancel</button>
                <button className="primary" onClick={() => save({ action: 'archive', id: selected.id })}>
                  Archive post
                </button>
              </div>
            </>
          )}
          {alert}
        </Modal>
      )}
    </main>
  )
}
function Preview({ post }: { post: Change | Post }) {
  return (
    <div className={'preview ' + post.kind}>
      {post.kind === 'Spotlight' && <img src="/assets/HMBA_Logo_white.png" alt="" width="74" />}
      <small>{post.kind === 'Spotlight' ? 'Player spotlight' : 'HMBA news'}</small>
      <h3>{post.title}</h3>
      <p>{post.text}</p>
      {post.expires && <small>Through {post.expires}</small>}
    </div>
  )
}
function App({ initial, local }: { initial: Role; local: boolean }) {
  const [role, setRole] = useState(initial)
  return (
    <>
      <header>
        <div>
          <img src="/assets/HMBA_Logo_white.png" alt="" width="54" />
          <div className="brand">
            Clubhouse<small>Humboldt Minor Baseball</small>
          </div>
          {!demo && (
            <a href="/" target="_blank" rel="noopener">
              View site <Icon name="out" />
            </a>
          )}
          <div className="account">
            <Icon name="user" />
            {local ? (
              <select
                aria-label="Preview role"
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                {['Editor', 'Coach', 'Grounds'].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            ) : (
              role
            )}
          </div>
        </div>
      </header>
      <Dashboard key={role} role={role} local={local} />
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
if (demo) root.render(<App initial="Editor" local={true} />)
else
  fetch('/api/me')
    .then(async (r) => {
      if (!r.ok) throw Error()
      const me = (await r.json()) as { role?: Role; local: boolean }
      root.render(<App initial={me.role ?? 'Editor'} local={me.local} />)
    })
    .catch(() => root.render(<main>Sign in with an approved HMBA account and reload.</main>))
