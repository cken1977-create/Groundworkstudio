/** Types for scripts/ops-quality-run.mjs (design D6 operator-only Lighthouse + axe job). */
export function validateTarget(previewUrl: string, studioOrigin: string, reviewId: string, nonce: string): boolean
export function toResults(lhr: unknown, axe: unknown, now?: Date): {
  lighthouse: { performance: number | null; accessibility: number | null; bestPractices: number | null; seo: number | null; lcpMs: number | null; cls: number | null; tbtMs: number | null }
  axe: { violations: { id: string; impact: 'minor' | 'moderate' | 'serious' | 'critical' | null; nodes: number; help: string }[] }
  formFactor: 'mobile'
  ranAt: string
}
export function signed(body: unknown, secret: string, ts?: number): { raw: string; headers: Record<string, string> }
