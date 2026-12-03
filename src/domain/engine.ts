// The agent's decision logic. Pure and deterministic: the same documents and settings always
// give the same decision, so a reviewer can trust that "why" matches "what".
// The language model only reads documents and drafts messages; it never decides to pay.
import { PAYMENT_RUN, goodsReceipts, invoices as allInvoices, paidHistory, purchaseOrders, vendors } from './data'
import type {
  AgentResult, Check, CheckStatus, Corrections, GoodsReceipt, Invoice, LineMatch, PaidInvoice,
  ProposedAction, PurchaseOrder, Settings, Vendor,
} from './types'

export const DEFAULT_SETTINGS: Settings = {
  autonomy: 'auto',
  confidenceThreshold: 90,
  priceTolerancePct: 2,
  qtyTolerancePct: 0,
  autoPostCap: 25000,
  extraChargeCap: 100,
}

/** A field read below this confidence goes to a person, whatever the overall threshold. */
export const FIELD_CONFIDENCE_FLOOR = 0.85
/** The most confidence the agent claims for a PO it found itself. */
const INFERRED_PO_CAP = 72
const WARN_PENALTY = 3

export type Context = {
  vendors: Vendor[]
  purchaseOrders: PurchaseOrder[]
  goodsReceipts: GoodsReceipt[]
  paidHistory: PaidInvoice[]
  invoices: Invoice[]
}

export const defaultContext: Context = { vendors, purchaseOrders, goodsReceipts, paidHistory, invoices: allInvoices }

export const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })
const pct = (n: number) => `${Math.round(n * 100)}%`
const round2 = (n: number) => Math.round(n * 100) / 100

function findCandidatePo(inv: Invoice, ctx: Context): PurchaseOrder | null {
  const billed = round2(inv.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0))
  const invoicedPos = new Set(ctx.paidHistory.map(p => p.poNumber))
  const candidates = ctx.purchaseOrders.filter(p => {
    if (p.vendorId !== inv.vendorId || invoicedPos.has(p.number)) return false
    // Ignore POs another invoice in this batch already references.
    if (ctx.invoices.some(o => o.id !== inv.id && o.fields.poNumber.value === p.number)) return false
    const open = round2(p.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0))
    return Math.abs(open - billed) <= billed * 0.01
  })
  return candidates.length === 1 ? candidates[0] : null
}

export function runAgent(
  inv: Invoice,
  settings: Settings,
  corrections: Corrections = {},
  options: { forceManual?: boolean; ctx?: Context } = {},
): AgentResult {
  const ctx = options.ctx ?? defaultContext
  const vendor = ctx.vendors.find(v => v.id === inv.vendorId)!
  const f = inv.fields
  const checks: Check[] = []
  const add = (id: string, label: string, status: CheckStatus, detail: string) => checks.push({ id, label, status, detail })

  // 1. Reading the document
  const total = corrections.total ?? f.total.value
  const totalConfidence = corrections.total != null ? 1 : f.total.confidence
  const linesSum = round2(inv.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) + inv.charges.reduce((s, c) => s + c.amount, 0))
  const lowFields: string[] = []
  if (totalConfidence < FIELD_CONFIDENCE_FLOOR) lowFields.push('total')
  if (f.invoiceNumber.confidence < FIELD_CONFIDENCE_FLOOR) lowFields.push('invoice number')
  if (f.remitToLast4.confidence < FIELD_CONFIDENCE_FLOOR) lowFields.push('remit-to account')
  const lowLines = inv.lines.filter(l => l.confidence < FIELD_CONFIDENCE_FLOOR)
  if (lowLines.length) lowFields.push(`${lowLines.length} line item${lowLines.length > 1 ? 's' : ''}`)
  if (lowFields.length === 0) {
    add('read', 'Read the invoice', 'pass',
      corrections.total != null ? `You confirmed the total as ${money(total)}.` : `All fields read at ${pct(FIELD_CONFIDENCE_FLOOR)} confidence or higher.`)
  } else {
    const sumHint = Math.abs(linesSum - total) < 0.01 ? ` The line items add up to ${money(linesSum)}, which matches the most likely reading.` : ''
    add('read', 'Read the invoice', 'fail',
      `Unsure of the ${lowFields.join(', ')}: read the total as ${money(total)} at ${pct(totalConfidence)} confidence from “${f.total.source}”.${sumHint}`)
  }

  // 2. Finding the purchase order
  const poNumber = corrections.poNumber ?? f.poNumber.value
  let po: PurchaseOrder | null = null
  let poInferred = false
  let candidate: PurchaseOrder | null = null
  if (poNumber) {
    po = ctx.purchaseOrders.find(p => p.number === poNumber) ?? null
    if (!po) add('po', 'Match a purchase order', 'fail', `PO ${poNumber} doesn't exist.`)
    else if (po.vendorId !== inv.vendorId) add('po', 'Match a purchase order', 'fail', `PO ${po.number} belongs to another supplier.`)
    else add('po', 'Match a purchase order', 'pass',
      corrections.poNumber ? `You confirmed PO ${po.number}.` : `Invoice references PO ${po.number} (buyer ${po.buyer}).`)
  } else {
    candidate = findCandidatePo(inv, ctx)
    if (candidate) {
      po = candidate
      poInferred = true
      add('po', 'Match a purchase order', 'fail',
        `No PO number on the invoice. Best match: PO ${candidate.number}, same supplier, same ${candidate.lines.length} items and amounts.`)
    } else {
      add('po', 'Match a purchase order', 'fail', 'No PO number on the invoice, and no open PO matches the amounts.')
    }
  }

  // 3. Payment details — a changed bank account is a fraud signal, never auto-posted
  const remit = f.remitToLast4.value
  if (remit !== vendor.bankLast4) {
    add('bank', 'Check payment details', 'block',
      `Remit-to account ends ${remit}; the vendor master has ${vendor.bankLast4}. MatchDesk never pays when bank details change.`)
  } else {
    add('bank', 'Check payment details', 'pass', `Remit-to account matches the vendor master (…${vendor.bankLast4}).`)
  }

  // 4. Duplicates
  const number = f.invoiceNumber.value
  const dup = ctx.paidHistory.find(p =>
    p.vendorId === inv.vendorId && Math.abs(p.total - total) < 0.01 &&
    (number.startsWith(p.invoiceNumber) || p.invoiceNumber.startsWith(number) || p.poNumber === poNumber))
  if (dup) {
    add('dup', 'Check for duplicates', 'block',
      `Same supplier, amount and PO as ${dup.invoiceNumber}, paid ${dup.paidOn}.`)
  } else {
    add('dup', 'Check for duplicates', 'pass', 'No paid or pending invoice with the same supplier and amount.')
  }

  // 5. Receipt, price and quantity, line by line
  const gr = po ? ctx.goodsReceipts.find(g => g.poNumber === po!.number) ?? null : null
  const lines: LineMatch[] = inv.lines.map(l => {
    const poLine = po
      ? po.lines.find(p => (l.poLine != null ? p.line === l.poLine : p.description === l.description)) ?? null
      : null
    const receivedQty = poLine && gr ? gr.lines.find(g => g.poLine === poLine.line)?.qty ?? 0 : null
    if (!poLine) {
      return { poLine, description: l.description, invoicedQty: l.qty, invoicedPrice: l.unitPrice, receivedQty, priceVariancePct: null, status: 'fail', note: 'Not on the PO' }
    }
    const variance = ((l.unitPrice - poLine.unitPrice) / poLine.unitPrice) * 100
    const notes: string[] = []
    let status: CheckStatus = 'pass'
    if (Math.abs(variance) > settings.priceTolerancePct + 1e-9) {
      status = 'fail'
      notes.push(`Price ${variance > 0 ? '+' : ''}${variance.toFixed(1)}% vs PO`)
    } else if (Math.abs(variance) > 1e-9) {
      status = 'warn'
      notes.push(`Price ${variance > 0 ? '+' : ''}${variance.toFixed(1)}%, within tolerance`)
    }
    const allowed = (base: number) => base * (1 + settings.qtyTolerancePct / 100) + 1e-9
    if (receivedQty != null && l.qty > allowed(receivedQty)) {
      status = 'fail'
      notes.push(`Billed ${l.qty}, received ${receivedQty}`)
    } else if (l.qty > allowed(poLine.qty)) {
      status = 'fail'
      notes.push(`Billed ${l.qty}, ordered ${poLine.qty}`)
    }
    return {
      poLine, description: l.description, invoicedQty: l.qty, invoicedPrice: l.unitPrice, receivedQty,
      priceVariancePct: variance, status, note: notes.join(' · ') || 'Matches PO and receipt',
    }
  })

  if (po) {
    if (!gr) {
      add('receipt', po.isService ? 'Confirm the service was delivered' : 'Match a goods receipt', 'fail',
        po.isService
          ? `No service confirmation yet from the requester, ${po.requester}.`
          : 'No goods receipt posted against this PO.')
    } else {
      const short = lines.filter(l => l.receivedQty != null && l.invoicedQty > l.receivedQty)
      add('receipt', po.isService ? 'Confirm the service was delivered' : 'Match a goods receipt',
        short.length ? 'fail' : 'pass',
        short.length
          ? short.map(l => `${l.description}: billed ${l.invoicedQty}, received ${l.receivedQty}.`).join(' ')
          : `${gr.id} covers every billed quantity.`)
    }
    const priceFails = lines.filter(l => l.status === 'fail' && l.note.includes('Price'))
    const priceWarns = lines.filter(l => l.status === 'warn')
    add('price', 'Compare prices with the PO',
      priceFails.length ? 'fail' : priceWarns.length ? 'warn' : 'pass',
      priceFails.length
        ? priceFails.map(l => `${l.description}: ${money(l.invoicedPrice)} vs ${money(l.poLine!.unitPrice)} on the PO (${l.priceVariancePct! > 0 ? '+' : ''}${l.priceVariancePct!.toFixed(1)}%), above your ${settings.priceTolerancePct}% tolerance.`).join(' ')
        : priceWarns.length
          ? priceWarns.map(l => `${l.description}: ${l.priceVariancePct!.toFixed(1)}% over the PO, inside your ${settings.priceTolerancePct}% tolerance.`).join(' ')
          : 'Every unit price matches the PO.')
  }

  // 6. Charges not on the PO
  const extra = round2(inv.charges.reduce((s, c) => s + c.amount, 0))
  if (extra > 0) {
    add('charges', 'Check charges not on the PO', extra > settings.extraChargeCap ? 'fail' : 'warn',
      `${inv.charges.map(c => `${c.label} ${money(c.amount)}`).join(', ')}; your limit without buyer approval is ${money(settings.extraChargeCap)}.`)
  }

  // 7. Arithmetic
  if (Math.abs(linesSum - total) > 0.01) {
    add('math', 'Check the arithmetic', 'fail', `Line items and charges add up to ${money(linesSum)}, but the total reads ${money(total)}.`)
  }

  // Confidence: the weakest thing the agent read, less a little for each tolerated variance.
  const readConfidences = [
    totalConfidence, f.invoiceNumber.confidence, f.remitToLast4.confidence,
    ...(f.poNumber.value && !corrections.poNumber ? [f.poNumber.confidence] : []),
    ...inv.lines.map(l => l.confidence),
  ]
  let confidence = Math.round(Math.min(...readConfidences) * 100)
  const warns = checks.filter(c => c.status === 'warn').length
  confidence -= warns * WARN_PENALTY
  let confidenceNote = warns
    ? `Lowest reading confidence, minus ${WARN_PENALTY} points for each tolerated variance.`
    : 'Confidence is the lowest confidence among the fields it read.'
  if (poInferred) {
    confidence = Math.min(confidence, INFERRED_PO_CAP)
    confidenceNote = `Capped at ${INFERRED_PO_CAP}% because the agent found the PO itself.`
  }
  confidence = Math.max(0, Math.min(100, confidence))

  // Decision
  const blocked = checks.some(c => c.status === 'block')
  const failed = checks.some(c => c.status === 'fail')
  let decision: AgentResult['decision']
  let gateNote = ''
  if (blocked) decision = 'blocked'
  else if (failed) decision = 'review'
  else if (options.forceManual) {
    decision = 'ready'
    gateNote = 'You reversed the agent’s posting, so this one waits for you.'
  } else if (settings.autonomy === 'suggest') {
    decision = 'ready'
    gateNote = 'Suggest-only mode: the agent doesn’t post on its own.'
  } else if (confidence < settings.confidenceThreshold) {
    decision = 'ready'
    gateNote = `Confidence ${confidence}% is below your ${settings.confidenceThreshold}% threshold for auto-posting.`
  } else if (total > settings.autoPostCap) {
    decision = 'ready'
    gateNote = `${money(total)} is above your ${money(settings.autoPostCap)} auto-post limit.`
  } else decision = 'posted'

  if (!blocked && !failed) {
    add('gates', 'Auto-post gates', decision === 'posted' ? 'pass' : 'warn',
      decision === 'posted'
        ? `Confidence ${confidence}% ≥ ${settings.confidenceThreshold}% and ${money(total)} ≤ ${money(settings.autoPostCap)} limit.`
        : gateNote)
  }

  const result = { invoice: inv, vendor, po, poInferred, checks, lines, confidence, confidenceNote, decision, total, gateNote, candidate, dup, gr }
  const { headline, action } = propose(result, settings)
  return { invoice: inv, vendor, po, poInferred, checks, lines, confidence, confidenceNote, decision, headline, action, total }
}

type Interim = {
  invoice: Invoice; vendor: Vendor; po: PurchaseOrder | null; checks: Check[]; lines: LineMatch[]
  confidence: number; decision: AgentResult['decision']; total: number; gateNote: string
  candidate: PurchaseOrder | null; dup: PaidInvoice | undefined; gr: GoodsReceipt | null
}

const failed = (r: Interim, id: string) => r.checks.find(c => c.id === id && (c.status === 'fail' || c.status === 'block'))

function propose(r: Interim, settings: Settings): { headline: string; action: ProposedAction } {
  const inv = r.invoice
  const num = inv.fields.invoiceNumber.value
  const sign = '\n\nThanks,\nJordan Reyes\nAccounts Payable, Lakeview Components'
  const supplierAr = `${r.vendor.name}, accounts receivable`

  if (failed(r, 'bank')) {
    return {
      headline: 'Bank account changed',
      action: {
        kind: 'verify_bank',
        label: 'Verify by phone',
        explanation: `Call ${r.vendor.name} at ${r.vendor.phoneOnFile}, the number in the vendor master, not one printed on the invoice. Payment stays blocked until the vendor master team records the confirmation.`,
        draft: {
          to: 'Vendor master team',
          subject: `Bank change on invoice ${num}: verify before payment`,
          body: `Invoice ${num} from ${r.vendor.name} (${money(r.total)}) asks for payment to an account ending ${inv.fields.remitToLast4.value}. Our vendor master has an account ending ${r.vendor.bankLast4}.\n\nPlease verify with the supplier on ${r.vendor.phoneOnFile} before updating anything. I've blocked the invoice in the meantime.${sign}`,
        },
      },
    }
  }
  if (failed(r, 'dup') && r.dup) {
    return {
      headline: `Possible duplicate of ${r.dup.invoiceNumber}`,
      action: {
        kind: 'reject_duplicate',
        label: 'Reject as duplicate',
        explanation: `${r.dup.invoiceNumber} for the same PO and amount was paid on ${r.dup.paidOn}. Rejecting returns the invoice to the supplier with the reason; nothing is paid.`,
        draft: {
          to: supplierAr,
          subject: `Invoice ${num}: already paid as ${r.dup.invoiceNumber}`,
          body: `Hello,\n\nWe received invoice ${num} for ${money(r.total)} against PO ${r.po?.number}. The same amount for this PO was paid on ${r.dup.paidOn} under invoice ${r.dup.invoiceNumber}, so we're not processing ${num}.\n\nIf this is a separate delivery, please send the delivery note and we'll take another look.${sign}`,
        },
      },
    }
  }
  if (failed(r, 'read')) {
    return {
      headline: 'Total unclear on scan',
      action: {
        kind: 'confirm_total',
        label: 'Confirm the total',
        suggestion: r.total.toFixed(2),
        explanation: 'The scanned total is hard to read. Check it against the document; the agent re-runs the match with the value you confirm.',
      },
    }
  }
  if (failed(r, 'po') && r.candidate) {
    return {
      headline: `No PO number, suggests ${r.candidate.number}`,
      action: {
        kind: 'confirm_po',
        label: `Use PO ${r.candidate.number}`,
        suggestion: r.candidate.number,
        explanation: `Same supplier, same items and amounts, and no other invoice uses it yet. Confirm and the agent re-runs the match against this PO.`,
      },
    }
  }
  if (failed(r, 'po')) {
    return {
      headline: 'No matching PO',
      action: {
        kind: 'send_to_buyer',
        label: 'Ask procurement',
        explanation: 'The agent couldn’t find a PO for this invoice.',
        draft: { to: 'Procurement', subject: `No PO found for invoice ${num}`, body: `Can you tell us which PO covers invoice ${num} from ${r.vendor.name} (${money(r.total)})?${sign}` },
      },
    }
  }
  const receipt = failed(r, 'receipt')
  if (receipt && r.po?.isService) {
    return {
      headline: 'No service confirmation',
      action: {
        kind: 'confirm_service',
        label: `Ask ${r.po.requester.split(' ')[0]} to confirm`,
        explanation: `Services need the requester's confirmation before payment. ${r.po.requester} raised this PO.`,
        draft: {
          to: r.po.requester,
          subject: `Confirm service: ${r.vendor.name}, ${money(r.total)}`,
          body: `Hi ${r.po.requester.split(' ')[0]},\n\nCan you confirm ${r.vendor.name} delivered “${r.po.lines[0].description}” as ordered on PO ${r.po.number}? Their invoice ${num} is for ${money(r.total)}. One click in the service-entry screen is enough, or reply here.${sign}`,
        },
      },
    }
  }
  if (receipt && r.po) {
    const short = r.lines.find(l => l.receivedQty != null && l.invoicedQty > l.receivedQty)!
    const missingQty = short.invoicedQty - (short.receivedQty ?? 0)
    return {
      headline: `Billed ${short.invoicedQty}, received ${short.receivedQty}`,
      action: {
        kind: 'hold_for_receipt',
        label: 'Hold for the rest',
        explanation: `${missingQty} of ${short.invoicedQty} haven't been received. Holding re-checks automatically when the next goods receipt posts, so no one has to remember.`,
        draft: {
          to: r.po.requester,
          subject: `${missingQty} × ${short.description} still to arrive?`,
          body: `Hi ${r.po.requester.split(' ')[0]},\n\n${r.vendor.name} billed ${short.invoicedQty} × ${short.description} on invoice ${num}, but we've only received ${short.receivedQty}. Have the other ${missingQty} arrived? If they have, please post the goods receipt and the invoice will clear on its own.${sign}`,
        },
      },
    }
  }
  if (failed(r, 'price')) {
    const l = r.lines.find(x => x.status === 'fail' && x.note.includes('Price'))!
    const diff = round2((l.invoicedPrice - l.poLine!.unitPrice) * l.invoicedQty)
    return {
      headline: `Price ${l.priceVariancePct!.toFixed(1)}% over PO`,
      action: {
        kind: 'ask_supplier',
        label: 'Ask for a credit memo',
        explanation: `The supplier billed ${money(diff)} more than the PO price on ${l.description}. Asking for a credit memo keeps the agreed price; if the buyer accepted a new price, send it to ${r.po!.buyer} instead.`,
        draft: {
          to: supplierAr,
          subject: `Invoice ${num}: price differs from PO ${r.po!.number}`,
          body: `Hello,\n\nInvoice ${num} bills ${l.description} at ${money(l.invoicedPrice)} per unit. PO ${r.po!.number} has ${money(l.poLine!.unitPrice)}. For ${l.invoicedQty} units that's ${money(diff)} more than agreed.\n\nCould you send a credit memo for ${money(diff)}, or a corrected invoice? We'll pay the rest on the original terms.${sign}`,
        },
      },
    }
  }
  if (failed(r, 'charges') && r.po) {
    const extra = r.invoice.charges.reduce((s, c) => s + c.amount, 0)
    return {
      headline: `${money(extra)} charge not on PO`,
      action: {
        kind: 'send_to_buyer',
        label: `Ask ${r.po.buyer.split(' ')[0]} to approve`,
        explanation: `Charges over ${money(settings.extraChargeCap)} that aren't on the PO need the buyer's approval. ${r.po.buyer} owns PO ${r.po.number}.`,
        draft: {
          to: r.po.buyer,
          subject: `Approve ${money(extra)} freight on PO ${r.po.number}?`,
          body: `Hi ${r.po.buyer.split(' ')[0]},\n\n${r.vendor.name} added “${r.invoice.charges.map(c => c.label).join(', ')}” for ${money(extra)} to invoice ${num}. It isn't on PO ${r.po.number}. Did you agree to it? Approve and I'll post the full amount; otherwise I'll ask them to remove it.${sign}`,
        },
      },
    }
  }
  if (r.decision === 'posted') {
    return {
      headline: r.checks.some(c => c.status === 'warn') ? 'Matched, small variance tolerated' : 'Matched PO and receipt',
      action: {
        kind: 'post',
        label: 'Posted',
        explanation: `The agent posted this invoice for the ${PAYMENT_RUN} payment run. You can undo it until then.`,
      },
    }
  }
  return {
    headline: r.gateNote.startsWith('Confidence') ? `Confidence ${r.confidence}%, below threshold`
      : r.gateNote.includes('limit') ? `Above ${money(settings.autoPostCap)} limit`
        : 'Matched, waiting for you',
    action: {
      kind: 'post',
      label: 'Approve and post',
      explanation: `Everything matches. ${r.gateNote}`,
    },
  }
}

export function runAll(
  invs: Invoice[], settings: Settings, corrections: Record<string, Corrections>, manual: Set<string>,
): AgentResult[] {
  return invs.map(i => runAgent(i, settings, corrections[i.id], { forceManual: manual.has(i.id) }))
}

