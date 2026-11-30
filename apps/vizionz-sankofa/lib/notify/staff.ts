// Small adapter so routes can email staff about a saved intake row
// without handling provider details themselves.
import { sendIntakeNotification, type IntakeSource } from './intake-email'

type SavedRow = {
  id: string
  full_name: string
  email: string
  phone: string | null
  request_type: string
  details: string | null
}

export async function notifyStaffOfIntake(source: IntakeSource, row: SavedRow): Promise<boolean> {
  const result = await sendIntakeNotification({
    source,
    intakeId: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    request_type: row.request_type,
    details: row.details,
  })
  return result.sent
}
