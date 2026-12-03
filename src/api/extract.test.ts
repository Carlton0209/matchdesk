import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, defaultContext, runAgent } from '../domain/engine'
import { type Extraction, toInvoice } from './extract'

// A hand-written reader result for SAMPLE_NEW_INVOICE, shaped like the server's structured output.
const sample: Extraction = {
  vendor_name: { value: 'Northwind Fasteners', confidence: 0.99, source: 'NORTHWIND FASTENERS' },
  invoice_number: { value: 'NF-88501', confidence: 0.99, source: 'Invoice No. NF-88501' },
  invoice_date: { value: '2026-12-02', confidence: 0.98, source: 'Date: 2026-12-02' },
  po_number: { value: '4500012372', confidence: 0.98, source: 'Your PO: 4500012372' },
  total: { value: 1624.5, confidence: 0.97, source: 'Total due USD 1,624.50' },
  remit_to_last4: { value: '4821', confidence: 0.97, source: 'Remit to: account ending 4821' },
  lines: [
    { description: 'Hex bolt M10×40, box of 100', qty: 30, unit_price: 39.95, confidence: 0.96 },
    { description: 'Nylon lock nut M10, box of 100', qty: 30, unit_price: 14.2, confidence: 0.96 },
  ],
  reader_notes: '',
}

const run = (x: Extraction) => {
  const out = toInvoice(x, 'D-2001', '2026-12-02')
  if ('error' in out) throw new Error(out.error)
  return runAgent(out.invoice, DEFAULT_SETTINGS, {}, { ctx: { ...defaultContext, invoices: [...defaultContext.invoices, out.invoice] } })
}

describe('reader output → agent decision', () => {
  it('routes the sample to review because the bolt price is 3.8% over the PO', () => {
    const r = run(sample)
    expect(r.decision).toBe('review')
    expect(r.action.kind).toBe('ask_supplier')
    expect(r.lines[0].poLine?.line).toBe(10)
  })

  it('posts it once the price matches', () => {
    const fixed = { ...sample, total: { ...sample.total, value: 1581 }, lines: [{ ...sample.lines[0], unit_price: 38.5 }, sample.lines[1]] }
    expect(run(fixed).decision).toBe('posted')
  })

  it('never treats a missing bank account as matching the vendor master', () => {
    const noBank = { ...sample, remit_to_last4: { value: null, confidence: 0, source: '' } }
    expect(run(noBank).decision).toBe('blocked')
  })

  it('refuses suppliers that are not in the vendor master', () => {
    expect(toInvoice({ ...sample, vendor_name: { value: 'Acme Unknown LLC', confidence: 0.99, source: 'ACME' } }, 'x', '2026-12-02'))
      .toEqual({ error: '“Acme Unknown LLC” isn\'t in the vendor master, so the agent can\'t pay it.' })
  })
})
