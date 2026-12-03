# MatchDesk

An accounts-payable agent prototype. It clears the routine supplier invoices on its own and hands every exception to a person, with the evidence, a confidence signal, a drafted next step and a way back.

Built with React, TypeScript and SAP's open-source [UI5 Web Components](https://github.com/SAP/ui5-webcomponents-react) (Horizon theme). A local service uses Claude to read invoice documents into structured fields. All companies, people and amounts are fictional.

**[Live demo](https://carlton0209.github.io/matchdesk/)**: try the [bank-change block](https://carlton0209.github.io/matchdesk/?invoice=D-1024), the [smudged scan](https://carlton0209.github.io/matchdesk/?invoice=D-1021) or the [price variance](https://carlton0209.github.io/matchdesk/?invoice=D-1017). The demo has no reading service, so “Read a new invoice” shows rule-only mode.

![Worklist: 14 invoices posted by the agent, 10 waiting for a person, blocked items first](docs/worklist.png)

## The problem

An AP specialist's week is mostly three-way matching: does the invoice agree with the purchase order and the goods receipt? Most invoices match and only need a click. The rest are the work: a price that drifted, a partial delivery, a missing PO number, a smudged scan, a duplicate, a changed bank account. The clicks crowd out the exceptions.

Automating the clicks is easy. The design problem is the boundary: what the agent may do alone, how a person can see why it did it, and how they take it back.

## Design principles

1. **The agent does the routine work; people keep oversight.** In "Post clean matches" mode the agent posts only invoices that clear every check *and* the person's own limits (confidence threshold, amount cap). Everything else waits in "Needs you", sorted by risk.
2. **Some things are never automatic.** A changed bank account or a likely duplicate blocks the invoice at any setting, and posting is switched off until a person clears it. The bank-change proposal tells the clerk to call the number in the vendor master, not one printed on the invoice.
3. **Show the evidence, not just the verdict.** Every invoice lists the checks it passed and failed in plain language, a line-by-line PO / receipt / invoice comparison, and what the agent read, with each field's confidence and the source text.
4. **Confidence means something specific.** It is the weakest field the agent read, minus a little for each variance it tolerated, and capped at 72% when the agent found the PO itself. Fields read below 85% always go to a person.
5. **Every action has a way back.** Agent postings can be undone until the payment run; human decisions can be reopened. Undoing an agent posting counts as an override and feeds the weekly tuning review.
6. **Corrections re-run the agent.** When a person confirms a smudged total or picks the suggested PO, the agent re-checks immediately with the confirmed value and says what changed.
7. **Drafts, not sends.** For exceptions the agent drafts the email to the supplier, buyer or requester. Nothing is sent until the person presses send.
8. **Degrade, don't fail.** If the reading service is down (or the app runs as a static site), MatchDesk switches to rule-only mode and says what happens to the invoice instead of erroring.

![A blocked invoice: the bank account changed, posting is off, and the agent drafts a verification request](docs/detail-blocked.png)

## What's in the demo week

24 invoices: 16 clean matches and one of each exception an AP team sees regularly.

| Situation | What the agent does |
|---|---|
| Clean match, within limits | Posts it; undo available until the payment run |
| Unit price +1.2%, inside a 2% tolerance | Posts it, notes the variance, lowers confidence by 3 points |
| Clean match but $64,500, over the $25,000 limit | Leaves it for approval |
| Scanned invoice read at 87%, under the 90% threshold | Leaves it for approval |
| Unit price +6.1% over the PO | Proposes a credit-memo request and drafts it ($86.40) |
| Billed 120, received 100 | Proposes a hold that re-checks when the next receipt posts |
| Service with no confirmation | Drafts a confirmation request to the requester |
| No PO number on the invoice | Suggests the one open PO with the same items and amounts |
| Smudged total on a scan | Asks a person to confirm, noting that the lines add up to the likely reading |
| $240 freight not on the PO | Asks the buyer to approve |
| Same amount and PO as an invoice paid Nov 20 | Blocks as a duplicate, drafts the rejection |
| Remit-to bank account differs from the vendor master | Blocks, asks for phone verification |

**Agent settings** let the person choose suggest-only or auto-post, and set the confidence threshold, amount cap and tolerances. A live preview shows how many invoices the agent *would* post under the new settings before they're applied.

**Read a new invoice** sends pasted document text to the local reading service; the agent then matches the result like any other invoice. The sample bills one item 3.8% over the PO, so it should land in review.

## Done state and metrics

The header tracks the numbers a team would use to decide whether to give the agent more autonomy:

- **Touchless rate**: share of invoices the agent posted. The demo week sits at 58% against a 70% target.
- **Overrides**: how often a person chose something other than the agent's proposal, including undone postings. A rising override rate is the signal to tighten settings or fix a rule.
- **Blocked for safety**: should never reach zero by loosening settings; only a person clears these.

A release would count as done when, on a replayed month of real invoices: touchless rate ≥ 70%, zero wrong auto-posts, override rate ≤ 5%, and every blocked case is explained in the clerk's own words in usability testing.

## How it's built

```
src/domain/engine.ts      deterministic matching and decision logic (no model calls)
src/domain/data.ts        the fictional week: vendors, POs, receipts, invoices, payment history
src/components/           worklist, invoice detail, settings and reader dialogs (UI5 Web Components)
src/api/extract.ts        client for the reading service, and mapping to the invoice model
server/agent-server.ts    POST /api/extract: Claude reads a document into fields with confidence
```

The split is deliberate. **The language model only reads and drafts; it never decides to pay.** Decisions come from a pure function of the documents and the person's settings, so the "why" shown on screen is exactly the logic that ran, and the same inputs always give the same answer.

The reading service calls Claude (`claude-opus-5-5`, low effort) with a JSON-schema structured output: each field comes back with a value, a calibrated confidence and the exact source text. The output is validated with zod before the agent sees it. The prompt treats the document as data and tells the model never to infer a missing PO number or bank account. Server-side refusal fallback is enabled, and logs record timing only, never invoice contents.

## Run it

```bash
npm install
npm run dev          # http://localhost:5180 — works without the reading service
npm test             # 20 tests: engine decisions, corrections, settings, reader mapping
npm run typecheck    # app and server
```

To try live reading, start the service in a second terminal. It needs `ANTHROPIC_API_KEY` or an `ant auth login` profile:

```bash
npm run server       # http://localhost:8787, proxied at /api by the dev server
```

Static build for GitHub Pages (live reading falls back to rule-only mode there):

```bash
BASE=/matchdesk/ npm run build   # in Git Bash on Windows, prefix MSYS_NO_PATHCONV=1
```

## Status and limits

- Deployed: the static demo builds and publishes from `main` through GitHub Actions (tests run first).
- Verified: engine and reader-mapping tests (20 passing), type checks for app and server, production build, and the main flows in a browser (worklist, detail, smudged-total correction, settings preview, offline fallback, phone width).
- Not yet run: the live reading service against the Claude API. The code type-checks against the SDK, and its output path is covered by tests with a hand-written reader result.
- Not tested with real AP staff. The scenarios come from common three-way-match exceptions, not from user research.
- Fictional data in memory; nothing persists across reloads. No authentication, no ERP integration.
- The main bundle is about 340 kB gzipped because the UI5 component barrel registers every element.
