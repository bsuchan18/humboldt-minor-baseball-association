import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { apply, empty, expired, postStage as status, scheduleTime, skMinute, viewBoard, type Board, type Change, type Post, type Role } from '../src/publishing'
import { Icon, Park } from './Art'
import { WebsiteAdmin, MediaAdmin } from './WebsiteAdmin'
import { MessagesAdmin, newMessages, requestMessages } from './MessagesAdmin'
import { VolunteerAdmin } from './VolunteerAdmin'
import { DiamondEditor, DiamondStatusList } from './DiamondReport'
import { defaultDiamonds, diamondRows, summarizeDiamonds, type DiamondLocation } from '../src/diamonds'
import { contentRole, isVolunteerRole, volunteerRoles, type VolunteerProfile, type VolunteerRole } from '../src/volunteerRoles'
import { VolunteerAccountMenu } from './VolunteerExperience'
import './style.css'

const demo = import.meta.env.MODE === 'demo'
let memory = empty()
type Item = Post & { mine?: boolean }
type View = Omit<Board, 'posts'> & { posts: Item[]; year: number; guideYear?: number; diamondRoster: DiamondLocation[] }
type Screen = 'write' | 'preview' | 'report' | 'read' | 'archive' | 'feedback' | 'discard'
const kinds = { Notice: 'Announcement', Spotlight: 'Player spotlight' }
const stages = {
  Draft: 'Draft',
  Review: 'In review',
  Scheduled: 'Scheduled',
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
const scheduleLabel = (date: string) => {
  const time = scheduleTime(date)
  return Number.isFinite(time) ? new Date(time).toLocaleString('en-CA', {
    timeZone: zone, year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }) + ' SK time' : 'Invalid publication time'
}
const shownTitle = (p: Change | Post) => p.title?.trim() || (p.kind === 'Spotlight' ? 'Untitled player spotlight' : 'Untitled announcement')
const scheduleProblem = (date: string | undefined, expires: string | undefined, now: number) =>
  !date ? '' : !Number.isFinite(scheduleTime(date)) || scheduleTime(date) <= now
    ? 'Choose a future Saskatchewan publication time.'
    : expires && date.slice(0, 10) > expires ? 'Publication must be on or before the last day to display.' : ''
async function request(role: Role, board?: View, change?: Change): Promise<View> {
  if (demo) {
    if (change) memory = apply(memory, role, change, Date.now(), undefined, defaultDiamonds)
    return { ...viewBoard(memory, role), year: 2026, diamondRoster: [...defaultDiamonds] }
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
  const [dirty, setDirty] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [reviewSchedule, setReviewSchedule] = useState('')
  const [now, tick] = useState(Date.now)
  const editor = role === 'Editor',
    writer = role !== 'Grounds',
    grounds = role !== 'Coach'
  const posts = board?.posts ?? []
  const field = board?.field
  const diamonds = diamondRows(board??empty(), board?.diamondRoster??[], now)
  const diamondSummary = summarizeDiamonds(diamonds)
  const spotlight = draft.kind === 'Spotlight'
  const max = spotlight ? 180 : 300
  const canSaveDraft = !selected || selected.stage === 'Draft' || selected.stage === 'Returned'
  const canScheduleDraft = draft.action === 'saveLive' && (!selected || !['Published','Scheduled'].includes(selected.stage) || status(selected, now) === 'Scheduled')
  const draftScheduleError = canScheduleDraft ? scheduleProblem(draft.publishAt, draft.expires, now) : ''
  const reviewScheduleError = scheduleProblem(reviewSchedule, selected?.expires, now)
  const sorted = [...posts].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
  const visible = sorted.filter((p) =>
    filter === 'All' ? p.stage !== 'Archived' : status(p, now) === filter,
  )
  const count = (stage: string) => posts.filter((p) => status(p, now) === stage).length
  const ownReturned = posts.filter(p => p.stage === 'Returned' && p.mine).length
  const changes = sorted.flatMap(p => p.history?.length
    ? p.history.map(event => ({ at: event.at, title: shownTitle(p), label: event.label }))
    : p.updatedAt ? [{ at: p.updatedAt, title: shownTitle(p), label: stages[status(p, now)] }] : [])
  const latestDiamondUpdate = board?.diamondReports ? Object.values(board.diamondReports).map(row=>row.updatedAt).filter(Boolean).sort().at(-1) : field?.updatedAt
  if (latestDiamondUpdate) changes.push({ at: latestDiamondUpdate, title: 'Diamond report', label: diamondSummary.state==='MIXED'?'Individual statuses':reports[diamondSummary.state] })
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
  // Keep review and returned-post counts current without interrupting an open
  // editor or replacing an in-flight save. No email service or paid cron.
  useEffect(() => {
    if (demo || !board || screen || busy) return
    let active = true
    let pending = false
    const poll = async () => {
      if (pending || document.visibilityState !== 'visible') return
      pending = true
      try {
        const latest = await request(role)
        if (active) {
          setBoard(current => !current || latest.revision >= current.revision ? latest : current)
          tick(Date.now())
        }
      } catch { /* explicit refresh handles errors and sign-in prompts */ }
      finally { pending = false }
    }
    const timer = setInterval(poll, 60000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [role, !!board, screen, busy, writer])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  function close() {
    if (dirty && (screen === 'write' || screen === 'preview') && !confirm('Discard unsaved changes? Any previously saved draft will remain.')) return false
    show(undefined)
    setError('')
    setDirty(false)
    setDraft({ action: 'submit' })
    return true
  }
  function open(next: Screen, p?: Item) {
    select(p)
    setMsg('')
    setError('')
    setFeedback('')
    setReviewSchedule(p && status(p, now) === 'Scheduled' ? p.publishAt ?? '' : '')
    show(next)
  }
  function write(kind: Post['kind'], p?: Item) {
    setDraft({
      kind,
      id: p?.id,
      title: p?.title,
      text: p?.text,
      expires: p?.expires,
      publishAt: editor && p && (p.stage === 'Draft' || status(p, now) === 'Scheduled') ? p.publishAt : undefined,
      consent: p?.stage === 'Draft' ? !!p.consent : false,
      action: editor && p?.stage !== 'Returned' ? 'saveLive' : 'submit',
    })
    setDirty(false)
    open('write', p)
  }
  function editDraft(change: Partial<Change>) {
    setDraft(current => ({ ...current, ...change }))
    setDirty(true)
  }
  async function save(change: Change) {
    setBusy(true)
    setError('')
    try {
      const result = await request(role, board, change)
      setBoard(result)
      tick(Date.now())
      show(undefined)
      setError('')
      setDirty(false)
      setDraft({ action: 'submit' })
      const scheduled = (change.action === 'publish' || change.action === 'saveLive') && change.publishAt && scheduleTime(change.publishAt) > Date.now()
      setMsg(
        {
          field: 'Diamond report updated.',
          diamonds: 'Diamond report published.',
          saveDraft: 'Draft saved. You can continue editing it later.',
          discardDraft: 'Private draft discarded.',
          submit: 'Sent for editor review.',
          saveLive: scheduled ? 'Publication scheduled.' : 'Published on the website.',
          publish: scheduled ? 'Publication scheduled.' : 'Published on the website.',
          return: 'Returned to the author for edits.',
          archive: 'Post archived and removed from the site.',
        }[change.action],
      )
      if (change.action === 'field' || change.action === 'diamonds') { /* retain the current post filter */ }
      else if (change.action === 'saveDraft') setFilter(selected?.stage === 'Returned' ? 'Returned' : 'Draft')
      else if (change.action === 'discardDraft') setFilter('Draft')
      else if (change.action === 'submit') setFilter('Review')
      else if (change.action === 'return') setFilter('Returned')
      else if (change.action === 'archive') setFilter('Archived')
      else setFilter(scheduled ? 'Scheduled' : 'Published')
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
          if (close()) void load()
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
          <p>
              {editor
                ? 'Manage posts and diamond conditions for the Dodgers.'
                : writer
                  ? 'Share team news and player highlights with families.'
                  : 'Keep families informed about field conditions.'}
          </p>
        </div>
      </section>
      {writer && board && (editor && count('Review') > 0 || ownReturned > 0) && (
        <section className="attention" aria-label="Publishing notifications" aria-live="polite">
          {editor && count('Review') > 0 && (
            <button onClick={() => setFilter('Review')}>
              <Icon name="notice" />
              <span><b>{count('Review')} {count('Review') === 1 ? 'post needs' : 'posts need'} approval</b><small>Open the review queue</small></span>
              <Icon name="arrow" />
            </button>
          )}
          {ownReturned > 0 && (
            <button onClick={() => setFilter('Returned')}>
              <Icon name="edit" />
              <span><b>{ownReturned} {ownReturned === 1 ? 'post needs' : 'posts need'} edits</b><small>Read reviewer feedback</small></span>
              <Icon name="arrow" />
            </button>
          )}
        </section>
      )}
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
                    'Draft',
                    'Review',
                    'Scheduled',
                    'Published',
                    'Returned',
                    'Archived',
                    ...(count('Expired') ? ['Expired'] : []),
                  ].map((key) => (
                    <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                      {key === 'All' ? 'All posts' : stages[key as keyof typeof stages]}
                      {(['Draft', 'Review', 'Scheduled', 'Returned'].includes(key)) && count(key) > 0 && <span>{count(key)}</span>}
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
                          : filter === 'Draft' ? 'No saved drafts' : 'No posts in this view'}
                    </h3>
                    <p>
                      {filter === 'All'
                        ? 'Start with an announcement or a player spotlight.'
                        : filter === 'Draft' ? 'Write an announcement or spotlight and save it for later.' : 'Choose another tab to see more posts.'}
                    </p>
                    {(filter === 'All' || filter === 'Draft') && (
                      <button className="link" onClick={() => write('Notice')}>
                        Write an announcement <Icon name="arrow" />
                      </button>
                    )}
                  </div>
                ) : (
                  visible.map((p) => (
                    <button className="post" key={p.id} disabled={busy} onClick={() => open('read', p)}>
                      <span>
                        <b>{shownTitle(p)}</b>
                        <small>
                          {kinds[p.kind]} · {p.author}
                          {p.expires ? ' · Ends ' + p.expires : ''}
                        </small>
                        {status(p, now) === 'Scheduled' && p.publishAt && <small>Publishes {scheduleLabel(p.publishAt)}</small>}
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
              <div className={'badge ' + diamondSummary.state}>
                <i />
                {diamondSummary.state==='MIXED'?'Mixed conditions':reports[diamondSummary.state]}
              </div>
              <DiamondStatusList rows={diamonds}/>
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
            · {board.guideYear ?? board.year} season · Use sample data only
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
              feedback: 'Return for edits',
              discard: 'Discard private draft?',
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
              {selected?.reviewNote && <ReviewFeedback note={selected.reviewNote} />}
              <label>
                Headline
                <input
                  required
                  maxLength={64}
                  pattern=".*\S.*"
                  placeholder={spotlight ? 'Player or team name' : 'e.g. Spring equipment pickup'}
                  value={draft.title ?? ''}
                  onChange={(e) => editDraft({ title: e.target.value })}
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
                  onChange={(e) => editDraft({ text: e.target.value })}
                />
              </label>
              <small>
                {draft.text?.length ?? 0} / {max} characters
              </small>
              <label>
                Last day to display (optional)
                <input
                  type="date"
                  min={skMinute(now).slice(0, 10)}
                  value={draft.expires ?? ''}
                  onChange={(e) => editDraft({ expires: e.target.value })}
                />
              </label>
              <small>Visible through midnight Saskatchewan time.</small>
              {canScheduleDraft && <ScheduleInput value={draft.publishAt ?? ''} expires={draft.expires} now={now} change={publishAt => editDraft({publishAt})} />}
              {spotlight && (
                <label className="consent">
                  <input
                    type="checkbox"
                    required
                    checked={!!draft.consent}
                    onChange={(e) => editDraft({ consent: e.target.checked })}
                  />{' '}
                  I have permission to publish this spotlight.
                </label>
              )}
              <div className="buttons">
                <button type="button" onClick={close}>
                  Close
                </button>
                {canSaveDraft && <button type="button" className="secondary" disabled={!draft.title?.trim() && !draft.text?.trim()} onClick={() => save({ ...draft, action:'saveDraft' })}>Save draft</button>}
                <button className="primary" disabled={!draft.title?.trim() || !draft.text?.trim() || !!draftScheduleError}>
                  Preview post <Icon name="arrow" />
                </button>
              </div>
            </form>
          )}
          {screen === 'report' && <DiamondEditor rows={diamonds} save={(diamondUpdates,message)=>void save({action:'diamonds',diamondUpdates,message})} close={()=>void close()}/>}
          {screen === 'preview' && (
            <>
              <Preview post={draft} />
              <p className="meta">{draft.publishAt ? `Scheduled for ${scheduleLabel(draft.publishAt)}` : draft.action === 'saveLive' ? 'Publishes immediately' : 'Not visible to families until approved'}{draft.expires ? ` · Ends ${draft.expires}` : ''}</p>
              {draftScheduleError && <p className="form-error" role="alert">{draftScheduleError}</p>}
              <div className="buttons">
                <button onClick={() => show('write')}>Back to edit</button>
                {canSaveDraft && <button className="secondary" onClick={() => save({...draft, action:'saveDraft'})}>Save draft</button>}
                <button className="primary" disabled={!!draftScheduleError} onClick={() => save(draft)}>
                  {draft.action === 'saveLive'
                    ? draft.publishAt ? 'Schedule publication' : selected && ['Published','Scheduled'].includes(selected.stage) && status(selected, now) !== 'Scheduled'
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
              {selected.stage === 'Draft' && <p className="meta">Only you can see this draft.</p>}
              {selected.publishAt && ['Published','Scheduled'].includes(selected.stage) && (
                <p className="meta">{status(selected, now) === 'Scheduled' ? 'Publishes' : 'Publication scheduled for'} {scheduleLabel(selected.publishAt)}</p>
              )}
              {selected.expires && <p className="meta">Last day to display: {selected.expires} (SK time)</p>}
              {selected.reviewNote && <ReviewFeedback note={selected.reviewNote} />}
              {selected.stage === 'Review' && expired(selected, now) && (
                <p>This post has expired. Return it for a new date.</p>
              )}
              {editor && (selected.stage === 'Review' || status(selected, now) === 'Scheduled') && (
                <ScheduleInput value={reviewSchedule} expires={selected.expires} now={now} change={setReviewSchedule} />
              )}
              <History post={selected} />
              <div className="buttons">
                {selected.stage === 'Draft' && selected.mine && <button className="danger" onClick={() => show('discard')}>Discard draft</button>}
                {editor && selected.stage !== 'Archived' && selected.stage !== 'Draft' && (
                  <button className="danger" onClick={() => show('archive')}>
                    Archive
                  </button>
                )}
                {editor && (selected.stage === 'Review' || status(selected, now) === 'Scheduled') && (
                  <>
                    {selected.stage === 'Review' && <button onClick={() => show('feedback')}>
                      Return for edits
                    </button>}
                    <button
                      className="primary"
                      disabled={expired(selected, now) || !!reviewScheduleError}
                      onClick={() => save({ action: 'publish', id: selected.id, publishAt: reviewSchedule })}
                    >
                      {reviewSchedule ? 'Schedule publication' : 'Publish now'}
                    </button>
                  </>
                )}
                {((['Returned','Draft'].includes(selected.stage) && selected.mine) ||
                  (editor && ['Published','Scheduled'].includes(selected.stage))) && (
                  <button className="primary" onClick={() => write(selected.kind, selected)}>
                    {selected.stage === 'Draft' ? 'Continue editing' : 'Edit post'}
                  </button>
                )}
              </div>
            </>
          )}
          {screen === 'feedback' && selected && (
            <form onSubmit={e => { e.preventDefault(); void save({action:'return',id:selected.id,feedback}) }}>
              <p>Tell the author what to change before sending "{shownTitle(selected)}" back.</p>
              <label>Reviewer feedback
                <textarea required rows={4} maxLength={300} placeholder="e.g. Please confirm the pickup date and add the diamond number." value={feedback} onChange={e => setFeedback(e.target.value)} />
              </label>
              <small>{feedback.length} / 300 characters · Visible only in the dashboard</small>
              <div className="buttons"><button type="button" onClick={() => show('read')}>Back</button><button className="primary" disabled={!feedback.trim()}>Return for edits</button></div>
            </form>
          )}
          {screen === 'discard' && selected && (
            <>
              <p>"{shownTitle(selected)}" is a private draft. Discarding it permanently removes the draft.</p>
              <div className="buttons"><button onClick={() => show('read')}>Cancel</button><button className="danger" onClick={() => save({action:'discardDraft',id:selected.id})}>Discard draft</button></div>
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
function ReviewFeedback({ note }: { note: string }) {
  return <section className="review-feedback"><b>Latest reviewer feedback</b><p>{note}</p></section>
}
function ScheduleInput({ value, expires, now, change }: { value: string; expires?: string; now: number; change: (value: string) => void }) {
  const problem = scheduleProblem(value, expires, now)
  return <div className="schedule-input">
    <label>Publish at (optional)
      <input type="datetime-local" value={value} min={skMinute(now + 60000)} max={expires ? expires + 'T23:59' : undefined} aria-invalid={!!problem} onChange={e => change(e.target.value)} />
    </label>
    <div className="row"><small>All times are Saskatchewan time. Leave blank to publish immediately.</small>{value && <button type="button" className="link" onClick={() => change('')}>Clear</button>}</div>
    {problem && <p className="form-error" role="alert">{problem}</p>}
  </div>
}
function History({ post }: { post: Post }) {
  return <details className="history">
    <summary>Publishing history{post.history?.length ? ` (${post.history.length})` : ''}</summary>
    {post.history?.length ? <ol>
      {[...post.history].reverse().map((event, i) => <li key={`${event.at}-${i}`}>
        <b>{event.label}</b><small>{event.role} · {stamp(event.at)} SK time</small>
        {event.publishAt && <small>Scheduled for {scheduleLabel(event.publishAt)}</small>}
        {event.note && <p>{event.note}</p>}
      </li>)}
    </ol> : <p>History begins with the next change to this existing post.</p>}
  </details>
}
function Preview({ post }: { post: Change | Post }) {
  const [back, setBack] = useState(true)
  const title = shownTitle(post)
  const message = post.text?.trim() || 'No message yet.'
  return <section className="website-preview" aria-label="Website preview">
    <small className="preview-label">{post.kind === 'Spotlight' ? 'Baseball card preview' : 'Noticeboard preview'}</small>
    {post.kind === 'Spotlight' ? <>
      <div className="preview-switch" role="group" aria-label="Preview card side">
        <button type="button" aria-pressed={!back} onClick={() => setBack(false)}>Card front</button>
        <button type="button" aria-pressed={back} onClick={() => setBack(true)}>Card back</button>
      </div>
      <button type="button" className={'card-preview ' + (back ? 'card-back' : 'card-front')} aria-label={back ? 'Show card front' : 'Show card back'} onClick={() => setBack(!back)}>
        <span className="card-series">{back ? 'HUMBOLDT · SK' : 'HUMBOLDT DODGERS'} <span>★</span></span>
        {back ? <><strong>{title}</strong><span className="card-bio">{message}</span></> : <>
          <span className="card-portrait"><img src="/assets/HMBA_Logo_white.png" alt="HMBA crest" width="120" /></span>
          <span className="card-name"><small>PLAYER SPOTLIGHT</small><strong>{title}</strong></span>
        </>}
        <span className="preview-flip">↻ {back ? 'SHOW FRONT' : 'FLIP CARD'}</span>
      </button>
    </> : <article className="notice-preview"><small>HMBA NEWS</small><h3>{title}</h3><p>{message}</p></article>}
  </section>
}
type Workspace='posts'|'website'|'media'|'messages'|'volunteers'
const previewProfile=(role:VolunteerRole):VolunteerProfile=>({name:'Preview volunteer',email:'preview@example.invalid',role,revision:0})
function App({ initial, local, identity }: { initial: VolunteerRole; local: boolean; identity?:VolunteerProfile }) {
  const [role, setRole] = useState(initial)
  const [profile,setProfile]=useState(identity??previewProfile(initial))
  const [workspace, setWorkspace] = useState<Workspace>('posts')
  const [workspaceDirty, setWorkspaceDirty] = useState(false)
  const [messageCount,setMessageCount]=useState(0)
  const editor=contentRole(role)==='Editor'
  useEffect(()=>{
    // The count is a hint; the Messages screen reports loading problems.
    if(role==='Administrator'&&!demo)requestMessages(local).then(inbox=>setMessageCount(newMessages(inbox))).catch(()=>{})
  },[role,local])
  const navigate = (value: Workspace) => {
    if (value === workspace) return
    if (workspaceDirty && !confirm('Leave this workspace and discard unsaved changes?')) return
    setWorkspaceDirty(false)
    setWorkspace(value)
  }
  return (
    <>
      <header className={'clubhouse-header'+(local?' local-header':'')}>
        <div>
          <img src="/assets/HMBA_Logo_white.png" alt="" width="54" />
          <div className="brand">
            Clubhouse<small>Humboldt Minor Baseball</small>
          </div>
          {!demo && (
            <a className="header-view-site" href="/" target="_blank" rel="noopener">
              View site <Icon name="out" />
            </a>
          )}
          {local && (
            <div className="preview-role">
              <select
                aria-label="Preview role"
                value={role}
                onChange={(e) => {
                  if(workspaceDirty&&!confirm('Switch roles and discard unsaved changes?'))return
                  const next=e.target.value as VolunteerRole
                  setWorkspace('posts');setWorkspaceDirty(false);setRole(next);setProfile(previewProfile(next))
                }}
              >
                {(demo?['Editor','Coach','Grounds']:volunteerRoles).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
          )}
          <VolunteerAccountMenu key={role} profile={profile} local={local} demo={demo} onSave={setProfile}/>
        </div>
      </header>
      {editor&&!demo&&<nav className={'workspace-nav'+(role==='Administrator'?' workspace-nav-admin':'')} aria-label="Volunteer workspaces">
        <button aria-current={workspace==='posts'?'page':undefined} onClick={()=>navigate('posts')}>Publishing desk</button>
        <button aria-current={workspace==='website'?'page':undefined} onClick={()=>navigate('website')}>Website content</button>
        <button aria-current={workspace==='media'?'page':undefined} onClick={()=>navigate('media')}>Photo library</button>
        {role==='Administrator'&&<button aria-current={workspace==='messages'?'page':undefined} onClick={()=>navigate('messages')}>Messages{messageCount>0&&<span className="nav-count">{messageCount}<span className="diamond-sr-only"> to answer</span></span>}</button>}
        {role==='Administrator'&&<button aria-current={workspace==='volunteers'?'page':undefined} onClick={()=>navigate('volunteers')}>Volunteers</button>}
      </nav>}
      {role==='Administrator'&&workspace==='messages'&&!demo?<MessagesAdmin local={local} onCount={setMessageCount}/>:role==='Administrator'&&workspace==='volunteers'&&!demo?<VolunteerAdmin key={profile.revision} local={local} onDirty={setWorkspaceDirty}/>:editor&&workspace==='website'&&!demo?<WebsiteAdmin onDirty={setWorkspaceDirty}/>:editor&&workspace==='media'&&!demo?<MediaAdmin onDirty={setWorkspaceDirty}/>:<Dashboard key={role} role={contentRole(role)} local={local} />}
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
if (demo) root.render(<App initial="Editor" local={true} />)
else
  fetch('/api/me')
    .then(async (r) => {
      if (!r.ok) throw Error()
      const me = (await r.json()) as VolunteerProfile & { local:boolean }
      if(me.local===true)root.render(<App initial="Editor" local={true}/>)
      else if(isVolunteerRole(me.role)&&typeof me.email==='string'&&typeof me.name==='string'&&Number.isSafeInteger(me.revision))root.render(<App initial={me.role} local={false} identity={me}/>)
      else throw Error()
    })
    .catch(() => root.render(<main className="clubhouse-signin"><img src="/assets/HMBA_Logo_white.png" width="90" alt="HMBA crest"/><h1>Welcome to the Clubhouse</h1><p>Sign in with your approved Humboldt Minor Baseball volunteer email.</p><a className="primary" href="/cdn-cgi/access/logout">Sign in again</a><p>Having trouble? Contact an HMBA administrator to confirm your volunteer access.</p></main>))
