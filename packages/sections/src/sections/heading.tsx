import { Children, cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { HeadTxt, siteMotion, type RenderContext } from '../context'

/**
 * The page's first content section carries the page's only h1; every other section uses h2.
 *
 * Design D5: on full motion, a section headline (never the first section's, the hero) is split into
 * word spans that reveal one after another (motion.css). The heading keeps all its text in this one
 * element, so screen readers read it as one line; words are never split into letters.
 */
export function Heading({ ctx, first, id, className, children }: { ctx?: RenderContext; first: boolean; id?: string; className?: string; children: ReactNode }) {
  const body = !first && ctx && siteMotion(ctx) === 'full' ? splitWords(children) : children
  return first
    ? <h1 id={id} className={className ?? 'ys-h2'}>{children}</h1>
    : <h2 id={id} className={className ?? 'ys-h2'}>{body}</h2>
}

/** Words (split on ordinary spaces; no-break spaces keep short words with the next) as <span class="ys-w" style="--i:n">. */
export function splitWords(children: ReactNode): ReactNode {
  let i = 0
  const walk = (node: ReactNode): ReactNode => {
    if (typeof node === 'string') {
      const parts = node.split(/( +)/)
      return parts.map((part, k) => (part === '' || /^ +$/.test(part) ? part : <span key={`w${i}-${k}`} className="ys-w" style={{ '--i': i++ } as CSSProperties}>{part}</span>))
    }
    if (Array.isArray(node)) return node.map((n, k) => <Frag key={k}>{walk(n)}</Frag>)
    if (isValidElement(node)) {
      const el = node as ReactElement<{ children?: ReactNode }>
      // An accented headline (*phrase*) is parsed before it is split, so the accent survives the word reveal.
      if (el.type === HeadTxt) return walk(HeadTxt(el.props as { children: string }))
      if (el.props.children === undefined) return el
      return cloneElement(el, undefined, Children.map(el.props.children, (c) => walk(c)))
    }
    return node
  }
  return walk(children)
}

function Frag({ children }: { children: ReactNode }) { return <>{children}</> }
