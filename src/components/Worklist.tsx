import {
  DynamicPage, DynamicPageHeader, DynamicPageTitle, MessageStrip, ObjectStatus, SegmentedButton, SegmentedButtonItem,
  Table, TableCell, TableHeaderCell, TableHeaderRow, TableRow, Tag, Text, Title, Toolbar, ToolbarButton,
} from '@ui5/webcomponents-react'
import { PAYMENT_RUN, WEEK_LABEL } from '../domain/data'
import { money } from '../domain/engine'
import { type Bucket, type Row, bucketOf, confidenceState, statusOf, urgency } from '../ui/status'

export type Filter = Bucket | 'all'

export type Metrics = {
  total: number
  agentPosted: number
  agentPostedValue: number
  needs: number
  blocked: number
  done: number
  overrides: number
}

type Props = {
  rows: Row[]
  filter: Filter
  onFilter: (f: Filter) => void
  selectedId: string | null
  onSelect: (id: string) => void
  metrics: Metrics
  onOpenSettings: () => void
  onRead: () => void
  autonomy: 'suggest' | 'auto'
}

const TOUCHLESS_TARGET = 70

export function Worklist({ rows, filter, onFilter, selectedId, onSelect, metrics: m, onOpenSettings, onRead, autonomy }: Props) {
  const visible = rows
    .filter(r => filter === 'all' || bucketOf(r) === filter)
    .sort((a, b) => urgency(a) - urgency(b) || b.result.total - a.result.total)
  const touchless = Math.round((m.agentPosted / m.total) * 100)
  const counts = { needs: m.needs, posted: m.agentPosted, done: m.done, all: m.total }

  return (
    <DynamicPage
      className="worklist"
      titleArea={
        <DynamicPageTitle
          heading={<Title level="H3">Supplier invoices</Title>}
          subheading={<Text>{WEEK_LABEL} · payment run {PAYMENT_RUN}</Text>}
          actionsBar={
            <Toolbar design="Transparent">
              <ToolbarButton design="Emphasized" icon="add-document" text="Read a new invoice" onClick={onRead} />
              <ToolbarButton design="Transparent" icon="action-settings" text="Agent settings" onClick={onOpenSettings} />
            </Toolbar>
          }
        />
      }
      headerArea={
        <DynamicPageHeader>
          <div className="kpis">
            <div className="kpi">
              <span className="kpi-label">Posted by the agent</span>
              <span className="kpi-value">{m.agentPosted}</span>
              <span className="kpi-sub">{money(m.agentPostedValue)} · undo any until {PAYMENT_RUN}</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Need your decision</span>
              <span className="kpi-value kpi-attention">{m.needs}</span>
              <span className="kpi-sub">{m.blocked} blocked for safety</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Touchless rate</span>
              <span className="kpi-value">{touchless}%</span>
              <span className="kpi-sub">target {TOUCHLESS_TARGET}% · {autonomy === 'suggest' ? 'suggest-only mode' : 'auto-post on'}</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">You overrode the agent</span>
              <span className="kpi-value">{m.overrides}</span>
              <span className="kpi-sub">of {m.done} decisions you made · feeds the weekly tuning review</span>
            </div>
          </div>
        </DynamicPageHeader>
      }
    >
      <MessageStrip design="Information" hideCloseButton className="summary">
        The agent checked {m.total} invoices against purchase orders and goods receipts. It posted {m.agentPosted} that
        cleared every check and left {m.needs} for you{m.blocked ? `, starting with ${m.blocked} it blocked for safety` : ''}.
        Nothing is paid before {PAYMENT_RUN}.
      </MessageStrip>

      <div className="filter-wrap">
      <SegmentedButton
        itemsFitContent
        accessibleName="Filter invoices"
        onSelectionChange={e => {
          const key = (e.detail.selectedItems[0] as unknown as HTMLElement | undefined)?.dataset.key as Filter | undefined
          if (key) onFilter(key)
        }}
      >
        {(['needs', 'posted', 'done', 'all'] as const).map(k => (
          <SegmentedButtonItem key={k} data-key={k} selected={filter === k}>
            {{ needs: 'Needs you', posted: 'Agent posted', done: 'Done by you', all: 'All' }[k]} ({counts[k]})
          </SegmentedButtonItem>
        ))}
      </SegmentedButton>
      </div>

      <Table
        accessibleName="Invoices"
        overflowMode="Popin"
        noData={<Text className="empty">{filter === 'needs' ? 'Nothing needs you. The queue is clear.' : 'No invoices here yet.'}</Text>}
        onRowClick={e => {
          const key = e.detail.row.rowKey
          if (key) onSelect(key)
        }}
        headerRow={
          <TableHeaderRow sticky>
            <TableHeaderCell minWidth="14rem">Supplier · invoice</TableHeaderCell>
            <TableHeaderCell minWidth="7rem" horizontalAlign="End">Amount</TableHeaderCell>
            <TableHeaderCell minWidth="10rem">Status</TableHeaderCell>
            <TableHeaderCell minWidth="7rem" popinText="Read confidence">Read confidence</TableHeaderCell>
            <TableHeaderCell minWidth="14rem" popinText="Why">Why</TableHeaderCell>
          </TableHeaderRow>
        }
      >
        {visible.map(row => {
          const r = row.result
          const s = statusOf(row)
          return (
            <TableRow
              key={r.invoice.id}
              rowKey={r.invoice.id}
              interactive
              navigated={selectedId === r.invoice.id}
              // UI5 fires row-click only when the row already has focus; a plain click handler opens it on the first click.
              onClick={() => onSelect(r.invoice.id)}
            >
              <TableCell>
                <div className="cell-stack">
                  <span className="strong">{r.vendor.name}</span>
                  <span className="muted">{r.invoice.fields.invoiceNumber.value} · {r.invoice.channel}</span>
                </div>
              </TableCell>
              <TableCell horizontalAlign="End"><span className="num">{money(r.total)}</span></TableCell>
              <TableCell><Tag design={s.design}>{s.text}</Tag></TableCell>
              <TableCell>
                <ObjectStatus state={confidenceState(r.confidence)}>{r.confidence}%</ObjectStatus>
              </TableCell>
              <TableCell><Text>{row.user ? row.user.label : r.headline}</Text></TableCell>
            </TableRow>
          )
        })}
      </Table>
    </DynamicPage>
  )
}
