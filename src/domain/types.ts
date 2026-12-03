// Domain model for accounts-payable three-way matching.
// PO = purchase order, GR = goods receipt (or service confirmation), invoice = what the supplier billed.

export type Vendor = {
  id: string
  name: string
  /** Last 4 digits of the bank account held in the vendor master. */
  bankLast4: string
  paymentTerms: string
  phoneOnFile: string
}

export type PoLine = {
  line: number
  item: string
  description: string
  qty: number
  unit: string
  unitPrice: number
}

export type PurchaseOrder = {
  number: string
  vendorId: string
  buyer: string
  requester: string
  createdOn: string
  isService?: boolean
  lines: PoLine[]
}

export type GoodsReceipt = {
  id: string
  poNumber: string
  postedOn: string
  lines: { poLine: number; qty: number }[]
}

/** A value the agent read from the supplier document, with how sure it is. */
export type Extracted<T> = {
  value: T
  /** 0–1. Below the field threshold the agent asks a person to confirm. */
  confidence: number
  /** The text the value was read from, shown to the reviewer as evidence. */
  source: string
}

export type InvoiceLine = {
  poLine: number | null
  description: string
  qty: number
  unitPrice: number
  confidence: number
}

export type Channel = 'EDI' | 'Email PDF' | 'Supplier portal' | 'Scanned paper'

export type Invoice = {
  id: string
  vendorId: string
  receivedOn: string
  channel: Channel
  fields: {
    invoiceNumber: Extracted<string>
    invoiceDate: Extracted<string>
    poNumber: Extracted<string | null>
    total: Extracted<number>
    remitToLast4: Extracted<string>
  }
  lines: InvoiceLine[]
  /** Charges that are not tied to a PO line (freight, fees). */
  charges: { label: string; amount: number }[]
}

export type PaidInvoice = {
  vendorId: string
  invoiceNumber: string
  poNumber: string
  total: number
  paidOn: string
}

export type Settings = {
  /** 'suggest': the agent never posts. 'auto': it posts matches that clear every gate. */
  autonomy: 'suggest' | 'auto'
  /** 0–100. Auto-posting needs at least this confidence. */
  confidenceThreshold: number
  priceTolerancePct: number
  qtyTolerancePct: number
  /** Auto-posting is limited to invoices at or below this total. */
  autoPostCap: number
  /** Charges not on the PO pass up to this amount. */
  extraChargeCap: number
}

/** What a person corrected or confirmed; the agent re-runs with these values. */
export type Corrections = {
  total?: number
  poNumber?: string
}

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'block'

export type Check = {
  id: string
  label: string
  status: CheckStatus
  detail: string
}

export type LineMatch = {
  poLine: PoLine | null
  description: string
  invoicedQty: number
  invoicedPrice: number
  receivedQty: number | null
  priceVariancePct: number | null
  status: CheckStatus
  note: string
}

export type Decision = 'posted' | 'ready' | 'review' | 'blocked'

export type ActionKind =
  | 'post'
  | 'confirm_total'
  | 'confirm_po'
  | 'hold_for_receipt'
  | 'confirm_service'
  | 'ask_supplier'
  | 'send_to_buyer'
  | 'reject_duplicate'
  | 'verify_bank'

export type Draft = { to: string; subject: string; body: string }

export type ProposedAction = {
  kind: ActionKind
  label: string
  explanation: string
  draft?: Draft
  /** For confirm_total / confirm_po: the value the agent suggests. */
  suggestion?: string
}

export type AgentResult = {
  invoice: Invoice
  vendor: Vendor
  po: PurchaseOrder | null
  /** True when the PO came from the agent's search rather than the document. */
  poInferred: boolean
  checks: Check[]
  lines: LineMatch[]
  confidence: number
  confidenceNote: string
  decision: Decision
  headline: string
  action: ProposedAction
  total: number
}

/** A person's decision on an invoice; it takes precedence over the agent's. */
export type UserAction = {
  kind: 'posted' | 'held' | 'sent' | 'rejected' | 'undone' | 'blocked_confirmed'
  label: string
  at: string
  note?: string
  /** True when the person chose something other than the agent's proposal. */
  override: boolean
}
