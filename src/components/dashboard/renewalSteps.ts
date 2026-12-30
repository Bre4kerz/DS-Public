// Stored values of the renewal process. Changing one would orphan existing records, so
// wording fixes go in RENEWAL_STEP_LABELS instead.
export const RENEWAL_PROCESS_STEPS = [
  'RFQ or Notification received',
  'Waiting for PQ',
  'Pending review',
  'Quotation sent',
  '1st reminder',
  '2nd reminder',
  'Approved, waiting for PO',
  'PO processed',
  'Waiting for renewal process',
]

const RENEWAL_STEP_LABELS: Record<string, string> = {
  'RFQ or Notification received': 'RFQ or notification received',
  'Waiting for PQ': 'Waiting for price quote (PQ)',
}

export const renewalStepLabel = (step: string) => RENEWAL_STEP_LABELS[step] ?? step
