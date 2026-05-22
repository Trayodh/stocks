// ─── News API — Google News RSS via server proxy ─────────────
// No API key required. Uses /news-proxy Vite middleware.

const PROXY = '/news-proxy'

// ── Sector → search queries ───────────────────────────────────
export const SECTOR_QUERIES = {
  'Market':             'NSE NIFTY 50 Sensex Indian stock market today',
  'Banking & Finance':  'NSE banking HDFC ICICI SBI Kotak bank India stocks',
  'IT':                 'NSE IT TCS Infosys Wipro HCL Tech India technology stocks',
  'Oil & Gas':          'NSE oil gas Reliance ONGC IOC petroleum India energy',
  'Auto':               'NSE automobile Maruti Tata Motors Mahindra India auto',
  'Pharma':             'NSE pharma Sun Pharma Dr Reddy Cipla Divis India drugs',
  'FMCG':               'NSE FMCG HUL ITC Nestle Britannia India consumer',
  'Metals':             'NSE metals steel Tata Steel SAIL Hindalco mining India',
  'Telecom':            'NSE telecom Bharti Airtel BSNL Jio India spectrum',
  'Real Estate':        'NSE real estate DLF Godrej Properties India housing',
  'Power':              'NSE power electricity NTPC Adani Green Tata Power India',
  'Cement':             'NSE cement UltraTech ACC Ambuja Shree India infrastructure',
}

// ── Sentiment keywords ────────────────────────────────────────
const POS_WORDS = [
  'surge', 'rally', 'gain', 'gains', 'beat', 'beats', 'record', 'profit', 'growth',
  'strong', 'jump', 'rise', 'rises', 'rose', 'high', 'buy', 'bullish', 'upgrade',
  'outperform', 'boost', 'soar', 'advance', 'recover', 'improve', 'up', 'positive',
  'breakout', 'momentum', 'opportunity', 'better', 'exceed', 'above', 'target',
]
const NEG_WORDS = [
  'fall', 'falls', 'fell', 'crash', 'drop', 'drops', 'decline', 'loss', 'losses',
  'weak', 'down', 'cut', 'cuts', 'miss', 'misses', 'concern', 'sell', 'bearish',
  'downgrade', 'underperform', 'risk', 'fear', 'slump', 'plunge', 'drop', 'below',
  'disappoints', 'recession', 'inflation', 'pressure', 'negative', 'warn', 'warning',
]

export function detectSentiment(text = '') {
  const lower = text.toLowerCase()
  const pos = POS_WORDS.filter(w => lower.includes(w)).length
  const neg = NEG_WORDS.filter(w => lower.includes(w)).length
  if (pos > neg + 1) return 'positive'
  if (neg > pos + 1) return 'negative'
  return 'neutral'
}

// ── Time ago formatter ────────────────────────────────────────
export function timeAgo(dateStr) {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  if (isNaN(then)) return ''
  const diff = Math.floor((now - then) / 1000)
  if (diff < 60) return `${diff}s ago`
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

// ── RSS parser (browser DOMParser) ───────────────────────────
function parseRSS(xmlText) {
  try {
    const parser = new DOMParser()
    const doc = parser.parseFromString(xmlText, 'application/xml')

    // Handle parse errors
    const parseErr = doc.querySelector('parsererror')
    if (parseErr) return []

    const items = [...doc.querySelectorAll('item')]
    return items.slice(0, 12).map(item => {
      const raw = item.querySelector('title')?.textContent ?? ''
      // Google News embeds source in title: "Headline - Source Name"
      const dashIdx = raw.lastIndexOf(' - ')
      const title  = dashIdx > 0 ? raw.slice(0, dashIdx).trim() : raw.trim()
      const source = dashIdx > 0 ? raw.slice(dashIdx + 3).trim() : 'News'

      const description = item.querySelector('description')?.textContent
        ?.replace(/<[^>]+>/g, '')
        ?.slice(0, 160) ?? ''

      const link    = item.querySelector('link')?.nextSibling?.textContent?.trim()
             || item.querySelector('link')?.textContent?.trim()
             || '#'

      const pubDate = item.querySelector('pubDate')?.textContent ?? ''

      const sentiment = detectSentiment(title + ' ' + description)

      return { title, source, description, link, pubDate, sentiment, id: link }
    }).filter(item => item.title)
  } catch {
    return []
  }
}

// ── Fetch a single RSS feed ────────────────────────────────────
async function fetchRSS(query) {
  const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`
  const proxyUrl = `${PROXY}?url=${encodeURIComponent(rssUrl)}`

  try {
    const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return []
    const xml = await res.text()
    return parseRSS(xml)
  } catch {
    return []
  }
}

// ── Fetch news for a specific sector ─────────────────────────
export async function fetchSectorNews(sector) {
  const query = SECTOR_QUERIES[sector] ?? `${sector} NSE India stock`
  return fetchRSS(query)
}

// ── Fetch news for a stock symbol ─────────────────────────────
export async function fetchStockNews(symbol) {
  const clean = symbol.replace('.NS', '').replace('.BO', '')
  const query = `${clean} NSE India stock`
  return fetchRSS(query)
}

// ── Fetch multiple sectors in parallel ───────────────────────
export async function fetchNewsForSectors(sectors = []) {
  const uniqueSectors = ['Market', ...new Set(sectors)].slice(0, 6) // max 6 queries
  const results = await Promise.all(
    uniqueSectors.map(async s => ({ sector: s, items: await fetchSectorNews(s) }))
  )
  // Flatten + deduplicate by title
  const seen = new Set()
  const all = []
  results.forEach(({ sector, items }) => {
    items.forEach(item => {
      if (!seen.has(item.title)) {
        seen.add(item.title)
        all.push({ ...item, sector })
      }
    })
  })
  return { bySection: results, all: all.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate)) }
}
