import { useState } from 'react'
import { Bar, Button, Dialog, Label, MessageStrip, SegmentedButton, SegmentedButtonItem, StepInput, Text } from '@ui5/webcomponents-react'
import { DEFAULT_SETTINGS, money } from '../domain/engine'
import type { Settings } from '../domain/types'

type Props = {
  open: boolean
  settings: Settings
  /** How many of the invoices you haven't handled the agent would post under these settings. */
  preview: (s: Settings) => number
  pending: number
  onClose: () => void
  onApply: (s: Settings) => void
}

/** The parent re-keys this dialog on each open, so the draft always starts from the applied settings. */
export function SettingsDialog({ open, settings, preview, pending, onClose, onApply }: Props) {
  const [draft, setDraft] = useState(settings)
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setDraft(d => ({ ...d, [k]: v }))
  const now = preview(settings)
  const next = preview(draft)
  const delta = next - now

  return (
    <Dialog
      open={open}
      headerText="Agent settings"
      onClose={onClose}
      className="settings"
      footer={
        <Bar
          design="Footer"
          startContent={<Button design="Transparent" onClick={() => setDraft(DEFAULT_SETTINGS)}>Reset to defaults</Button>}
          endContent={<>
            <Button design="Emphasized" onClick={() => onApply(draft)}>Apply</Button>
            <Button design="Transparent" onClick={onClose}>Cancel</Button>
          </>}
        />
      }
    >
      <div className="settings-grid">
        <div className="setting setting-wide">
          <Label>How much the agent does on its own</Label>
          <SegmentedButton
            accessibleName="Autonomy"
            onSelectionChange={e => {
              const key = (e.detail.selectedItems[0] as unknown as HTMLElement | undefined)?.dataset.key
              if (key === 'suggest' || key === 'auto') set('autonomy', key)
            }}
          >
            <SegmentedButtonItem data-key="suggest" selected={draft.autonomy === 'suggest'}>Suggest only</SegmentedButtonItem>
            <SegmentedButtonItem data-key="auto" selected={draft.autonomy === 'auto'}>Post clean matches</SegmentedButtonItem>
          </SegmentedButton>
          <Text className="muted small">
            {draft.autonomy === 'suggest'
              ? 'The agent checks and proposes; a person posts every invoice.'
              : 'The agent posts only what clears every check and the limits below. Blocked and failed checks always come to you.'}
          </Text>
        </div>

        <Field label="Minimum confidence to auto-post (%)" hint="The agent's confidence is the weakest field it read.">
          <StepInput value={draft.confidenceThreshold} min={50} max={100} step={1} disabled={draft.autonomy === 'suggest'}
            accessibleName="Minimum confidence" onChange={e => set('confidenceThreshold', e.target.value)} />
        </Field>
        <Field label="Auto-post limit (USD)" hint="Larger invoices always need a person.">
          <StepInput value={draft.autoPostCap} min={0} max={250000} step={5000} disabled={draft.autonomy === 'suggest'}
            accessibleName="Auto-post limit" onChange={e => set('autoPostCap', e.target.value)} />
        </Field>
        <Field label="Price tolerance (%)" hint="Unit price may differ from the PO by this much.">
          <StepInput value={draft.priceTolerancePct} min={0} max={10} step={0.5} valuePrecision={1}
            accessibleName="Price tolerance" onChange={e => set('priceTolerancePct', e.target.value)} />
        </Field>
        <Field label="Quantity tolerance (%)" hint="Billed quantity may exceed the receipt by this much.">
          <StepInput value={draft.qtyTolerancePct} min={0} max={10} step={1}
            accessibleName="Quantity tolerance" onChange={e => set('qtyTolerancePct', e.target.value)} />
        </Field>
        <Field label="Charges not on the PO (USD)" hint="Freight or fees up to this amount pass without the buyer.">
          <StepInput value={draft.extraChargeCap} min={0} max={1000} step={25}
            accessibleName="Charges not on the PO" onChange={e => set('extraChargeCap', e.target.value)} />
        </Field>
      </div>

      <MessageStrip design={delta > 0 ? 'Critical' : 'Information'} hideCloseButton className="preview">
        With these settings the agent would post {next} of the {pending} invoices you haven't handled
        {delta === 0 ? ' — no change.' : delta > 0 ? `, ${delta} more than now. Check that you're comfortable with that.` : `, ${-delta} fewer than now.`}
        {' '}Bank changes and duplicates stay blocked at any setting. Limit now: {money(draft.autoPostCap)}.
      </MessageStrip>
    </Dialog>
  )
}

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="setting">
      <Label>{label}</Label>
      {children}
      <Text className="muted small">{hint}</Text>
    </div>
  )
}
