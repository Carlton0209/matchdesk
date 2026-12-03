import { useRef, useState } from 'react'
import { Bar, BusyIndicator, Button, Dialog, MessageStrip, Text, TextArea } from '@ui5/webcomponents-react'
import { type Extraction, extractInvoice } from '../api/extract'
import { SAMPLE_NEW_INVOICE } from '../domain/data'

type Props = {
  open: boolean
  onClose: () => void
  /** Called with what the reader found; the parent runs the agent on it. */
  onRead: (fields: Extraction, text: string, model: string) => string | null
}

export function ReadInvoiceDialog({ open, onClose, onRead }: Props) {
  const [text, setText] = useState(SAMPLE_NEW_INVOICE)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<{ reason: string; offline: boolean } | null>(null)
  const abort = useRef<AbortController | null>(null)

  const run = async () => {
    setBusy(true)
    setProblem(null)
    abort.current = new AbortController()
    const out = await extractInvoice(text, abort.current.signal)
    setBusy(false)
    if (!out.ok) {
      if (out.reason !== 'Cancelled.') setProblem({ reason: out.reason, offline: out.offline })
      return
    }
    const error = onRead(out.fields, text, out.model)
    if (error) setProblem({ reason: error, offline: false })
  }

  const close = () => {
    abort.current?.abort()
    setBusy(false)
    setProblem(null)
    onClose()
  }

  return (
    <Dialog
      open={open}
      headerText="Read a new invoice"
      onClose={close}
      className="reader"
      footer={
        <Bar
          design="Footer"
          endContent={<>
            <Button design="Emphasized" icon="ai" disabled={busy || !text.trim()} onClick={run}>Read and match</Button>
            <Button design="Transparent" onClick={close}>{busy ? 'Cancel' : 'Close'}</Button>
          </>}
        />
      }
    >
      <Text className="muted">
        Paste a supplier email or PDF text. Claude reads it into fields with a confidence for each; then the same
        rules as the rest of the queue decide what happens. The sample has one price that's off.
      </Text>
      <BusyIndicator active={busy} text="Reading the document…" className="reader-busy">
        <TextArea value={text} rows={14} accessibleName="Invoice text" disabled={busy} onInput={e => setText(e.target.value)} />
      </BusyIndicator>
      {problem && (
        <MessageStrip design={problem.offline ? 'Critical' : 'Negative'} hideCloseButton>
          {problem.offline
            ? `${problem.reason} MatchDesk is in rule-only mode: in production this invoice would wait in “Needs you” with the document attached, and nothing would be posted. Start the reading service with npm run server to try it.`
            : problem.reason}
        </MessageStrip>
      )}
    </Dialog>
  )
}
