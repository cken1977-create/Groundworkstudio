import pages from '../../site/pages.json'

// Every page of the site, rendered ahead of time. Photos, fonts and the stylesheet are in public/.
const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' }

export async function GET(_request, { params }) {
  const { path = [] } = await params
  const key = path.join('/')
  const html = Object.prototype.hasOwnProperty.call(pages.pages, key) ? pages.pages[key] : null
  if (html === null) return new Response(pages.notFound, { status: 404, headers: HEADERS })
  return new Response(html, { headers: HEADERS })
}
