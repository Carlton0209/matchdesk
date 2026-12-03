import type { AgentResult, CheckStatus, UserAction } from '../domain/types'

export type TagDesign = 'Neutral' | 'Information' | 'Positive' | 'Negative' | 'Critical'
export type ValueState = 'None' | 'Positive' | 'Critical' | 'Negative' | 'Information'

export type Row = { result: AgentResult; user?: UserAction }

export type Bucket = 'needs' | 'posted' | 'done'

export const bucketOf = (row: Row): Bucket =>
  row.user ? 'done' : row.result.decision === 'posted' ? 'posted' : 'needs'

/** Sort order inside "Needs you": safety blocks first, then exceptions, then approvals. */
export const urgency = (row: Row) =>
  row.user ? 4 : { blocked: 0, review: 1, ready: 2, posted: 3 }[row.result.decision]

export function statusOf(row: Row): { text: string; design: TagDesign } {
  if (row.user) {
    const map: Record<UserAction['kind'], { text: string; design: TagDesign }> = {
      posted: { text: 'Posted by you', design: 'Positive' },
      held: { text: 'On hold', design: 'Neutral' },
      sent: { text: 'Waiting on reply', design: 'Neutral' },
      rejected: { text: 'Rejected', design: 'Neutral' },
      undone: { text: 'Reversed', design: 'Neutral' },
      blocked_confirmed: { text: 'Kept blocked', design: 'Neutral' },
    }
    return map[row.user.kind]
  }
  switch (row.result.decision) {
    case 'posted': return { text: 'Posted by agent', design: 'Positive' }
    case 'ready': return { text: 'Ready for approval', design: 'Information' }
    case 'review': return { text: 'Needs review', design: 'Critical' }
    case 'blocked': return { text: 'Blocked', design: 'Negative' }
  }
}

export const confidenceState = (c: number): ValueState => (c >= 90 ? 'Positive' : c >= 75 ? 'Critical' : 'Negative')

export const checkIcon: Record<CheckStatus, { icon: string; state: ValueState; label: string }> = {
  pass: { icon: 'sys-enter-2', state: 'Positive', label: 'Passed' },
  warn: { icon: 'alert', state: 'Critical', label: 'Within tolerance' },
  fail: { icon: 'error', state: 'Negative', label: 'Needs a person' },
  block: { icon: 'locked', state: 'Negative', label: 'Blocked for safety' },
}
