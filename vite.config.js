import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import https from 'node:https'
import zlib from 'node:zlib'

// ─── Shared HTTP Helper ───────────────────────────────────────
function httpsGet(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers }, (res) => {
      const setCookies = [].concat(res.headers['set-cookie'] || [])
      const newCookies = {}
      for (const header of setCookies) {
        const [pair] = header.split(';')
        const idx = pair.indexOf('=')
        if (idx > 0) newCookies[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim()
      }
      const chunks = []
      const stream = res.headers['content-encoding'] === 'gzip'
        ? res.pipe(zlib.createGunzip())
        : res.headers['content-encoding'] === 'br'
          ? res.pipe(zlib.createBrotliDecompress())
          : res
      stream.on('data', c => chunks.push(c))
      stream.on('end', () => resolve({
        body: Buffer.concat(chunks).toString('utf8'),
        cookies: newCookies,
        status: res.statusCode,
        headers: res.headers,
      }))
      stream.on('error', reject)
    })
    req.on('error', reject)
    req.setTimeout(10000, () => { req.destroy(); reject(new Error('Timeout')) })
    req.end()
  })
}

function cookieString(cookies) {
  return Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ')
}

// ─── NSE Session Manager ──────────────────────────────────────
const nseSession = { cookies: {}, lastRefresh: 0, refreshing: null }
const NSE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Referer': 'https://www.nseindia.com/',
  'Origin': 'https://www.nseindia.com',
  'Connection': 'keep-alive',
  'sec-ch-ua': '"Chromium";v="124", "Google Chrome";v="124"',
  'sec-ch-ua-mobile': '?0',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'same-origin',
}

async function refreshSession() {
  if (nseSession.refreshing) return nseSession.refreshing
  nseSession.lastRefresh = Date.now()
  nseSession.refreshing = (async () => {
    try {
      console.log('[NSE] Refreshing session...')
      const home = await httpsGet('https://www.nseindia.com', {
        ...NSE_HEADERS,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      })
      Object.assign(nseSession.cookies, home.cookies)
      const api = await httpsGet('https://www.nseindia.com/api/marketStatus', {
        ...NSE_HEADERS, 'Cookie': cookieString(nseSession.cookies),
      })
      Object.assign(nseSession.cookies, api.cookies)
      nseSession.lastRefresh = Date.now()
      console.log('[NSE] Session refreshed. Cookies:', Object.keys(nseSession.cookies).join(', '))
    } catch (e) {
      console.warn('[NSE] Session refresh failed:', e.message)
      nseSession.lastRefresh = 0
    } finally { nseSession.refreshing = null }
  })()
  return nseSession.refreshing
}

async function ensureSession() {
  const age = Date.now() - nseSession.lastRefresh
  if (age > 5 * 60 * 1000 || Object.keys(nseSession.cookies).length === 0) await refreshSession()
}

// ─── NSE Proxy Plugin ─────────────────────────────────────────
function nseProxyPlugin() {
  return {
    name: 'nse-india-proxy',
    configureServer(server) {
      server.middlewares.use('/nse-api', async (req, res) => {
        const apiPath = req.url || '/'
        try {
          await ensureSession()
          const url = `https://www.nseindia.com/api${apiPath}`
          const result = await httpsGet(url, { ...NSE_HEADERS, 'Cookie': cookieString(nseSession.cookies) })
          Object.assign(nseSession.cookies, result.cookies)
          if (result.body.trim().startsWith('<!DOCTYPE') || result.body.trim().startsWith('<html')) {
            nseSession.lastRefresh = 0
            await ensureSession()
            const retry = await httpsGet(url, { ...NSE_HEADERS, 'Cookie': cookieString(nseSession.cookies) })
            Object.assign(nseSession.cookies, retry.cookies)
            res.setHeader('Content-Type', 'application/json')
            res.setHeader('Access-Control-Allow-Origin', '*')
            res.end(retry.body)
            return
          }
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.statusCode = 200
          res.end(result.body)
        } catch (e) {
          console.error('[NSE] Proxy error:', e.message)
          res.statusCode = 502
          res.end(JSON.stringify({ error: e.message }))
        }
      })
    }
  }
}

// ─── Yahoo Finance Proxy Plugin ───────────────────────────────
// Routes /yf-api/* → query1.finance.yahoo.com server-side.
// No CORS, no external proxies — runs at full speed.
const yfCache = new Map()
const YF_CACHE_TTL = 30 * 1000 // 30s

function yfProxyPlugin() {
  return {
    name: 'yahoo-finance-proxy',
    configureServer(server) {
      server.middlewares.use('/yf-api', async (req, res) => {
        const path = req.url || '/'
        const cached = yfCache.get(path)
        if (cached && Date.now() - cached.ts < YF_CACHE_TTL) {
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('X-Cache', 'HIT')
          res.end(cached.body)
          return
        }
        try {
          const url = `https://query1.finance.yahoo.com${path}`
          const result = await httpsGet(url, {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br',
            'Origin': 'https://finance.yahoo.com',
            'Referer': 'https://finance.yahoo.com/',
          })
          yfCache.set(path, { body: result.body, ts: Date.now() })
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.statusCode = 200
          res.end(result.body)
        } catch (e) {
          console.error('[YF] Proxy error:', e.message)
          res.statusCode = 502
          res.end(JSON.stringify({ error: e.message }))
        }
      })
    }
  }
}

// ─── News RSS Proxy Plugin ────────────────────────────────────
const newsCache = new Map()
const NEWS_CACHE_TTL = 3 * 60 * 1000 // 3 min

function newsProxyPlugin() {
  return {
    name: 'news-rss-proxy',
    configureServer(server) {
      server.middlewares.use('/news-proxy', async (req, res) => {
        const params = new URLSearchParams(req.url.replace(/^\/\?/, '').replace(/^\//, ''))
        const targetUrl = params.get('url')
        if (!targetUrl) { res.statusCode = 400; res.end(JSON.stringify({ error: 'Missing url param' })); return }
        const cached = newsCache.get(targetUrl)
        if (cached && Date.now() - cached.ts < NEWS_CACHE_TTL) {
          res.setHeader('Content-Type', 'application/xml; charset=utf-8')
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.end(cached.body)
          return
        }
        try {
          const result = await httpsGet(targetUrl, {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'application/rss+xml, application/xml, text/xml, */*',
            'Accept-Encoding': 'gzip, deflate, br',
            'Accept-Language': 'en-IN,en;q=0.9',
          })
          newsCache.set(targetUrl, { body: result.body, ts: Date.now() })
          res.setHeader('Content-Type', 'application/xml; charset=utf-8')
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.end(result.body)
        } catch (e) {
          console.error('[News] Proxy error:', e.message)
          res.statusCode = 502
          res.end(JSON.stringify({ error: e.message }))
        }
      })
    }
  }
}

// ─── Config ───────────────────────────────────────────────────
export default defineConfig({
  plugins: [react(), nseProxyPlugin(), yfProxyPlugin(), newsProxyPlugin()],
})
