// Signed forms lock. A change is a new version; the signed copy stays as it was.

export type SignatureStamp = {
  slot: string
  typedName: string
  signedAt: string
  image?: string | null
}

export type VersionedForm<T = Record<string, unknown>> = {
  id: string
  version: number
  status: 'draft' | 'signed'
  answers: T
  restricted: T
  signatures: SignatureStamp[]
  signedAt: string | null
  supersedesId: string | null
}

export class FormLockedError extends Error {
  constructor() {
    super('This form is signed and locked. Start a new version to change it.')
    this.name = 'FormLockedError'
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function signForm<T>(
  form: VersionedForm<T>,
  requiredSlots: readonly string[],
  signature: SignatureStamp,
  allowedSlots: readonly string[] = requiredSlots,
): VersionedForm<T> {
  if (form.status === 'signed') throw new FormLockedError()
  const typedName = signature.typedName.trim()
  if (!allowedSlots.includes(signature.slot)) {
    throw new Error('That signature does not belong on this form.')
  }
  if (!typedName) throw new Error('Type the signer’s name.')
  if (!signature.image || !signature.image.startsWith('data:image/png;base64,')) {
    throw new Error('Draw a signature before signing.')
  }
  const signatures = [
    ...form.signatures.filter((row) => row.slot !== signature.slot),
    { ...signature, typedName, signedAt: signature.signedAt },
  ]
  const complete = requiredSlots.every((slot) =>
    signatures.some((row) => row.slot === slot && row.typedName.trim() && row.image),
  )
  return {
    ...form,
    signatures,
    status: complete ? 'signed' : 'draft',
    signedAt: complete ? signature.signedAt : null,
  }
}

export function reviseSignedForm<T>(form: VersionedForm<T>, newId: string): VersionedForm<T> {
  if (form.status !== 'signed') {
    throw new Error('Only a signed form starts a new version.')
  }
  return {
    id: newId,
    version: form.version + 1,
    status: 'draft',
    answers: clone(form.answers),
    restricted: clone(form.restricted),
    signatures: [],
    signedAt: null,
    supersedesId: form.id,
  }
}
