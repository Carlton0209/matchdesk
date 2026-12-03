import { useState } from 'react'
import {
  Button, DynamicPage, DynamicPageHeader, DynamicPageTitle, Icon, Input, Label, MessageStrip, ObjectStatus, Panel,
  ProgressIndicator, Table, TableCell, TableHeaderCell, TableHeaderRow, TableRow, Tag, Text, TextArea, Timeline,
  TimelineItem, Title,
} from '@ui5/webcomponents-react'
import { PAYMENT_RUN } from '../domain/data'
import { FIELD_CONFIDENCE_FLOOR, money } from '../domain/engine'
import type { Corrections, UserAction } from '../domain/types'
import { type Row, checkIcon, confidenceState, statusOf } from '../ui/status'

export type ActivityEvent = { at: string; title: string; text?: string; icon: string; state?: 'None' | 'Positive' | 'Critical' | 'Negative' | 'Information' }

type Props = {
  row: Row
  events: ActivityEvent[]
  documentText: string
  onClose: () => void
  onAct: (id: string, action: Omit<UserAction, 'at'>) => void
  onUndo: (id: string) => void
  onReopen: (id: string) => void
  onCorrect: (id: string, patch: Corrections) => void
}

const pct = (n: number) => `${Math.round(n * 100)}%`

export function InvoiceDetail({ row, events, documentText, onClose, onAct, onUndo, onReopen, onCorrect }: Props) {
  const r = row.result
  const inv = r.invoice
  const id = inv.id
  const status = statusOf(row)
  const [draft, setDraft] = useState(r.action.draft?.body ?? '')
  const [value, setValue] = useState(r.action.suggestion ?? '')

  return (
    <DynamicPage
      className="detail"
      titleArea={
        <DynamicPageTitle
          heading={<Title level="H3">{r.vendor.name}</Title>}
          snappedHeading={<Title level="H5">{r.vendor.name} · {money(r.total)}</Title>}
          subheading={<Text>Invoice {inv.fields.invoiceNumber.value} · {money(r.total)} · {inv.channel}</Text>}
          navigationBar={<Button design="Transparent" icon="decline" tooltip="Close" accessibleName="Close invoice" onClick={onClose} />}
        />
      }
      headerArea={
        <DynamicPageHeader>
          <div className="attrs">
            <div><Label>Status</Label><Tag design={status.design}>{status.text}</Tag></div>
            <div>
              <Label>Reading confidence</Label>
              <ObjectStatus state={confidenceState(r.confidence)} large>{r.confidence}%</ObjectStatus>
              <span className="muted small">{r.confidenceNote}</span>
            </div>
            <div>
              <Label>Purchase order</Label>
              <Text>{r.po ? `${r.po.number}${r.poInferred ? ' (found by agent)' : ''}` : 'None found'}</Text>
            </div>
            <div><Label>Buyer · requester</Label><Text>{r.po ? `${r.po.buyer} · ${r.po.requester}` : '—'}</Text></div>
            <div><Label>Received</Label><Text>{inv.receivedOn}</Text></div>
          </div>
        </DynamicPageHeader>
      }
    >
      <section className="block proposal" aria-labelledby={`p-${id}`}>
        <Title level="H5" id={`p-${id}`}>{row.user ? 'Your decision' : r.decision === 'posted' ? 'What the agent did' : 'What the agent proposes'}</Title>
        <Proposal row={row} draft={draft} setDraft={setDraft} value={value} setValue={setValue}
          onAct={onAct} onUndo={onUndo} onReopen={onReopen} onCorrect={onCorrect} />
      </section>

      <section className="block" aria-labelledby={`c-${id}`}>
        <Title level="H5" id={`c-${id}`}>Why</Title>
        <ul className="checks">
          {r.checks.map(c => {
            const ic = checkIcon[c.status]
            return (
              <li key={c.id} className={`check check-${c.status}`}>
                <Icon name={ic.icon} className={`state-${ic.state}`} accessibleName={ic.label} showTooltip />
                <div>
                  <span className="strong">{c.label}</span>
                  <span className="muted"> · {ic.label}</span>
                  <p>{c.detail}</p>
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="block" aria-labelledby={`m-${id}`}>
        <Title level="H5" id={`m-${id}`}>Three-way match</Title>
        <Table
          accessibleName="Line-by-line match"
          overflowMode="Popin"
          headerRow={
            <TableHeaderRow>
              <TableHeaderCell minWidth="12rem">Item</TableHeaderCell>
              <TableHeaderCell minWidth="8rem" horizontalAlign="End">Ordered</TableHeaderCell>
              <TableHeaderCell minWidth="6rem" horizontalAlign="End">Received</TableHeaderCell>
              <TableHeaderCell minWidth="8rem" horizontalAlign="End">Billed</TableHeaderCell>
              <TableHeaderCell minWidth="10rem" popinText="Result">Result</TableHeaderCell>
            </TableHeaderRow>
          }
        >
          {r.lines.map((l, i) => (
            <TableRow key={i} rowKey={String(i)}>
              <TableCell><Text>{l.description}</Text></TableCell>
              <TableCell horizontalAlign="End">
                <span className="num">{l.poLine ? `${l.poLine.qty} × ${money(l.poLine.unitPrice)}` : '—'}</span>
              </TableCell>
              <TableCell horizontalAlign="End">
                <span className={`num ${l.receivedQty != null && l.invoicedQty > l.receivedQty ? 'state-Negative strong' : ''}`}>
                  {l.receivedQty ?? '—'}
                </span>
              </TableCell>
              <TableCell horizontalAlign="End">
                <span className={`num ${l.status === 'fail' ? 'state-Negative strong' : l.status === 'warn' ? 'state-Critical' : ''}`}>
                  {l.invoicedQty} × {money(l.invoicedPrice)}
                </span>
              </TableCell>
              <TableCell>
                <ObjectStatus state={l.status === 'pass' ? 'Positive' : l.status === 'warn' ? 'Critical' : 'Negative'} showDefaultIcon>
                  {l.note}
                </ObjectStatus>
              </TableCell>
            </TableRow>
          ))}
          {inv.charges.map(c => (
            <TableRow key={c.label} rowKey={c.label}>
              <TableCell><Text>{c.label}</Text></TableCell>
              <TableCell horizontalAlign="End"><span className="num">—</span></TableCell>
              <TableCell horizontalAlign="End"><span className="num">—</span></TableCell>
              <TableCell horizontalAlign="End"><span className="num">{money(c.amount)}</span></TableCell>
              <TableCell><ObjectStatus state="Critical" showDefaultIcon>Not on the PO</ObjectStatus></TableCell>
            </TableRow>
          ))}
        </Table>
      </section>

      <section className="block" aria-labelledby={`r-${id}`}>
        <Title level="H5" id={`r-${id}`}>What the agent read</Title>
        <p className="muted small">
          Fields below {pct(FIELD_CONFIDENCE_FLOOR)} confidence always go to a person, whatever your auto-post settings.
        </p>
        <div className="fields">
          {([
            ['Invoice number', inv.fields.invoiceNumber.value, inv.fields.invoiceNumber],
            ['PO number', inv.fields.poNumber.value ?? 'Not on document', inv.fields.poNumber],
            ['Total', money(inv.fields.total.value), inv.fields.total],
            ['Remit-to account', `…${inv.fields.remitToLast4.value}`, inv.fields.remitToLast4],
          ] as const).map(([label, shown, f]) => (
            <div key={label} className={`field ${f.confidence < FIELD_CONFIDENCE_FLOOR ? 'field-low' : ''}`}>
              <Label>{label}</Label>
              <span className="strong">{shown}</span>
              <ProgressIndicator
                value={Math.round(f.confidence * 100)}
                displayValue={pct(f.confidence)}
                valueState={f.confidence >= 0.9 ? 'Positive' : f.confidence >= FIELD_CONFIDENCE_FLOOR ? 'Critical' : 'Negative'}
                accessibleName={`${label} confidence`}
              />
              <code className="source">{f.source}</code>
            </div>
          ))}
        </div>
        <Panel headerText="Document text the agent read" collapsed className="doc">
          <pre className="doc-text">{documentText}</pre>
        </Panel>
      </section>

      <section className="block" aria-labelledby={`a-${id}`}>
        <Title level="H5" id={`a-${id}`}>Activity</Title>
        <Timeline accessibleName="Activity">
          {events.map((e, i) => (
            <TimelineItem key={i} icon={e.icon} titleText={e.title} subtitleText={e.at} state={e.state ?? 'None'}>
              {e.text && <Text>{e.text}</Text>}
            </TimelineItem>
          ))}
        </Timeline>
      </section>
    </DynamicPage>
  )
}

type ProposalProps = {
  row: Row
  draft: string
  setDraft: (s: string) => void
  value: string
  setValue: (s: string) => void
  onAct: Props['onAct']
  onUndo: Props['onUndo']
  onReopen: Props['onReopen']
  onCorrect: Props['onCorrect']
}

function Proposal({ row, draft, setDraft, value, setValue, onAct, onUndo, onReopen, onCorrect }: ProposalProps) {
  const r = row.result
  const a = r.action
  const id = r.invoice.id

  if (row.user) {
    return (
      <div className="proposal-body">
        <Text>{row.user.label}{row.user.note ? `. ${row.user.note}` : ''}</Text>
        {row.user.override && <Text className="muted">You chose something other than the agent’s proposal; it’s logged for the weekly tuning review.</Text>}
        <div className="actions"><Button icon="undo" onClick={() => onReopen(id)}>Reopen</Button></div>
      </div>
    )
  }

  if (r.decision === 'posted') {
    return (
      <div className="proposal-body">
        <Text>{a.explanation}</Text>
        <div className="actions">
          <Button icon="undo" onClick={() => onUndo(id)}>Undo posting</Button>
          <Button design="Transparent" onClick={() => onAct(id, { kind: 'held', label: 'You put the agent’s posting on hold', override: true })}>Hold instead</Button>
        </div>
      </div>
    )
  }

  const blocked = r.decision === 'blocked'
  const hold = (override: boolean, label = 'You put it on hold') => onAct(id, { kind: 'held', label, override })
  const post = (override: boolean, label = 'You approved and posted it') => onAct(id, { kind: 'posted', label, override })

  if (a.kind === 'post') {
    return (
      <div className="proposal-body">
        <Text className="lead">{a.label}</Text>
        <Text>{a.explanation}</Text>
        <div className="actions">
          <Button design="Emphasized" icon="accept" onClick={() => post(false)}>Approve and post</Button>
          <Button onClick={() => hold(true)}>Hold</Button>
        </div>
      </div>
    )
  }

  if (a.kind === 'confirm_total' || a.kind === 'confirm_po') {
    const isTotal = a.kind === 'confirm_total'
    const parsed = isTotal ? Number(value.replace(/[$,\s]/g, '')) : NaN
    const valid = isTotal ? Number.isFinite(parsed) && parsed > 0 : /^\d{10}$/.test(value.trim())
    return (
      <div className="proposal-body">
        <Text className="lead">{a.label}</Text>
        <Text>{a.explanation}</Text>
        <div className="confirm-row">
          <Label for={`fix-${id}`} showColon>{isTotal ? 'Total (USD)' : 'PO number'}</Label>
          <Input
            id={`fix-${id}`}
            value={value}
            valueState={valid ? 'None' : 'Negative'}
            valueStateMessage={<span>{isTotal ? 'Enter an amount, e.g. 1203.60' : 'A PO number has 10 digits.'}</span>}
            onInput={e => setValue(e.target.value)}
          />
          <Button design="Emphasized" icon="accept" disabled={!valid}
            onClick={() => onCorrect(id, isTotal ? { total: parsed } : { poNumber: value.trim() })}>
            {isTotal ? 'Confirm and re-check' : 'Use this PO and re-check'}
          </Button>
        </div>
        <div className="actions"><Button onClick={() => hold(true)}>Hold</Button></div>
      </div>
    )
  }

  const to = a.draft?.to ?? ''
  const primary: Record<string, { text: string; act: () => void }> = {
    ask_supplier: { text: 'Send to supplier', act: () => onAct(id, { kind: 'sent', label: 'You asked the supplier for a credit memo', override: false }) },
    send_to_buyer: { text: `Send to ${to}`, act: () => onAct(id, { kind: 'sent', label: `You sent it to ${to} for approval`, override: false }) },
    confirm_service: { text: `Send to ${to}`, act: () => onAct(id, { kind: 'sent', label: `You asked ${to} to confirm the service`, override: false }) },
    hold_for_receipt: { text: 'Hold and ask requester', act: () => onAct(id, { kind: 'held', label: 'On hold until the rest is received', note: `Asked ${to}`, override: false }) },
    reject_duplicate: { text: 'Reject and tell supplier', act: () => onAct(id, { kind: 'rejected', label: 'You rejected it as a duplicate', override: false }) },
    verify_bank: { text: 'Send to vendor master team', act: () => onAct(id, { kind: 'sent', label: 'Bank change sent for phone verification', override: false }) },
  }
  const p = primary[a.kind]

  return (
    <div className="proposal-body">
      <Text className="lead">{a.label}</Text>
      <Text>{a.explanation}</Text>
      {blocked && (
        <MessageStrip design="Negative" hideCloseButton>
          Posting is switched off for blocked invoices. A person has to clear the block first.
        </MessageStrip>
      )}
      {a.draft && (
        <div className="draft">
          <div className="draft-meta">
            <span><span className="muted">To</span> {a.draft.to}</span>
            <span><span className="muted">Subject</span> {a.draft.subject}</span>
          </div>
          <TextArea value={draft} rows={8} growing growingMaxRows={14} accessibleName="Message draft" onInput={e => setDraft(e.target.value)} />
          <span className="muted small">Drafted by the agent. Nothing is sent until you press send.</span>
        </div>
      )}
      <div className="actions">
        {p && <Button design="Emphasized" icon="paper-plane" onClick={p.act}>{p.text}</Button>}
        {a.kind === 'ask_supplier' && <Button onClick={() => post(true, 'You posted it at the billed price')}>Post at billed price</Button>}
        {a.kind === 'send_to_buyer' && <Button onClick={() => post(true, 'You posted it without buyer approval')}>Post anyway</Button>}
        {a.kind === 'hold_for_receipt' && <Button onClick={() => hold(false, 'On hold until the rest is received')}>Hold without asking</Button>}
        {blocked
          ? <Button onClick={() => onAct(id, { kind: 'blocked_confirmed', label: 'You kept it blocked', override: false })}>Keep blocked</Button>
          : a.kind !== 'hold_for_receipt' && <Button design="Transparent" onClick={() => hold(true)}>Hold</Button>}
      </div>
      <span className="muted small">Payment run {PAYMENT_RUN}. Every action here can be reopened until then.</span>
    </div>
  )
}
