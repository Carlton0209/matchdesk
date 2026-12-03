import { useCallback, useMemo, useState } from 'react'
import { Avatar, FlexibleColumnLayout, ShellBar, ShellBarItem, Toast } from '@ui5/webcomponents-react'
import { type Extraction, toInvoice } from './api/extract'
import { InvoiceDetail, type ActivityEvent } from './components/InvoiceDetail'
import { ReadInvoiceDialog } from './components/ReadInvoiceDialog'
import { SettingsDialog } from './components/SettingsDialog'
import { type Filter, type Metrics, Worklist } from './components/Worklist'
import { documentText, invoices as seedInvoices } from './domain/data'
import { DEFAULT_SETTINGS, defaultContext, money, runAgent } from './domain/engine'
import type { AgentResult, Corrections, Invoice, Settings, UserAction } from './domain/types'
import type { Row } from './ui/status'

const AGENT_RUN_AT = 'Dec 2, 6:00 AM · overnight run'
const now = () => new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

function agentEvents(r: AgentResult, at: string): ActivityEvent[] {
  const lowest = Math.min(...[r.invoice.fields.total, r.invoice.fields.invoiceNumber, r.invoice.fields.remitToLast4].map(f => f.confidence))
  const events: ActivityEvent[] = [
    { at: r.invoice.receivedOn, title: `Received via ${r.invoice.channel}`, icon: 'inbox' },
    { at, title: 'Agent read the document', text: `Lowest field confidence ${Math.round(lowest * 100)}%.`, icon: 'ai', state: lowest < 0.85 ? 'Critical' : 'None' },
  ]
  const decision: Record<AgentResult['decision'], ActivityEvent> = {
    posted: { at, title: 'Agent posted it', text: r.headline, icon: 'accept', state: 'Positive' },
    ready: { at, title: 'Agent left it for your approval', text: r.headline, icon: 'person-placeholder', state: 'Information' },
    review: { at, title: 'Agent flagged it for review', text: r.headline, icon: 'alert', state: 'Critical' },
    blocked: { at, title: 'Agent blocked it', text: r.headline, icon: 'locked', state: 'Negative' },
  }
  events.push(decision[r.decision])
  return events
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [added, setAdded] = useState<{ invoice: Invoice; text: string; at: string }[]>([])
  const [corrections, setCorrections] = useState<Record<string, Corrections>>({})
  const [manual, setManual] = useState<Set<string>>(new Set())
  const [userActions, setUserActions] = useState<Record<string, UserAction>>({})
  const [log, setLog] = useState<Record<string, ActivityEvent[]>>({})
  const [undos, setUndos] = useState(0)
  // ?invoice=D-1024 opens that invoice directly, so a link can point a reviewer at one case.
  const [selectedId, setSelectedId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('invoice'))
  const [filter, setFilter] = useState<Filter>('needs')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsKey, setSettingsKey] = useState(0)
  const openSettings = () => { setSettingsKey(k => k + 1); setSettingsOpen(true) }
  const [readerOpen, setReaderOpen] = useState(false)
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null)

  const invoices = useMemo(() => [...seedInvoices, ...added.map(a => a.invoice)], [added])
  const ctx = useMemo(() => ({ ...defaultContext, invoices }), [invoices])

  const evaluate = useCallback(
    (s: Settings) => invoices.map(i => runAgent(i, s, corrections[i.id], { forceManual: manual.has(i.id), ctx })),
    [invoices, corrections, manual, ctx],
  )
  const results = useMemo(() => evaluate(settings), [evaluate, settings])
  const rows: Row[] = useMemo(() => results.map(result => ({ result, user: userActions[result.invoice.id] })), [results, userActions])

  const metrics: Metrics = useMemo(() => {
    const open = rows.filter(r => !r.user)
    const posted = open.filter(r => r.result.decision === 'posted')
    const done = rows.filter(r => r.user)
    return {
      total: rows.length,
      agentPosted: posted.length,
      agentPostedValue: posted.reduce((s, r) => s + r.result.total, 0),
      needs: open.length - posted.length,
      blocked: open.filter(r => r.result.decision === 'blocked').length,
      done: done.length + undos,
      overrides: done.filter(r => r.user!.override).length + undos,
    }
  }, [rows, undos])

  const notify = (text: string) => setToast(t => ({ text, n: (t?.n ?? 0) + 1 }))
  const addEvent = (id: string, e: Omit<ActivityEvent, 'at'>) =>
    setLog(l => ({ ...l, [id]: [...(l[id] ?? []), { ...e, at: now() }] }))

  const act = (id: string, a: Omit<UserAction, 'at'>) => {
    setUserActions(u => ({ ...u, [id]: { ...a, at: now() } }))
    addEvent(id, { title: a.label, text: a.override ? 'Different from the agent’s proposal' : 'Accepted the agent’s proposal', icon: 'employee', state: a.override ? 'Critical' : 'Positive' })
    notify(`${a.label}.`)
  }
  const undo = (id: string) => {
    setManual(m => new Set(m).add(id))
    setUndos(n => n + 1)
    addEvent(id, { title: 'You reversed the agent’s posting', text: 'It now waits for your decision.', icon: 'undo', state: 'Critical' })
    notify('Posting reversed. The invoice is back in your queue.')
  }
  const reopen = (id: string) => {
    setUserActions(u => {
      const next = { ...u }
      delete next[id]
      return next
    })
    addEvent(id, { title: 'You reopened it', icon: 'refresh' })
  }
  const correct = (id: string, patch: Corrections) => {
    const merged = { ...corrections[id], ...patch }
    setCorrections(c => ({ ...c, [id]: merged }))
    const inv = invoices.find(i => i.id === id)!
    const next = runAgent(inv, settings, merged, { forceManual: manual.has(id), ctx })
    const what = patch.total != null ? `total ${money(patch.total)}` : `PO ${patch.poNumber}`
    addEvent(id, { title: `You confirmed the ${what}`, text: `Agent re-ran the match: ${next.headline}.`, icon: 'edit', state: 'Information' })
    notify(next.decision === 'posted' ? `Confirmed. Every check now passes, so the agent posted it.` : `Confirmed. ${next.headline}.`)
  }
  const applySettings = (s: Settings) => {
    const before = results.filter(r => r.decision === 'posted' && !userActions[r.invoice.id]).length
    const after = evaluate(s).filter(r => r.decision === 'posted' && !userActions[r.invoice.id]).length
    setSettings(s)
    setSettingsOpen(false)
    notify(`Settings applied. The agent re-ran on the open queue: ${after} posted (was ${before}).`)
  }
  const readNew = (fields: Extraction, text: string, model: string): string | null => {
    const id = `D-${2001 + added.length}`
    const out = toInvoice(fields, id, new Date().toISOString().slice(0, 10))
    if ('error' in out) return out.error
    setAdded(a => [...a, { invoice: out.invoice, text, at: now() }])
    addEvent(id, { title: `Read by ${model}`, text: fields.reader_notes || 'No reader notes.', icon: 'ai' })
    setReaderOpen(false)
    setSelectedId(id)
    setFilter('all')
    notify('Invoice read and matched. Review what the agent found.')
    return null
  }

  const selected = rows.find(r => r.result.invoice.id === selectedId) ?? null
  const selectedAdded = added.find(a => a.invoice.id === selectedId)
  const events = selected
    ? [...agentEvents(selected.result, selectedAdded?.at ?? AGENT_RUN_AT), ...(log[selected.result.invoice.id] ?? [])]
    : []
  const pendingCount = rows.filter(r => !r.user).length
  const previewPosted = (s: Settings) => evaluate(s).filter(r => r.decision === 'posted' && !userActions[r.invoice.id]).length

  return (
    <div className="app">
      <ShellBar
        primaryTitle="MatchDesk"
        secondaryTitle="Supplier invoice exceptions"
        profile={<Avatar initials="JR" accessibleName="Jordan Reyes, AP specialist" />}
        notificationsCount={metrics.blocked ? String(metrics.blocked) : undefined}
        showNotifications={metrics.blocked > 0}
        onNotificationsClick={() => { setFilter('needs'); setSelectedId(null) }}
      >
        <ShellBarItem icon="action-settings" text="Agent settings" onClick={openSettings} />
      </ShellBar>

      <FlexibleColumnLayout
        className="fcl"
        layout={selected ? 'TwoColumnsMidExpanded' : 'OneColumn'}
        // Plain divs take the slot attribute; function components would swallow it.
        startColumn={
          <div className="column">
            <Worklist rows={rows} filter={filter} onFilter={setFilter} selectedId={selectedId} onSelect={setSelectedId}
              metrics={metrics} onOpenSettings={openSettings} onRead={() => setReaderOpen(true)} autonomy={settings.autonomy} />
          </div>
        }
        midColumn={
          selected && (
            <div className="column">
            <InvoiceDetail
              key={`${selected.result.invoice.id}:${selected.result.action.kind}:${selected.user?.kind ?? ''}`}
              row={selected}
              events={events}
              documentText={selectedAdded?.text ?? documentText(selected.result.invoice)}
              onClose={() => setSelectedId(null)}
              onAct={act}
              onUndo={undo}
              onReopen={reopen}
              onCorrect={correct}
            />
            </div>
          )
        }
      />

      <SettingsDialog key={settingsKey} open={settingsOpen} settings={settings} preview={previewPosted} pending={pendingCount}
        onClose={() => setSettingsOpen(false)} onApply={applySettings} />
      <ReadInvoiceDialog open={readerOpen} onClose={() => setReaderOpen(false)} onRead={readNew} />
      <Toast key={toast?.n} open={!!toast} duration={4000} onClose={() => setToast(null)}>{toast?.text}</Toast>
    </div>
  )
}
