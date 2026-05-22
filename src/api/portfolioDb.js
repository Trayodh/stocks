import { supabase } from '../lib/supabase'

// ── Portfolio Holdings ────────────────────────────────────────

export async function getHoldings(userId) {
  const { data, error } = await supabase
    .from('portfolio_holdings')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  return { data: data ?? [], error }
}

export async function upsertHolding(userId, holding) {
  const { data, error } = await supabase
    .from('portfolio_holdings')
    .upsert({
      user_id:   userId,
      symbol:    holding.symbol,
      name:      holding.name ?? null,
      sector:    holding.sector ?? null,
      qty:       holding.qty,
      avg_price: holding.avgPrice,
      buy_date:  holding.date ?? null,
      notes:     holding.notes ?? null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,symbol' })
    .select()
    .single()
  return { data, error }
}

export async function upsertHoldings(userId, holdings) {
  const rows = holdings.map(h => ({
    user_id:   userId,
    symbol:    h.symbol,
    name:      h.name ?? null,
    sector:    h.sector ?? null,
    qty:       h.qty,
    avg_price: h.avgPrice,
    buy_date:  h.date ?? null,
    updated_at: new Date().toISOString(),
  }))
  const { data, error } = await supabase
    .from('portfolio_holdings')
    .upsert(rows, { onConflict: 'user_id,symbol' })
    .select()
  return { data: data ?? [], error }
}

export async function deleteHolding(id) {
  const { error } = await supabase
    .from('portfolio_holdings')
    .delete()
    .eq('id', id)
  return { error }
}

export async function updateHolding(id, updates) {
  const { data, error } = await supabase
    .from('portfolio_holdings')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  return { data, error }
}

// ── Analysis History ──────────────────────────────────────────

export async function saveAnalysisRun(userId, results) {
  const portfolioValue = results.reduce((s, r) => s + (r.currentValue ?? 0), 0)
  const signalSummary  = results.reduce((acc, r) => {
    const sig = r.aiData?.signal ?? r.ruleSignal ?? 'HOLD'
    acc[sig] = (acc[sig] ?? 0) + 1
    return acc
  }, {})

  // Strip heavy SVG series from results to keep payload small
  const lean = results.map(r => ({
    symbol:        r.symbol,
    name:          r.name,
    sector:        r.sector,
    qty:           r.qty,
    avgPrice:      r.avgPrice,
    currentPrice:  r.currentPrice,
    pnlPercent:    r.pnlPercent,
    currentValue:  r.currentValue,
    ruleSignal:    r.ruleSignal,
    aiSignal:      r.aiData?.signal ?? null,
    aiConfidence:  r.aiData?.confidence ?? null,
    aiReasoning:   r.aiData?.reasoning ?? null,
    targetPrice:   r.aiData?.target_price ?? null,
    stopLoss:      r.aiData?.stop_loss ?? null,
  }))

  const { data, error } = await supabase
    .from('analysis_history')
    .insert({
      user_id:         userId,
      portfolio_value: portfolioValue,
      holding_count:   results.length,
      signal_summary:  signalSummary,
      results:         lean,
    })
    .select()
    .single()
  return { data, error }
}

export async function getAnalysisHistory(userId, limit = 8) {
  const { data, error } = await supabase
    .from('analysis_history')
    .select('id, run_at, portfolio_value, holding_count, signal_summary')
    .eq('user_id', userId)
    .order('run_at', { ascending: false })
    .limit(limit)
  return { data: data ?? [], error }
}

export async function getAnalysisRun(runId) {
  const { data, error } = await supabase
    .from('analysis_history')
    .select('*')
    .eq('id', runId)
    .single()
  return { data, error }
}
