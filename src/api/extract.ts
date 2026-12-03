// Client for the local reading service (server/agent-server.ts). When it is unreachable — as on the
// static GitHub Pages build — callers fall back to rule-only mode instead of failing.
import { purchaseOrders, vendors } from '../domain/data'
import type { Extracted, Invoice } from '../domain/types'

type Field<T> = { value: T | null; confidence: number; source: string }
export type Extraction = {
  vendor_name: Field<string>
  invoice_number: Field<string>
  invoice_date: Field<string>
  po_number: Field<string>
  total: Field<number>
  remit_to_last4: Field<string>
  lines: { description: string; qty: number; unit_price: number; confidence: number }[]
  reader_notes: string
}

export type ExtractOutcome =
  | { ok: true; fields: Extraction; model: string }
  | { ok: false; reason: string; offline: boolean }

export async function extractInvoice(text: string, signal?: AbortSignal): Promise<ExtractOutcome> {
  try {
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal,
    })
    const body = await res.json().catch(() => null)
    // No JSON body means nothing answered behind the dev proxy, i.e. the service isn't running.
    if (!body) return { ok: false, offline: true, reason: 'The reading service is not running.' }
    if (!res.ok) return { ok: false, offline: res.status === 503, reason: body.error ?? `The reading service answered ${res.status}.` }
    return { ok: true, fields: body.fields as Extraction, model: body.model as string }
  } catch (err) {
    if ((err as Error).name === 'AbortError') return { ok: false, offline: false, reason: 'Cancelled.' }
    return { ok: false, offline: true, reason: 'The reading service is not running.' }
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Turn the reader's output into an invoice the agent can match. Returns why when it can't. */
export function toInvoice(x: Extraction, id: string, receivedOn: string): { invoice: Invoice } | { error: string } {
  const name = x.vendor_name.value
  const vendor = name ? vendors.find(v => norm(v.name).includes(norm(name)) || norm(name).includes(norm(v.name))) : undefined
  if (!vendor) return { error: name ? `“${name}” isn't in the vendor master, so the agent can't pay it.` : 'No supplier name found.' }
  if (!x.invoice_number.value) return { error: 'No invoice number found.' }
  if (x.total.value == null) return { error: 'No total found.' }
  const po = purchaseOrders.find(p => p.number === x.po_number.value)
  const field = <T,>(f: Field<T>, fallback: T): Extracted<T> => ({ value: f.value ?? fallback, confidence: f.confidence, source: f.source || '—' })
  return {
    invoice: {
      id,
      vendorId: vendor.id,
      receivedOn,
      channel: 'Email PDF',
      fields: {
        invoiceNumber: field(x.invoice_number, ''),
        invoiceDate: field(x.invoice_date, receivedOn),
        poNumber: { value: x.po_number.value, confidence: x.po_number.confidence, source: x.po_number.source || 'No PO reference on the document' },
        total: field(x.total, 0),
        // A missing bank account must not match the vendor master by default.
        remitToLast4: field(x.remit_to_last4, '????'),
      },
      lines: x.lines.map(l => ({
        poLine: po?.lines.find(p => norm(p.description) === norm(l.description))?.line ?? null,
        description: po?.lines.find(p => norm(p.description) === norm(l.description))?.description ?? l.description,
        qty: l.qty,
        unitPrice: l.unit_price,
        confidence: l.confidence,
      })),
      charges: [],
    },
  }
}
