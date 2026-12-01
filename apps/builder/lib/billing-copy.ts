/** Fixed messages for plan and publish pages (no free text in URLs). */
export const BILLING_RESULTS: Record<string, string> = {
  owner_only: 'Only the owner can do that.',
  has_plan: 'You already have a plan.',
  bad_plan: 'That plan isn’t available for this site.',
  slow_down: 'Please wait a few minutes and try again.',
  paypal_down: 'We couldn’t reach PayPal. Please try again in a minute.',
  not_ready: 'Plans aren’t set up yet. Please contact Yakini.',
  confirm_cancel: 'Tick the box to confirm, then press Cancel plan.',
  no_plan: 'There’s no plan to cancel.',
  canceled: 'Your plan is canceled. Your site stays live until the end of the month you paid for.',
  needs_plan: 'Choose a plan first. Search engines can find paid sites only.',
  indexing_on: 'Search engines can now find your site. It can take a few days to show up.',
  indexing_off: 'Search engines are asked not to list your site.',
  bad_input: 'Please try that again.',
  failed: 'That didn’t work. Please try again.',
}

/** Customer-facing past-due copy: name the failed payment, not PayPal, as the problem. */
export const PAST_DUE_LEAD = 'Your last payment didn’t go through'
export const PAST_DUE_PUBLISH = `${PAST_DUE_LEAD}. Your site is still live.`
export const PAST_DUE_PLAN = `${PAST_DUE_LEAD}. Your site is still live. Please update your payment in your PayPal account so it stays up.`
export const PAST_DUE_EMAIL = `${PAST_DUE_LEAD}. Your site stays live for now. Please update your payment in PayPal so it stays up.`

export const usd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`

export const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  past_due: 'Payment didn’t go through',
  canceled: 'Canceled',
  pending: 'Waiting for PayPal',
}
