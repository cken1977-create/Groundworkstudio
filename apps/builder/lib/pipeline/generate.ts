import {
  AiError, GENERATE_MAX_RETRIES, GENERATE_MAX_TOKENS, GENERATE_TEMPERATURE, GENERATE_TIMEOUT_MS, GEN_PROMPT_VERSION,
  generateSystemPrompt, generateUserMessage, lintCopy, retryMessages, styleIssues, submitSiteTool,
  type ChatMessage, type ChatOptions, type ChatResult, type GenerateInput,
} from '@yakini/ai'
import { checkAgainstKit, kitRules, type KitDefinition, type TemplateContext } from '@yakini/kits'
import { siteDocContentJsonSchema, validateContent, type SiteDocContent } from '@yakini/site-schema'
import { applyStyleFallback, type StyleFallback } from './copy-fallback'
import { fixFields, type FieldFix } from './field-fix'
import { at, deleteAt, pathKey, sentences, setAt, templateAt } from './json-path'
import { stripInventedProof, type ProofRemoval } from './proof'
import { copyFieldIssues, sanitizeContent, type SanitizeContext, type SanitizeReport } from './sanitize'

/** What the pipeline needs from the AI layer. `null` means the call was not made (spend cap, not configured). */
export type GenerateChat = (opts: Omit<ChatOptions, 'apiKey' | 'model'>) => Promise<ChatResult | { skipped: 'token_cap' | 'usd_cap' | 'bad_usage' | 'not_configured' }>

export type GenerateOutcome = 'ok' | 'invalid' | 'timeout' | 'error' | 'skipped'

/**
 * Why a writer's answer was not used, as a stage and short rule codes ("too_big@pages.0.sections.1.props.headline").
 * Codes carry JSON paths and rule names only, never the writer's or the business's words, so they can be stored.
 */
export type RejectStage = 'no_tool_call' | 'structure' | 'kit_rules' | 'copy_rules' | 'injection' | 'style' | 'final_check' | 'timeout' | 'error' | 'skipped'
export type Rejection = { attempt: number; stage: RejectStage; rules: string[] }

export type GenerateResult = {
  outcome: GenerateOutcome
  content?: SiteDocContent
  report?: SanitizeReport
  attempts: number
  toolCalls: number
  usage: { inputTokens: number; outputTokens: number }
  latencyMs: number
  model: string | null
  promptVersion: string
  /** Last validation issues, kept for logs only (never shown to the prospect). */
  lastIssues: string[]
  /** D6: fields whose copy broke a style rule after every retry and fell back to the kit's copy (for logs). */
  styleFallbacks?: StyleFallback[]
  /** Every answer that was turned down, in order, with the rules it broke (for logs and ai_runs). */
  rejections: Rejection[]
  /** Fields repaired one by one instead of throwing the draft away (paths and rule codes only). */
  fieldFixes?: FieldFix[]
  /** Invented reviews, ratings, awards, staff or prices that were taken out (kinds and paths only). */
  proofRemoved?: ProofRemoval[]
}

const MAX_RULES = 20
const RULE_RE = /^[a-z0-9_-]{1,40}(@[A-Za-z0-9_.-]{1,120})?$/
/** A storable rule code: `<rule>@<path>`; anything that doesn't fit the safe shape is reduced to the rule. */
export function ruleCode(rule: string, path?: readonly (string | number)[] | string): string {
  const r = rule.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 40) || 'rule'
  const p = path === undefined ? '' : (typeof path === 'string' ? path : path.join('.')).replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 120)
  const code = p ? `${r}@${p}` : r
  return RULE_RE.test(code) ? code : r
}
const capRules = (rules: string[]) => [...new Set(rules)].slice(0, MAX_RULES)
/** Kit-rule messages start with a path ("pages.0.slug: ..."); keep the path, drop the words. */
const kitRuleCode = (issue: string) => ruleCode('kit', /^([A-Za-z0-9_.]+):/.exec(issue)?.[1])

/** What to store on ai_runs for a draft that fell back: the final stage and every rule that failed on the way. */
export function rejectionSummary(r: Pick<GenerateResult, 'rejections'>): { reason: RejectStage; rules: string[] } | null {
  const last = r.rejections.at(-1)
  if (!last) return null
  return { reason: last.stage, rules: capRules(r.rejections.flatMap((x) => x.rules)) }
}

const SERVER_KEYS = new Set(['brand', 'integrations', 'schemaVersion', 'style'])

let cachedSchema: Record<string, unknown> | null = null
const toolSchema = () => (cachedSchema ??= siteDocContentJsonSchema())

/**
 * Fill a kit template with the business's content (spec 8.4/8.5, 5.2 step 4e-f): one model call,
 * then up to 2 retries that send the problems back. Never throws.
 *
 * - Structural problems (wrong pages or sections, broken links, kit rules, no tool call) are sent
 *   back for a retry; if every try fails the caller falls back to the kit draft.
 * - Field problems (a headline too long, a stray key, a missing label) are repaired field by field
 *   right away, so one bad field no longer costs the whole draft.
 * - Copy rules (vendor names, misplaced accents) and style go back for a retry first; after the
 *   last try only the offending fields change. Text copied from injected instructions is never
 *   repaired: that answer is not used.
 * - Invented proof (reviews, ratings, awards, years, staff, prices not in the business's own
 *   words) is always taken out.
 * Every turned-down answer is recorded with its stage and rule codes (never the words).
 */
export async function generateContent(args: {
  kit: KitDefinition
  input: Omit<GenerateInput, 'kitRules' | 'kitTemplate'>
  sanitize: Omit<SanitizeContext, 'kit'>
  chat: GenerateChat
  /** Wall-clock deadline (ms since epoch). No retry starts once less than `minAttemptMs` is left. */
  deadline: number
  /** The owner's industry, so the starting template is the one they'll see on a fallback. */
  industry?: TemplateContext['industry']
  minAttemptMs?: number
  now?: () => number
}): Promise<GenerateResult> {
  const now = args.now ?? Date.now
  const started = now()
  const kitTemplate = args.kit.template({ name: args.sanitize.businessName, phone: args.input.businessFacts.phone, city: args.input.businessFacts.city, ...(args.industry ? { industry: args.industry } : {}) })
  const template = kitTemplate as SiteDocContent
  const messages: ChatMessage[] = [
    { role: 'system', content: generateSystemPrompt(args.kit.copyTone) },
    { role: 'user', content: generateUserMessage({ ...args.input, kitRules: kitRules(args.kit), kitTemplate }) },
  ]
  // What the business told us: the only place reviews, ratings, years or prices may come from.
  const sources = [args.input.siteText, JSON.stringify(args.input.businessFacts)].join('\n')
  const result: GenerateResult = {
    outcome: 'invalid', attempts: 0, toolCalls: 0, usage: { inputTokens: 0, outputTokens: 0 }, latencyMs: 0,
    model: null, promptVersion: GEN_PROMPT_VERSION, lastIssues: [], rejections: [],
  }
  const finish = (r: GenerateResult) => ({ ...r, latencyMs: now() - started })
  const reject = (stage: RejectStage, rules: string[]) => { result.rejections.push({ attempt: result.attempts, stage, rules: capRules(rules) }) }
  /** The last answer whose only problems were copy rules or style: used, with those fields changed, if no retry comes back clean. */
  let pending: { content: SiteDocContent; fixes: FieldFix[]; proof: ProofRemoval[] } | null = null
  let callFailed: 'timeout' | 'error' | null = null

  /** Server clean-up, then a final schema check (clean-up never makes content invalid, but check rather than trust it). */
  const accept = (content0: SiteDocContent, extra: { styleFallbacks: StyleFallback[]; fixes: FieldFix[]; proof: ProofRemoval[] }): GenerateResult | null => {
    const { content, report } = sanitizeContent(content0, { ...args.sanitize, kit: args.kit })
    const again = validateContent(content)
    if (!again.ok) {
      result.lastIssues = again.issues
      reject('final_check', again.issues.map((i) => ruleCode('final', /^([^:]+):/.exec(i)?.[1])))
      return null
    }
    return finish({
      ...result, outcome: 'ok', content: again.content, report, lastIssues: [],
      ...(extra.styleFallbacks.length ? { styleFallbacks: extra.styleFallbacks } : {}),
      ...(extra.fixes.length ? { fieldFixes: extra.fixes } : {}),
      ...(extra.proof.length ? { proofRemoved: extra.proof } : {}),
    })
  }
  /** Proof out, then repair whatever that left empty. Null if the result can't be made valid. */
  const withoutProof = (content: SiteDocContent): { content: SiteDocContent; proof: ProofRemoval[]; fixes: FieldFix[] } | null => {
    const stripped = stripInventedProof(content, sources, template)
    if (!stripped.removed.length) return { content, proof: [], fixes: [] }
    const fixed = fixFields(stripped.content, template)
    return fixed.ok ? { content: fixed.content, proof: stripped.removed, fixes: fixed.fixes } : null
  }

  for (let attempt = 0; attempt <= GENERATE_MAX_RETRIES; attempt++) {
    const left = args.deadline - now()
    if (attempt > 0 && left < (args.minAttemptMs ?? 20_000)) break
    result.attempts++
    let res: Awaited<ReturnType<GenerateChat>>
    try {
      res = await args.chat({
        messages,
        tools: [submitSiteTool(toolSchema())],
        toolChoice: 'required',
        temperature: GENERATE_TEMPERATURE,
        maxTokens: GENERATE_MAX_TOKENS,
        timeoutMs: Math.max(5_000, Math.min(GENERATE_TIMEOUT_MS, left)),
      })
    } catch (e) {
      const timeout = e instanceof AiError && e.code === 'timeout'
      reject(timeout ? 'timeout' : 'error', [ruleCode(timeout ? 'timeout' : 'model_error')])
      callFailed = timeout ? 'timeout' : 'error'
      break
    }
    if ('skipped' in res) {
      reject('skipped', [ruleCode(res.skipped)])
      return finish({ ...result, outcome: 'skipped', lastIssues: [res.skipped] })
    }
    result.model = res.model
    result.usage.inputTokens += res.usage.inputTokens
    result.usage.outputTokens += res.usage.outputTokens
    result.toolCalls += res.toolCalls.length

    const call = res.toolCalls.find((c) => c.name === 'submit_site')
    if (!call) {
      result.lastIssues = ['You must call submit_site with the complete site.']
      reject('no_tool_call', ['no_submit_site'])
      messages.push({ role: 'assistant', content: res.content ?? '' }, { role: 'user', content: result.lastIssues[0] })
      continue
    }
    // Brand, style, integrations and schemaVersion are the server's to set (spec 8.5). If the model sends
    // them anyway they are dropped here, unread, rather than costing a retry.
    const submitted = call.arguments && typeof call.arguments === 'object' && !Array.isArray(call.arguments)
      ? Object.fromEntries(Object.entries(call.arguments as Record<string, unknown>).filter(([k]) => !SERVER_KEYS.has(k)))
      : call.arguments

    // 1. Schema. Field problems are repaired now; structural ones go back to the writer.
    const v = validateContent(submitted)
    let content: SiteDocContent
    const fixes: FieldFix[] = []
    if (v.ok) content = v.content
    else {
      const fixed = fixFields(submitted, template)
      if (!fixed.ok) {
        result.lastIssues = v.issues
        reject('structure', fixed.structural.map((i) => ruleCode(i.code, i.path)))
        messages.push(...retryMessages(call, v.issues))
        continue
      }
      content = fixed.content
      fixes.push(...fixed.fixes)
    }

    // 2. Kit rules: the kit's pages and sections. Structural, so a retry.
    const kitIssues = checkAgainstKit(content, args.kit)
    if (kitIssues.length) {
      result.lastIssues = kitIssues
      reject('kit_rules', kitIssues.map(kitRuleCode))
      messages.push(...retryMessages(call, kitIssues))
      continue
    }

    // 3. Invented proof comes out every time (no retry needed: the rest of the answer is fine).
    const clean = withoutProof(content)
    if (!clean) {
      result.lastIssues = ['Remove reviews, ratings, awards, years in business, staff and prices that are not in BUSINESS_FACTS or the site text.']
      reject('final_check', ['proof_repair_failed'])
      messages.push(...retryMessages(call, result.lastIssues))
      continue
    }
    content = clean.content
    fixes.push(...clean.fixes)

    // 4. Copy rules and style go back for a retry; the answer is kept in case no retry is clean.
    const copy = copyFieldIssues(content)
    const style = copy.length ? [] : styleIssues(content)
    if (!copy.length && !style.length) {
      const done = accept(content, { styleFallbacks: [], fixes, proof: clean.proof })
      if (done) return done
      messages.push(...retryMessages(call, result.lastIssues))
      continue
    }
    const injected = copy.some((i) => i.rule === 'injection')
    if (copy.length) reject(injected ? 'injection' : 'copy_rules', copy.map((i) => ruleCode(i.rule, i.path)))
    else reject('style', style.map((i) => ruleCode(i.kind, i.path)))
    // An answer that repeats injected instructions is never used, even in part.
    pending = injected ? null : { content, fixes, proof: clean.proof }
    const issues = copy.length ? [...new Set(copy.map((i) => i.message))].slice(0, 20) : [...new Set(style.map((i) => i.message))].slice(0, 20)
    result.lastIssues = issues
    messages.push(...retryMessages(call, issues))
  }

  // Out of retries: the last answer whose only problems were copy rules or style keeps its words,
  // with just those fields changed (copy: the kit's words or the sentence dropped; style: the kit's copy).
  if (pending) {
    const copyFixed = fixCopyFields(pending.content, template)
    if (copyFixed) {
      const fixes = [...pending.fixes, ...copyFixed.fixes]
      const style = styleIssues(copyFixed.content)
      const styled = style.length ? applyStyleFallback(copyFixed.content, style, template) : { content: copyFixed.content, fallbacks: [] }
      if (styleIssues(styled.content).length === 0 && copyFieldIssues(styled.content).length === 0) {
        const done = accept(styled.content, { styleFallbacks: styled.fallbacks, fixes, proof: pending.proof })
        if (done) return done
      } else reject('style', styleIssues(styled.content).map((i) => ruleCode(i.kind, i.path)))
    } else reject('copy_rules', ['copy_repair_failed'])
  }
  return finish({ ...result, outcome: callFailed ?? 'invalid' })
}

/**
 * Copy-rule breaches fixed one field at a time (after the last retry only): misplaced accent
 * asterisks are removed; a vendor name takes the kit's words for that place, or its sentence is
 * dropped. Null if the result still breaks a rule or can't be made valid.
 */
export function fixCopyFields(content: SiteDocContent, template: SiteDocContent): { content: SiteDocContent; fixes: FieldFix[] } | null {
  const issues = copyFieldIssues(content)
  if (issues.some((i) => i.rule === 'injection')) return null
  const out = structuredClone(content) as unknown
  const fixes: FieldFix[] = []
  const seen = new Set<string>()
  // The business's own name never counts as a vendor name (a cafe called "React Coffee").
  const name = content.business.name.toLowerCase()
  const banned = (t: string) => lintCopy(t).some((h) => !name.includes(h.term.toLowerCase()))
  for (const issue of issues) {
    const key = `${issue.rule}:${pathKey(issue.path)}`
    if (seen.has(key)) continue
    seen.add(key)
    const text = at(out, issue.path)
    if (typeof text !== 'string') continue
    if (issue.rule === 'accent') {
      setAt(out, issue.path, text.replace(/\*([^*\n]+)\*/g, '$1'))
      fixes.push({ rule: 'accent', path: pathKey(issue.path), action: 'trim' })
      continue
    }
    const fromKit = templateAt(out, template, issue.path)
    if (typeof fromKit === 'string' && !banned(fromKit)) {
      setAt(out, issue.path, fromKit)
      fixes.push({ rule: 'banned_term', path: pathKey(issue.path), action: 'kit' })
      continue
    }
    const kept = sentences(text).filter((s) => !banned(s)).join(' ').trim()
    if (kept) setAt(out, issue.path, kept)
    else deleteAt(out, issue.path)
    fixes.push({ rule: 'banned_term', path: pathKey(issue.path), action: 'drop' })
  }
  const fixed = fixFields(out, template)
  if (!fixed.ok || copyFieldIssues(fixed.content).length) return null
  return { content: fixed.content, fixes: [...fixes, ...fixed.fixes] }
}
