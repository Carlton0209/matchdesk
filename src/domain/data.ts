// Fictional demo data: one week of supplier invoices for a mid-size manufacturer.
// Every company and person here is invented. 24 invoices: 16 clean matches and 8 exceptions,
// one of each kind an AP team sees weekly.
import type { Channel, GoodsReceipt, Invoice, PaidInvoice, PoLine, PurchaseOrder, Vendor } from './types'

export const WEEK_LABEL = 'Week of Nov 30, 2026'
export const PAYMENT_RUN = 'Fri, Dec 4'

export const vendors: Vendor[] = [
  { id: 'V100', name: 'Northwind Fasteners', bankLast4: '4821', paymentTerms: 'Net 30', phoneOnFile: '(585) 555-0142' },
  { id: 'V101', name: 'Lakeside Packaging Co.', bankLast4: '1190', paymentTerms: 'Net 30', phoneOnFile: '(315) 555-0187' },
  { id: 'V102', name: 'Brightline Industrial Supply', bankLast4: '7734', paymentTerms: 'Net 45', phoneOnFile: '(716) 555-0123' },
  { id: 'V103', name: 'Cobalt Office Products', bankLast4: '3302', paymentTerms: 'Net 30', phoneOnFile: '(607) 555-0199' },
  { id: 'V104', name: 'Meridian Lab Supplies', bankLast4: '5567', paymentTerms: 'Net 30', phoneOnFile: '(518) 555-0110' },
  { id: 'V105', name: 'Pinecrest Facility Services', bankLast4: '8812', paymentTerms: 'Net 15', phoneOnFile: '(315) 555-0164' },
  { id: 'V106', name: 'Atlas Metalworks', bankLast4: '2045', paymentTerms: 'Net 30', phoneOnFile: '(412) 555-0131' },
  { id: 'V107', name: 'Summit Electrical Distributors', bankLast4: '6619', paymentTerms: 'Net 30', phoneOnFile: '(585) 555-0176' },
  { id: 'V108', name: 'Bluewater Chemical Co.', bankLast4: '9073', paymentTerms: 'Net 30', phoneOnFile: '(716) 555-0158' },
  { id: 'V109', name: 'Redwood Freight & Logistics', bankLast4: '4410', paymentTerms: 'Net 15', phoneOnFile: '(312) 555-0105' },
  { id: 'V110', name: 'Granite Safety Gear', bankLast4: '3388', paymentTerms: 'Net 30', phoneOnFile: '(607) 555-0148' },
  { id: 'V111', name: 'Juniper IT Services', bankLast4: '7120', paymentTerms: 'Net 30', phoneOnFile: '(646) 555-0193' },
]

type LineSpec = [item: string, description: string, qty: number, unit: string, unitPrice: number]

const po = (
  number: string,
  vendorId: string,
  buyer: string,
  requester: string,
  lines: LineSpec[],
  isService = false,
): PurchaseOrder => ({
  number,
  vendorId,
  buyer,
  requester,
  createdOn: '2026-11-0' + ((Number(number.slice(-2)) % 9) + 1),
  isService,
  lines: lines.map(([item, description, qty, unit, unitPrice], i): PoLine => ({
    line: (i + 1) * 10,
    item,
    description,
    qty,
    unit,
    unitPrice,
  })),
})

export const purchaseOrders: PurchaseOrder[] = [
  po('4500012301', 'V100', 'Priya Nair', 'Luis Ortega', [['FA-M1040', 'Hex bolt M10×40, box of 100', 20, 'BOX', 38.5], ['FA-NL10', 'Nylon lock nut M10, box of 100', 20, 'BOX', 14.2]]),
  po('4500012304', 'V101', 'Tom Becker', 'Luis Ortega', [['PK-181210', 'Corrugated box 18×12×10, bundle of 25', 40, 'BDL', 31.75], ['PK-SF18', 'Stretch film 18 in, roll', 24, 'ROL', 22.4]]),
  po('4500012308', 'V103', 'Tom Becker', 'Hannah Cho', [['OF-CP85', 'Copy paper 8.5×11, case', 30, 'CS', 46.99], ['OF-TN42', 'Toner cartridge TN-420', 6, 'EA', 129.0]]),
  po('4500012311', 'V104', 'Priya Nair', 'Hannah Cho', [['LB-NGM', 'Nitrile gloves M, box of 100', 50, 'BOX', 11.4], ['LB-PT200', 'Pipette tips 200 µL, rack', 10, 'RCK', 38.0]]),
  po('4500012315', 'V106', 'Marcus Lee', 'Luis Ortega', [['MW-LP6', 'Laser-cut plate 6 mm, steel', 25, 'EA', 64.0]]),
  po('4500012317', 'V107', 'Marcus Lee', 'Dana Whitfield', [['EL-HB150', 'LED high bay 150 W', 20, 'EA', 189.0]]),
  po('4500012320', 'V108', 'Marcus Lee', 'Hannah Cho', [['CH-IPA5', 'Isopropyl alcohol 99%, 5 gal', 10, 'PAL', 96.0]]),
  po('4500012322', 'V109', 'Priya Nair', 'Luis Ortega', [['SV-LTL', 'LTL freight, CHI–SYR lane, November', 1, 'LS', 1240.0]], true),
  po('4500012325', 'V110', 'Tom Becker', 'Dana Whitfield', [['SF-GL01', 'Safety glasses, clear', 200, 'EA', 4.25], ['SF-HV2', 'Hi-vis vest, class 2', 100, 'EA', 7.8]]),
  po('4500012327', 'V102', 'Marcus Lee', 'Luis Ortega', [['BR-6205', 'Bearing 6205-2RS', 80, 'EA', 6.8], ['BR-A42', 'V-belt A42', 30, 'EA', 12.9]]),
  po('4500012330', 'V100', 'Priya Nair', 'Luis Ortega', [['FA-FW10', 'Flat washer M10, box of 100', 40, 'BOX', 9.6]]),
  po('4500012333', 'V101', 'Tom Becker', 'Luis Ortega', [['PK-TP48', 'Packing tape 48 mm, case', 12, 'CS', 54.0]]),
  po('4500012336', 'V104', 'Priya Nair', 'Hannah Cho', [['LB-CT50', 'Centrifuge tubes 50 mL, case', 8, 'CS', 142.0]]),
  po('4500012339', 'V107', 'Marcus Lee', 'Dana Whitfield', [['EL-THHN12', 'THHN wire 12 AWG, 500 ft spool', 10, 'SPL', 118.0]]),
  po('4500012342', 'V108', 'Marcus Lee', 'Luis Ortega', [['CH-DG55', 'Industrial degreaser, 55 gal drum', 2, 'DRM', 780.0]]),
  po('4500012345', 'V111', 'Tom Becker', 'Sam Patel', [['IT-LT14', 'Laptop 14 in, standard config', 50, 'EA', 1290.0]]),
  // Exceptions
  po('4500012348', 'V107', 'Marcus Lee', 'Dana Whitfield', [['EL-THHN12', 'THHN wire 12 AWG, 500 ft spool', 12, 'SPL', 118.0], ['EL-HB150', 'LED high bay 150 W', 4, 'EA', 189.0]]),
  po('4500012351', 'V106', 'Marcus Lee', 'Luis Ortega', [['MW-BRK3', 'Steel mounting bracket, 3 in', 120, 'EA', 18.75]]),
  po('4500012354', 'V105', 'Priya Nair', 'Dana Whitfield', [['SV-JAN11', 'Janitorial service, November', 1, 'LS', 4850.0]], true),
  po('4500012357', 'V104', 'Priya Nair', 'Hannah Cho', [['LB-PT200', 'Pipette tips 200 µL, rack', 40, 'RCK', 38.0], ['LB-NGM', 'Nitrile gloves M, box of 100', 100, 'BOX', 11.4]]),
  po('4500012360', 'V110', 'Tom Becker', 'Dana Whitfield', [['SF-HH01', 'Hard hat, type I', 60, 'EA', 14.6], ['SF-HV2', 'Hi-vis vest, class 2', 42, 'EA', 7.8]]),
  po('4500012363', 'V108', 'Marcus Lee', 'Hannah Cho', [['CH-IPA5', 'Isopropyl alcohol 99%, 5 gal', 8, 'PAL', 96.0]]),
  po('4500012366', 'V101', 'Tom Becker', 'Luis Ortega', [['PK-181210', 'Corrugated box 18×12×10, bundle of 25', 100, 'BDL', 31.75], ['PK-SF18', 'Stretch film 18 in, roll', 10, 'ROL', 22.4]]),
  po('4500012369', 'V102', 'Marcus Lee', 'Luis Ortega', [['BR-6205', 'Bearing 6205-2RS', 150, 'EA', 6.8], ['BR-A42', 'V-belt A42', 40, 'EA', 12.9]]),
  // Open PO with a posted receipt and no invoice yet: the target of the live "read a new invoice" demo.
  po('4500012372', 'V100', 'Priya Nair', 'Luis Ortega', [['FA-M1040', 'Hex bolt M10×40, box of 100', 30, 'BOX', 38.5], ['FA-NL10', 'Nylon lock nut M10, box of 100', 30, 'BOX', 14.2]]),
]

/** Sample supplier email for the live demo: one price is off, so the agent should route it to review. */
export const SAMPLE_NEW_INVOICE = `From: billing@northwind-fasteners.example
Subject: Invoice NF-88501

NORTHWIND FASTENERS
INVOICE
Invoice No. NF-88501
Date: 2026-12-02
Your PO: 4500012372
Bill to: Lakeview Components Inc., Accounts Payable, Syracuse NY

  Hex bolt M10×40, box of 100        30 ×  39.95 = 1,198.50
  Nylon lock nut M10, box of 100     30 ×  14.20 =   426.00

Total due USD 1,624.50
Remit to: account ending 4821
Terms: Net 30`

/** Full receipt for every PO line unless listed in `partial` (poNumber → line → qty) or `missing`. */
const partial: Record<string, Record<number, number>> = { '4500012351': { 10: 100 } }
const missing = new Set(['4500012354'])

export const goodsReceipts: GoodsReceipt[] = purchaseOrders
  .filter(p => !missing.has(p.number))
  .map((p, i) => ({
    id: `GR-50008${String(100 + i)}`,
    poNumber: p.number,
    postedOn: '2026-11-2' + (i % 8 + 1),
    lines: p.lines.map(l => ({ poLine: l.line, qty: partial[p.number]?.[l.line] ?? l.qty })),
  }))

export const paidHistory: PaidInvoice[] = [
  { vendorId: 'V101', invoiceNumber: 'LP-20931', poNumber: '4500012366', total: 3399.0, paidOn: '2026-11-20' },
]

const sum = (lines: { qty: number; unitPrice: number }[], charges: { amount: number }[] = []) =>
  Math.round((lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) + charges.reduce((s, c) => s + c.amount, 0)) * 100) / 100

type InvoiceSpec = {
  id: string
  vendorId: string
  number: string
  poNumber: string | null
  channel: Channel
  receivedOn: string
  /** Line overrides keyed by PO line number: [qty, unitPrice]. Omitted lines bill exactly the PO. */
  lines?: Record<number, [number, number]>
  /** Which PO the lines come from when poNumber is missing on the document. */
  linesFrom?: string
  charges?: { label: string; amount: number }[]
  confidence?: number
  totalRead?: { value: number; confidence: number; source: string }
  remitTo?: string
}

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const invoice = (s: InvoiceSpec): Invoice => {
  const source = purchaseOrders.find(p => p.number === (s.poNumber ?? s.linesFrom))!
  const vendor = vendors.find(v => v.id === s.vendorId)!
  const conf = s.confidence ?? 0.98
  const lines = source.lines.map(l => {
    const [qty, unitPrice] = s.lines?.[l.line] ?? [l.qty, l.unitPrice]
    return { poLine: s.poNumber ? l.line : null, description: l.description, qty, unitPrice, confidence: conf }
  })
  const charges = s.charges ?? []
  const total = sum(lines, charges)
  return {
    id: s.id,
    vendorId: s.vendorId,
    receivedOn: s.receivedOn,
    channel: s.channel,
    fields: {
      invoiceNumber: { value: s.number, confidence: Math.max(conf, 0.95), source: `Invoice No. ${s.number}` },
      invoiceDate: { value: s.receivedOn, confidence: Math.max(conf, 0.95), source: `Date: ${s.receivedOn}` },
      poNumber: s.poNumber
        ? { value: s.poNumber, confidence: Math.max(conf, 0.95), source: `Your PO: ${s.poNumber}` }
        : { value: null, confidence: 0, source: 'No PO reference on the document' },
      total: s.totalRead ?? { value: total, confidence: conf, source: `Total due USD ${money(total)}` },
      remitToLast4: {
        value: s.remitTo ?? vendor.bankLast4,
        confidence: Math.max(conf, 0.95),
        source: `Remit to: account ending ${s.remitTo ?? vendor.bankLast4}`,
      },
    },
    lines,
    charges,
  }
}

export const invoices: Invoice[] = [
  invoice({ id: 'D-1001', vendorId: 'V100', number: 'NF-88412', poNumber: '4500012301', channel: 'EDI', receivedOn: '2026-11-30', confidence: 0.99 }),
  invoice({ id: 'D-1002', vendorId: 'V101', number: 'LP-21007', poNumber: '4500012304', channel: 'Email PDF', receivedOn: '2026-11-30', confidence: 0.96 }),
  invoice({ id: 'D-1003', vendorId: 'V103', number: 'CO-55190', poNumber: '4500012308', channel: 'Email PDF', receivedOn: '2026-11-30', confidence: 0.97, lines: { 20: [6, 130.55] } }),
  invoice({ id: 'D-1004', vendorId: 'V104', number: 'MLS-30218', poNumber: '4500012311', channel: 'Supplier portal', receivedOn: '2026-11-30', confidence: 0.99 }),
  invoice({ id: 'D-1005', vendorId: 'V106', number: 'AM-7741', poNumber: '4500012315', channel: 'EDI', receivedOn: '2026-11-30', confidence: 0.99 }),
  invoice({ id: 'D-1006', vendorId: 'V107', number: 'SED-118230', poNumber: '4500012317', channel: 'Email PDF', receivedOn: '2026-12-01', confidence: 0.95 }),
  invoice({ id: 'D-1007', vendorId: 'V108', number: 'BCC-4410', poNumber: '4500012320', channel: 'Email PDF', receivedOn: '2026-12-01', confidence: 0.94 }),
  invoice({ id: 'D-1008', vendorId: 'V109', number: 'RFL-90233', poNumber: '4500012322', channel: 'Supplier portal', receivedOn: '2026-12-01', confidence: 0.98 }),
  invoice({ id: 'D-1009', vendorId: 'V110', number: 'GSG-2290', poNumber: '4500012325', channel: 'EDI', receivedOn: '2026-12-01', confidence: 0.99 }),
  invoice({ id: 'D-1010', vendorId: 'V102', number: 'BIS-66120', poNumber: '4500012327', channel: 'EDI', receivedOn: '2026-12-01', confidence: 0.99 }),
  invoice({ id: 'D-1011', vendorId: 'V100', number: 'NF-88460', poNumber: '4500012330', channel: 'Email PDF', receivedOn: '2026-12-01', confidence: 0.96 }),
  invoice({ id: 'D-1012', vendorId: 'V101', number: 'LP-21015', poNumber: '4500012333', channel: 'Email PDF', receivedOn: '2026-12-02', confidence: 0.93 }),
  invoice({ id: 'D-1013', vendorId: 'V104', number: 'MLS-30240', poNumber: '4500012336', channel: 'Supplier portal', receivedOn: '2026-12-02', confidence: 0.98 }),
  invoice({ id: 'D-1014', vendorId: 'V107', number: 'SED-118301', poNumber: '4500012339', channel: 'EDI', receivedOn: '2026-12-02', confidence: 0.99 }),
  invoice({ id: 'D-1015', vendorId: 'V108', number: 'BCC-4432', poNumber: '4500012342', channel: 'Scanned paper', receivedOn: '2026-12-02', confidence: 0.87 }),
  invoice({ id: 'D-1016', vendorId: 'V111', number: 'JIT-2026-118', poNumber: '4500012345', channel: 'Supplier portal', receivedOn: '2026-12-02', confidence: 0.99 }),
  // Exceptions
  invoice({ id: 'D-1017', vendorId: 'V107', number: 'SED-118355', poNumber: '4500012348', channel: 'Email PDF', receivedOn: '2026-12-02', confidence: 0.96, lines: { 10: [12, 125.2] } }),
  invoice({ id: 'D-1018', vendorId: 'V106', number: 'AM-7790', poNumber: '4500012351', channel: 'EDI', receivedOn: '2026-12-02', confidence: 0.99 }),
  invoice({ id: 'D-1019', vendorId: 'V105', number: 'PFS-1130', poNumber: '4500012354', channel: 'Email PDF', receivedOn: '2026-11-30', confidence: 0.97 }),
  invoice({ id: 'D-1020', vendorId: 'V104', number: 'MLS-30251', poNumber: null, linesFrom: '4500012357', channel: 'Email PDF', receivedOn: '2026-12-01', confidence: 0.95 }),
  invoice({
    id: 'D-1021', vendorId: 'V110', number: 'GSG-2304', poNumber: '4500012360', channel: 'Scanned paper', receivedOn: '2026-12-01', confidence: 0.93,
    totalRead: { value: 1203.6, confidence: 0.58, source: 'TOTAL DUE  $1,2O3.6O  (smudged scan)' },
  }),
  invoice({ id: 'D-1022', vendorId: 'V108', number: 'BCC-4451', poNumber: '4500012363', channel: 'Email PDF', receivedOn: '2026-12-02', confidence: 0.96, charges: [{ label: 'Freight and hazmat handling', amount: 240 }] }),
  invoice({ id: 'D-1023', vendorId: 'V101', number: 'LP-20931-A', poNumber: '4500012366', channel: 'Email PDF', receivedOn: '2026-12-01', confidence: 0.97 }),
  invoice({ id: 'D-1024', vendorId: 'V102', number: 'BIS-66188', poNumber: '4500012369', channel: 'Email PDF', receivedOn: '2026-12-02', confidence: 0.97, remitTo: '0067' }),
]

export const vendorById = (id: string) => vendors.find(v => v.id === id)!
export const poByNumber = (n: string | null | undefined) => (n ? purchaseOrders.find(p => p.number === n) ?? null : null)
export const grFor = (poNumber: string) => goodsReceipts.find(g => g.poNumber === poNumber) ?? null

/** A plain-text rendering of the supplier document, as the extraction step would see it. */
export function documentText(inv: Invoice): string {
  const v = vendorById(inv.vendorId)
  const f = inv.fields
  const rows = inv.lines.map(l => `  ${l.description.padEnd(44)} ${String(l.qty).padStart(5)} × ${money(l.unitPrice).padStart(9)} = ${money(l.qty * l.unitPrice).padStart(10)}`)
  const charges = inv.charges.map(c => `  ${c.label.padEnd(60)} ${money(c.amount).padStart(10)}`)
  return [
    v.name.toUpperCase(),
    'INVOICE',
    f.invoiceNumber.source,
    f.invoiceDate.source,
    f.poNumber.value ? f.poNumber.source : '',
    'Bill to: Lakeview Components Inc., Accounts Payable, Syracuse NY',
    '',
    ...rows,
    ...charges,
    '',
    f.total.source,
    f.remitToLast4.source,
    `Terms: ${v.paymentTerms}`,
  ].filter(line => line !== '').join('\n')
}
