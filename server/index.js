import express from 'express'
import https from 'node:https'
import zlib from 'node:zlib'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app  = express()
const PORT = process.env.PORT || 3000

// ─── Shared HTTP Helper ───────────────────────────────────────
function httpsGet(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers }, (res) => {
      const setCookies = [].concat(res.headers['set-cookie'] || [])
      const newCookies = {}
      for (const h of setCookies) {
        const [pair] = h.split(';')
        const idx = pair.indexOf('=')
        if (idx > 0) newCookies[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim()
      }
      const chunks = []
      const encoding = res.headers['content-encoding']
      const stream = encoding === 'gzip' ? res.pipe(zlib.createGunzip())
                   : encoding === 'br'   ? res.pipe(zlib.createBrotliDecompress())
                   : res
      stream.on('data', c => chunks.push(c))
      stream.on('end', () => resolve({
        body: Buffer.concat(chunks).toString('utf8'),
        cookies: newCookies,
        status: res.statusCode,
      }))
      stream.on('error', reject)
    })
    req.on('error', reject)
    req.setTimeout(12000, () => { req.destroy(); reject(new Error('Timeout')) })
    req.end()
  })
}

function cookieStr(cookies) {
  return Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ')
}

function json502(res, msg) {
  res.status(502).json({ error: msg })
}

// ─── NSE Session Manager ──────────────────────────────────────
const nse = { cookies: {}, lastRefresh: 0, refreshing: null }
const NSE_H = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Referer': 'https://www.nseindia.com/',
  'Origin': 'https://www.nseindia.com',
  'Connection': 'keep-alive',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'same-origin',
}

async function refreshNSE() {
  if (nse.refreshing) return nse.refreshing
  nse.lastRefresh = Date.now()
  nse.refreshing = (async () => {
    try {
      console.log('[NSE] Refreshing session…')
      const home = await httpsGet('https://www.nseindia.com', {
        ...NSE_H, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      })
      Object.assign(nse.cookies, home.cookies)
      const api = await httpsGet('https://www.nseindia.com/api/marketStatus', {
        ...NSE_H, Cookie: cookieStr(nse.cookies),
      })
      Object.assign(nse.cookies, api.cookies)
      nse.lastRefresh = Date.now()
      console.log('[NSE] Session ready. Cookies:', Object.keys(nse.cookies).join(', '))
    } catch (e) {
      console.warn('[NSE] Refresh failed:', e.message)
      nse.lastRefresh = 0
    } finally { nse.refreshing = null }
  })()
  return nse.refreshing
}

async function ensureNSE() {
  if (Date.now() - nse.lastRefresh > 5 * 60 * 1000 || !Object.keys(nse.cookies).length)
    await refreshNSE()
}

// ─── NSE Proxy ────────────────────────────────────────────────
app.use('/nse-api', async (req, res) => {
  try {
    await ensureNSE()
    const url    = `https://www.nseindia.com/api${req.url}`
    const result = await httpsGet(url, { ...NSE_H, Cookie: cookieStr(nse.cookies) })
    Object.assign(nse.cookies, result.cookies)

    // Detect session expiry (HTML response)
    if (result.body.trim().startsWith('<!DOCTYPE') || result.body.trim().startsWith('<html')) {
      nse.lastRefresh = 0
      await ensureNSE()
      const retry = await httpsGet(url, { ...NSE_H, Cookie: cookieStr(nse.cookies) })
      Object.assign(nse.cookies, retry.cookies)
      return res.type('json').send(retry.body)
    }

    res.type('json').send(result.body)
  } catch (e) {
    console.error('[NSE]', e.message)
    json502(res, e.message)
  }
})

// ─── Yahoo Finance Proxy ──────────────────────────────────────
const yfCache = new Map()
const YF_TTL  = 30 * 1000 // 30 s

app.use('/yf-api', async (req, res) => {
  const key    = req.url
  const cached = yfCache.get(key)
  if (cached && Date.now() - cached.ts < YF_TTL) {
    return res.type('json').send(cached.body)
  }
  try {
    const url    = `https://query1.finance.yahoo.com${req.url}`
    const result = await httpsGet(url, {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept': 'application/json, */*',
      'Accept-Encoding': 'gzip, deflate, br',
      'Origin': 'https://finance.yahoo.com',
      'Referer': 'https://finance.yahoo.com/',
    })
    yfCache.set(key, { body: result.body, ts: Date.now() })
    res.type('json').send(result.body)
  } catch (e) {
    console.error('[YF]', e.message)
    json502(res, e.message)
  }
})

// ─── News RSS Proxy ───────────────────────────────────────────
const newsCache = new Map()
const NEWS_TTL  = 3 * 60 * 1000 // 3 min

app.use('/news-proxy', async (req, res) => {
  const params    = new URLSearchParams(req.url.replace(/^\/?\?/, '').replace(/^\//, ''))
  const targetUrl = params.get('url')
  if (!targetUrl) return res.status(400).json({ error: 'Missing url param' })

  const cached = newsCache.get(targetUrl)
  if (cached && Date.now() - cached.ts < NEWS_TTL) {
    return res.type('xml').send(cached.body)
  }
  try {
    const result = await httpsGet(targetUrl, {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept': 'application/rss+xml, application/xml, text/xml, */*',
      'Accept-Encoding': 'gzip, deflate, br',
    })
    newsCache.set(targetUrl, { body: result.body, ts: Date.now() })
    res.type('xml').send(result.body)
  } catch (e) {
    console.error('[News]', e.message)
    json502(res, e.message)
  }
})

// ─── Serve Built React Frontend ───────────────────────────────
const DIST = path.join(__dirname, '../dist')
app.use(express.static(DIST))
app.get('*', (_req, res) => res.sendFile(path.join(DIST, 'index.html')))

// ─── Start ────────────────────────────────────────────────────
app.listen(PORT, () => console.log(`✅  Server running on http://localhost:${PORT}`))
