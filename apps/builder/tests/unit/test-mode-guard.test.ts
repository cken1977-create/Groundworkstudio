import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * The test-mode stand-ins (model, websites, store) can never be reached in production (D6): test
 * mode needs BUILDER_TEST_MODE=1 and is refused whenever Vercel variables are present, and only the
 * runtime picks the stand-ins.
 */
vi.mock('server-only', () => ({}))
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })

describe('test mode is refused in production', () => {
  for (const vercel of [{ VERCEL: '1' }, { VERCEL_ENV: 'production' }, { VERCEL_ENV: 'preview' }]) {
    it(`BUILDER_TEST_MODE=1 with ${Object.keys(vercel)[0]}=${Object.values(vercel)[0]}: real runtime, never the stand-in model`, async () => {
      vi.stubEnv('BUILDER_TEST_MODE', '1')
      for (const [k, v] of Object.entries(vercel)) vi.stubEnv(k, v)
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-key')
      vi.stubEnv('DRAFT_TOKEN_PEPPER', 'p'.repeat(32))
      vi.stubEnv('IP_HASH_PEPPER', 'q'.repeat(32))
      const { getRuntime, isTestMode } = await import('@/lib/server/runtime')
      const { mockChat, mockGenerateChat } = await import('@/lib/pipeline/test-mode')
      expect(isTestMode()).toBe(false)
      const rt = getRuntime()
      expect(rt.testMode).toBe(false)
      expect(rt.chat).not.toBe(mockChat)
      expect(rt.chat).not.toBe(mockGenerateChat)
    })
  }
  it('without BUILDER_TEST_MODE there is no test mode either', async () => {
    vi.stubEnv('BUILDER_TEST_MODE', '')
    const { isTestMode } = await import('@/lib/server/runtime')
    expect(isTestMode()).toBe(false)
  })
})

describe('only the runtime (and tests) can pick the stand-ins', () => {
  it('no app or library code imports the stand-in model except lib/server/runtime.ts', () => {
    const root = join(__dirname, '..', '..')
    const files: string[] = []
    const walk = (d: string) => { for (const n of readdirSync(d)) { if (['node_modules', '.next', 'tests', '.site-renderer', 'public'].includes(n)) continue; const f = join(d, n); if (statSync(f).isDirectory()) walk(f); else if (/\.(ts|tsx)$/.test(n)) files.push(f) } }
    for (const d of ['app', 'lib', 'components']) walk(join(root, d))
    const importers = files.filter((f) => /from '@\/lib\/pipeline\/test-mode'|from '\.\/test-mode'/.test(readFileSync(f, 'utf8')) && /\bmock(Chat|GenerateChat|EditChat|HelperChat)\b/.test(readFileSync(f, 'utf8'))).map((f) => relative(root, f)).sort()
    expect(importers).toEqual(['lib/server/runtime.ts'])
  })
})
