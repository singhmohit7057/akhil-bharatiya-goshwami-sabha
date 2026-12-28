// Run before build: node scripts/generate-sitemap.mjs
// Uses plain fetch (no Supabase client) to avoid WebSocket issues on Node <22

import { writeFileSync, readFileSync, existsSync } from 'fs'

function loadEnv(file) {
  if (!existsSync(file)) return
  readFileSync(file, 'utf-8').split('\n').forEach(line => {
    const [key, ...rest] = line.split('=')
    if (key && rest.length && !key.startsWith('#')) {
      process.env[key.trim()] = rest.join('=').trim().replace(/^["']|["']$/g, '')
    }
  })
}
loadEnv('.env.local')
loadEnv('.env')

const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env')
  process.exit(1)
}

async function query(table, select, filters = '') {
  try {
    const url = `${supabaseUrl}/rest/v1/${table}?select=${select}${filters}`
    const res = await fetch(url, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    })
    if (!res.ok) return []
    return res.json()
  } catch {
    return []
  }
}

const BASE = 'https://akhilbharatiyagoswami.com'
const TODAY = new Date().toISOString().split('T')[0]

const staticRoutes = [
  // Frequently updated — use today's date on each build
  { path: '/',                 changefreq: 'weekly',  priority: '1.0', lastmod: TODAY },
  { path: '/about',            changefreq: 'monthly', priority: '0.8', lastmod: TODAY },
  { path: '/events',           changefreq: 'weekly',  priority: '0.8', lastmod: TODAY },
  { path: '/businesses',       changefreq: 'weekly',  priority: '0.7', lastmod: TODAY },
  { path: '/matrimonial',      changefreq: 'weekly',  priority: '0.7', lastmod: TODAY },
  { path: '/members',          changefreq: 'weekly',  priority: '0.7', lastmod: TODAY },
  { path: '/gallery',          changefreq: 'weekly',  priority: '0.7', lastmod: TODAY },
  { path: '/articles',         changefreq: 'weekly',  priority: '0.7', lastmod: TODAY },
  { path: '/live-darshan',     changefreq: 'weekly',  priority: '0.7', lastmod: TODAY },
  { path: '/souvenirs',        changefreq: 'monthly', priority: '0.6', lastmod: TODAY },
  { path: '/donate',           changefreq: 'monthly', priority: '0.8', lastmod: TODAY },
  { path: '/contact',          changefreq: 'monthly', priority: '0.7', lastmod: TODAY },
  { path: '/verify',           changefreq: 'monthly', priority: '0.5', lastmod: TODAY },
  // Rarely changed — fixed dates, update manually when content changes
  { path: '/privacy-policy',   changefreq: 'yearly',  priority: '0.3', lastmod: '2026-09-01' },
  { path: '/terms-of-service', changefreq: 'yearly',  priority: '0.3', lastmod: '2026-09-01' },
  { path: '/cookie-policy',    changefreq: 'yearly',  priority: '0.3', lastmod: '2026-09-01' },
]

function urlEntry({ loc, lastmod, changefreq, priority }) {
  return `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`
}

const entries = staticRoutes.map(r => urlEntry({
  loc: `${BASE}${r.path}`,
  lastmod: r.lastmod,
  changefreq: r.changefreq,
  priority: r.priority,
}))

// Use slug for SEO-friendly URLs; fall back to id if slug is missing
const events = await query('events', 'id,slug,updated_at', '&is_published=eq.true')
for (const e of events) {
  entries.push(urlEntry({
    loc: `${BASE}/events/${e.slug || e.id}`,
    lastmod: e.updated_at ? e.updated_at.split('T')[0] : TODAY,
    changefreq: 'monthly',
    priority: '0.6',
  }))
}

// Articles with slug-based URLs
const articles = await query('articles', 'id,slug,updated_at,created_at', '&is_published=eq.true')
for (const a of articles) {
  entries.push(urlEntry({
    loc: `${BASE}/articles/${a.slug || a.id}`,
    lastmod: (a.updated_at || a.created_at)?.split('T')[0] || TODAY,
    changefreq: 'monthly',
    priority: '0.6',
  }))
}

const profiles = await query('matrimonial_profiles', 'id,updated_at', '&is_visible=eq.true')
for (const p of profiles) {
  entries.push(urlEntry({
    loc: `${BASE}/matrimonial/${p.id}`,
    lastmod: p.updated_at ? p.updated_at.split('T')[0] : TODAY,
    changefreq: 'monthly',
    priority: '0.5',
  }))
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`

writeFileSync('public/sitemap.xml', xml)
console.log(`✓ Sitemap generated: ${staticRoutes.length} static + ${events.length} events + ${articles.length} articles + ${profiles.length} matrimonial profiles`)
