// Counts for the dashboard tile and the forms list.
// A draft with no signatures is still being filled. A draft that already has
// a signature is waiting on the remaining signers. Signed forms are neither.

export type QueueItem = {
  status: 'draft' | 'signed'
  filled: number
  required: number
}

export type QueueCounts = {
  draftsInProgress: number
  awaitingSignature: number
}

export function queueCounts(items: QueueItem[]): QueueCounts {
  let draftsInProgress = 0
  let awaitingSignature = 0
  for (const item of items) {
    if (item.status !== 'draft') continue
    if (item.filled > 0) awaitingSignature += 1
    else draftsInProgress += 1
  }
  return { draftsInProgress, awaitingSignature }
}

export function latestByCaseAndForm<T extends { caseId: string; formKey: string; version: number }>(rows: T[]): T[] {
  const kept = new Map<string, T>()
  for (const row of rows) {
    const key = `${row.caseId}:${row.formKey}`
    const previous = kept.get(key)
    if (!previous || row.version > previous.version) kept.set(key, row)
  }
  return [...kept.values()]
}
