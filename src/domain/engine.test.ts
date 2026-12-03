import { describe, expect, it } from 'vitest'
import { invoices } from './data'
import { DEFAULT_SETTINGS, runAgent, runAll } from './engine'

const byId = (id: string) => invoices.find(i => i.id === id)!
const run = (id: string, settings = DEFAULT_SETTINGS, corrections = {}) => runAgent(byId(id), settings, corrections)

describe('default settings', () => {
  const results = runAll(invoices, DEFAULT_SETTINGS, {}, new Set())
  const count = (d: string) => results.filter(r => r.decision === d).length

  it('posts the clean matches and routes every exception to a person', () => {
    expect(results).toHaveLength(24)
    expect(count('posted')).toBe(14)
    expect(count('ready')).toBe(2)
    expect(count('review')).toBe(6)
    expect(count('blocked')).toBe(2)
  })

  it('never auto-posts anything that failed or was blocked', () => {
    for (const r of results.filter(x => x.decision === 'posted')) {
      expect(r.checks.every(c => c.status === 'pass' || c.status === 'warn')).toBe(true)
      expect(r.confidence).toBeGreaterThanOrEqual(DEFAULT_SETTINGS.confidenceThreshold)
      expect(r.total).toBeLessThanOrEqual(DEFAULT_SETTINGS.autoPostCap)
    }
  })
})

describe('exceptions', () => {
  it('blocks a changed bank account and asks for phone verification', () => {
    const r = run('D-1024')
    expect(r.decision).toBe('blocked')
    expect(r.action.kind).toBe('verify_bank')
    expect(r.action.explanation).toContain('vendor master')
  })

  it('blocks a duplicate of a paid invoice', () => {
    const r = run('D-1023')
    expect(r.decision).toBe('blocked')
    expect(r.action.kind).toBe('reject_duplicate')
  })

  it('flags a price variance above tolerance and computes the credit', () => {
    const r = run('D-1017')
    expect(r.decision).toBe('review')
    expect(r.action.kind).toBe('ask_supplier')
    expect(r.action.draft?.body).toContain('$86.40')
  })

  it('tolerates a small price variance but lowers confidence', () => {
    const r = run('D-1003')
    expect(r.decision).toBe('posted')
    expect(r.confidence).toBe(94)
    expect(r.checks.find(c => c.id === 'price')?.status).toBe('warn')
  })

  it('holds a partial receipt', () => {
    const r = run('D-1018')
    expect(r.action.kind).toBe('hold_for_receipt')
    expect(r.headline).toBe('Billed 120, received 100')
  })

  it('asks the requester to confirm an unconfirmed service', () => {
    expect(run('D-1019').action.kind).toBe('confirm_service')
  })

  it('needs buyer approval for freight above the cap', () => {
    expect(run('D-1022').action.kind).toBe('send_to_buyer')
    expect(run('D-1022', { ...DEFAULT_SETTINGS, extraChargeCap: 250 }).decision).toBe('posted')
  })
})

describe('human corrections re-run the agent', () => {
  it('suggests a PO when the invoice has none, and caps its confidence', () => {
    const r = run('D-1020')
    expect(r.decision).toBe('review')
    expect(r.action.kind).toBe('confirm_po')
    expect(r.action.suggestion).toBe('4500012357')
    expect(r.confidence).toBeLessThanOrEqual(72)
    const confirmed = run('D-1020', DEFAULT_SETTINGS, { poNumber: '4500012357' })
    expect(confirmed.decision).toBe('posted')
  })

  it('asks a person to confirm a smudged total, then clears', () => {
    const r = run('D-1021')
    expect(r.action.kind).toBe('confirm_total')
    expect(r.checks.find(c => c.id === 'read')?.detail).toContain('add up to $1,203.60')
    expect(run('D-1021', DEFAULT_SETTINGS, { total: 1203.6 }).decision).toBe('posted')
  })

  it('catches a corrected total that no longer adds up', () => {
    const r = run('D-1021', DEFAULT_SETTINGS, { total: 1208.4 })
    expect(r.decision).toBe('review')
    expect(r.checks.find(c => c.id === 'math')?.status).toBe('fail')
  })
})

describe('autonomy settings', () => {
  it('suggest-only mode never posts', () => {
    const results = runAll(invoices, { ...DEFAULT_SETTINGS, autonomy: 'suggest' }, {}, new Set())
    expect(results.some(r => r.decision === 'posted')).toBe(false)
  })

  it('lowering the threshold lets the 87% scan through', () => {
    expect(run('D-1015').decision).toBe('ready')
    expect(run('D-1015', { ...DEFAULT_SETTINGS, confidenceThreshold: 85 }).decision).toBe('posted')
  })

  it('raising the cap lets the large order through', () => {
    expect(run('D-1016').decision).toBe('ready')
    expect(run('D-1016', { ...DEFAULT_SETTINGS, autoPostCap: 100000 }).decision).toBe('posted')
  })

  it('an undone posting waits for a person even when it would pass', () => {
    const r = runAgent(byId('D-1001'), DEFAULT_SETTINGS, {}, { forceManual: true })
    expect(r.decision).toBe('ready')
  })
})
