import { useState, useEffect, useCallback, useRef } from 'react'
import { fetchNewsForSectors, fetchStockNews, timeAgo, SECTOR_QUERIES } from '../api/newsApi'

const SENTIMENT_CONFIG = {
  positive: { label: '▲ Bullish', color: 'var(--gain)',  bg: 'rgba(0,212,160,0.1)',  border: 'rgba(0,212,160,0.25)' },
  negative: { label: '▼ Bearish', color: 'var(--loss)',  bg: 'rgba(255,77,109,0.1)', border: 'rgba(255,77,109,0.25)' },
  neutral:  { label: '◆ Neutral', color: 'var(--amber)', bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.2)' },
}

const SECTOR_ICONS = {
  'Market':            '🌐',
  'Banking & Finance': '🏦',
  'IT':                '💻',
  'Oil & Gas':         '🛢',
  'Auto':              '🚗',
  'Pharma':            '💊',
  'FMCG':              '🛒',
  'Metals':            '⚙️',
  'Telecom':           '📡',
  'Real Estate':       '🏗',
  'Power':             '⚡',
  'Cement':            '🧱',
}

function NewsCard({ item, compact = false, tick }) {
  const snt = SENTIMENT_CONFIG[item.sentiment] ?? SENTIMENT_CONFIG.neutral
  const ago = timeAgo(item.pubDate)

  return (
    <a
      href={item.link}
      target="_blank"
      rel="noopener noreferrer"
      style={{ textDecoration: 'none', display: 'block' }}
    >
      <div
        className="news-card"
        style={{ borderLeftColor: snt.color }}
      >
        {/* Top row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
          {/* Sector chip */}
          {item.sector && (
            <span style={{
              fontSize: '0.62rem', fontWeight: 700, padding: '2px 8px', borderRadius: 20,
              background: 'rgba(99,102,241,0.1)', color: 'var(--accent)',
              border: '1px solid rgba(99,102,241,0.2)',
            }}>
              {SECTOR_ICONS[item.sector] ?? '📰'} {item.sector}
            </span>
          )}
          {/* Sentiment badge */}
          <span style={{
            fontSize: '0.62rem', fontWeight: 700, padding: '2px 8px', borderRadius: 20,
            background: snt.bg, color: snt.color, border: `1px solid ${snt.border}`,
          }}>
            {snt.label}
          </span>
          <span style={{ marginLeft: 'auto', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
            {ago}
          </span>
        </div>

        {/* Headline */}
        <div style={{
          fontWeight: 600, fontSize: compact ? '0.82rem' : '0.88rem',
          color: 'var(--text-primary)', lineHeight: 1.4, marginBottom: 4,
        }}>
          {item.title}
        </div>

        {/* Description */}
        {!compact && item.description && (
          <div style={{
            fontSize: '0.75rem', color: 'var(--text-muted)',
            lineHeight: 1.5, marginBottom: 6,
          }}>
            {item.description.slice(0, 120)}{item.description.length > 120 ? '…' : ''}
          </div>
        )}

        {/* Source */}
        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
          <span>📰</span>
          <span>{item.source}</span>
          <span style={{ marginLeft: 'auto', color: 'var(--accent)', fontSize: '0.6rem' }}>Read →</span>
        </div>
      </div>
    </a>
  )
}

function SentimentBar({ items }) {
  const pos = items.filter(i => i.sentiment === 'positive').length
  const neg = items.filter(i => i.sentiment === 'negative').length
  const neu = items.filter(i => i.sentiment === 'neutral').length
  const total = items.length || 1

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: '0.72rem' }}>
        <span style={{ color: 'var(--gain)', fontWeight: 700 }}>▲ Bullish {pos}</span>
        <span style={{ color: 'var(--amber)' }}>◆ Neutral {neu}</span>
        <span style={{ color: 'var(--loss)', fontWeight: 700 }}>▼ Bearish {neg}</span>
      </div>
      <div style={{ height: 6, borderRadius: 3, overflow: 'hidden', display: 'flex', gap: 1 }}>
        <div style={{ width: `${(pos / total) * 100}%`, background: 'var(--gain)', transition: 'width 0.6s' }} />
        <div style={{ width: `${(neu / total) * 100}%`, background: 'var(--amber)', transition: 'width 0.6s' }} />
        <div style={{ flex: 1, background: 'var(--loss)', transition: 'width 0.6s' }} />
      </div>
      <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 4, textAlign: 'center' }}>
        {total} articles analysed · Sentiment based on headlines
      </div>
    </div>
  )
}

// Tick every 30s so timeAgo labels update live
function useTick(intervalMs = 30000) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return tick
}

// ─── Standalone News Page ─────────────────────────────────────
export default function News() {
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState(null)
  const [allNews, setAllNews]       = useState([])
  const [bySector, setBySector]     = useState([])
  const [activeSector, setActive]   = useState('All')
  const [sentiment, setSentiment]   = useState('All')
  const [searchQ, setSearchQ]       = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [countdown, setCountdown]   = useState(300)
  const timerRef = useRef(null)
  const cdRef    = useRef(null)
  const tick     = useTick(30000) // re-render timeAgo labels every 30s

  const SECTORS = ['All', ...Object.keys(SECTOR_QUERIES)]
  const SENTIMENTS = ['All', 'positive', 'negative', 'neutral']

  const loadNews = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { bySection, all } = await fetchNewsForSectors(Object.keys(SECTOR_QUERIES))
      setAllNews(all)
      setBySector(bySection)
      setLastUpdated(new Date())
      setCountdown(300)
    } catch (e) {
      setError('Failed to load news. Check your internet connection.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadNews()
    timerRef.current = setInterval(loadNews, 5 * 60 * 1000)
    cdRef.current = setInterval(() => setCountdown(c => Math.max(0, c - 1)), 1000)
    return () => { clearInterval(timerRef.current); clearInterval(cdRef.current) }
  }, [loadNews])

  const filtered = allNews.filter(item => {
    if (activeSector !== 'All' && item.sector !== activeSector) return false
    if (sentiment !== 'All' && item.sentiment !== sentiment) return false
    if (searchQ.trim()) {
      const q = searchQ.toLowerCase()
      if (!item.title.toLowerCase().includes(q) && !item.source?.toLowerCase().includes(q)) return false
    }
    return true
  })

  const posCnt = filtered.filter(i => i.sentiment === 'positive').length
  const negCnt = filtered.filter(i => i.sentiment === 'negative').length
  const marketMood = posCnt > negCnt * 1.5 ? 'BULLISH' : negCnt > posCnt * 1.5 ? 'BEARISH' : 'MIXED'
  const moodColor  = marketMood === 'BULLISH' ? 'var(--gain)' : marketMood === 'BEARISH' ? 'var(--loss)' : 'var(--amber)'
  const moodIcon   = marketMood === 'BULLISH' ? '🐂' : marketMood === 'BEARISH' ? '🐻' : '⚖️'

  return (
    <div className="main-content">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Market News</h1>
          <div className="page-subtitle" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{
              fontSize: '0.72rem', fontWeight: 700, padding: '2px 9px', borderRadius: 20,
              color: moodColor, background: `${moodColor}18`, border: `1px solid ${moodColor}40`,
            }}>
              {moodIcon} Market Mood: {marketMood}
            </span>
            {lastUpdated && (
              <span>Updated {lastUpdated.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST · Refreshes in {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, '0')}</span>
            )}
          </div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={loadNews} id="news-refresh-btn">↻ Refresh</button>
      </div>

      {/* Sentiment summary */}
      {!loading && allNews.length > 0 && <SentimentBar items={allNews} />}

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        {/* Search */}
        <input
          id="news-search"
          className="filter-input"
          placeholder="Search headlines…"
          value={searchQ}
          onChange={e => setSearchQ(e.target.value)}
          style={{ maxWidth: 220 }}
        />

        {/* Sector filter */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {SECTORS.map(s => (
            <button
              key={s}
              className={`chip${activeSector === s ? ' active' : ''}`}
              onClick={() => setActive(s)}
              id={`news-sector-${s.replace(/\s/g, '-').toLowerCase()}`}
              style={{ fontSize: '0.72rem' }}
            >
              {SECTOR_ICONS[s] ?? ''} {s}
            </button>
          ))}
        </div>

        {/* Sentiment filter */}
        <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
          {SENTIMENTS.map(s => {
            const cfg = SENTIMENT_CONFIG[s]
            return (
              <button
                key={s}
                onClick={() => setSentiment(s)}
                id={`news-sentiment-${s}`}
                style={{
                  fontSize: '0.7rem', padding: '4px 10px', borderRadius: 20, cursor: 'pointer',
                  fontWeight: sentiment === s ? 700 : 500, transition: 'all 0.15s',
                  background: sentiment === s ? (cfg?.bg ?? 'var(--primary)') : 'transparent',
                  color: sentiment === s ? (cfg?.color ?? 'var(--text-primary)') : 'var(--text-muted)',
                  border: `1px solid ${sentiment === s ? (cfg?.border ?? 'var(--primary)') : 'var(--border)'}`,
                }}
              >
                {s === 'All' ? 'All' : SENTIMENT_CONFIG[s].label}
              </button>
            )
          })}
        </div>
      </div>

      {/* News count */}
      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 14 }}>
        {loading ? 'Loading live news…' : `${filtered.length} articles · Source: Google News`}
      </div>

      {/* Error */}
      {error && <div className="alert alert-error">{error}</div>}

      {/* Loading skeleton */}
      {loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 12 }}>
          {[...Array(9)].map((_, i) => (
            <div key={i} className="news-card" style={{ borderLeftColor: 'var(--border)' }}>
              <div className="skeleton" style={{ height: 12, width: '40%', borderRadius: 6, marginBottom: 10 }} />
              <div className="skeleton" style={{ height: 16, borderRadius: 4, marginBottom: 6 }} />
              <div className="skeleton" style={{ height: 14, width: '80%', borderRadius: 4, marginBottom: 6 }} />
              <div className="skeleton" style={{ height: 10, width: '30%', borderRadius: 4 }} />
            </div>
          ))}
        </div>
      )}

      {/* News grid */}
      {!loading && filtered.length === 0 && (
        <div className="card">
          <div className="empty-state">
            <div className="icon">📭</div>
            <h3>No articles match your filters</h3>
            <p>Try clearing the search or changing sector/sentiment filters</p>
          </div>
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 12 }}>
          {filtered.map(item => <NewsCard key={item.id ?? item.title} item={item} tick={tick} />)}
        </div>
      )}
    </div>
  )
}

// ─── Compact News Widget (for Analysis page) ──────────────────
export function NewsWidget({ sectors = [], symbols = [], maxItems = 6 }) {
  const [news, setNews]       = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!sectors.length && !symbols.length) return
    setLoading(true)

    const load = async () => {
      const uniqueSectors = [...new Set(sectors)].slice(0, 4)
      const { all } = await fetchNewsForSectors(uniqueSectors)
      setNews(all.slice(0, maxItems))
      setLoading(false)
    }
    load()
  }, [sectors.join(','), symbols.join(','), maxItems])

  if (loading) {
    return (
      <div>
        {[...Array(3)].map((_, i) => (
          <div key={i} className="news-card" style={{ borderLeftColor: 'var(--border)', marginBottom: 8 }}>
            <div className="skeleton" style={{ height: 12, width: '40%', borderRadius: 6, marginBottom: 8 }} />
            <div className="skeleton" style={{ height: 14, borderRadius: 4 }} />
          </div>
        ))}
      </div>
    )
  }

  if (!news.length) return (
    <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: 12 }}>No news found for these sectors.</div>
  )

  return (
    <div>
      {news.map(item => <NewsCard key={item.id ?? item.title} item={item} compact />)}
    </div>
  )
}
