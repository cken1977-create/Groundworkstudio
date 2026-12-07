export function PageHero({ eyebrow, title, lead, bg }: { eyebrow: string; title: string; lead: string; bg?: string }) {
  const background = bg
    ? `linear-gradient(180deg, rgba(30,30,30,.55), rgba(30,30,30,.96)), url('${bg}') center / cover no-repeat`
    : 'radial-gradient(ellipse at top, rgba(228,170,72,.18), transparent 60%), #1E1E1E'
  return (
    <section style={{ padding: '88px 0 44px', background }}>
      <div className="pc-wrap">
        <div className="pc-eyebrow">{eyebrow}</div>
        <h1 style={{ fontSize: 'clamp(40px, 10vw, 80px)', letterSpacing: '.01em', lineHeight: 1.02, textTransform: 'uppercase' }}>{title}</h1>
        <p style={{ fontSize: 18, marginTop: 12, maxWidth: 620, lineHeight: 1.6 }}>{lead}</p>
      </div>
    </section>
  )
}
