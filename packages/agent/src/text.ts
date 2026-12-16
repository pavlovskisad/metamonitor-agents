// The answers as a model reads them: one block a narrative. The same words
// the MCP tools answer with (web/lib/agentReads.ts; web/lib/agentPlugins.test.ts
// holds the two equal), so an agent reads the same thing through either door.
// This package imports nothing from the site, so every figure comes from the
// answer itself: the odds' terms are the body's odds_terms.

interface BriefItem {
  id: string
  label: string
  ticker: string | null
  stage: string
  accounts: number
  posts: number
  age_hours: number
  stage_hours: number | null
  why: string
  url: string
}

/** A mechanism in words, a null with its reason as null_reason gives it: a theme never carries one; anything else null has not been read yet. */
function mechanismText(m: string | null, why: string | undefined): string {
  return m ?? (why === 'theme_row' ? 'mechanism: a theme never carries it' : 'mechanism not read yet')
}

/** A narrative's measures in words: quality, mechanism, and the odds with their record. A null is named with its reason; a field it does not carry is left out. */
function measuresText(n: Record<string, unknown>, terms: unknown): string {
  const why = (n.null_reason ?? {}) as Record<string, string | undefined>
  const parts: string[] = []
  if ('quality' in n) parts.push(n.quality == null ? 'quality not read yet' : `quality ${n.quality}/100`)
  if ('mechanism' in n) parts.push(mechanismText((n.mechanism as string | null) ?? null, why.mechanism))
  if ('odds' in n) {
    const t = (terms ?? {}) as { growth_x?: number; window_hours?: number }
    const what = t.growth_x != null && t.window_hours != null ? ` to grow ${t.growth_x}x in ${t.window_hours}h` : ''
    parts.push(n.odds == null ? `odds not scored (${why.odds ?? 'not_scored_yet'})` : `odds ${Math.round(Number(n.odds) * 100)}%${what}${n.odds_record ? ` (${n.odds_record})` : ''}`)
  }
  return parts.join(' · ')
}

/** A room's scores in words, while saturation or early room ships: empty otherwise. */
function roomScoresText(r: Record<string, unknown>): string {
  const parts: string[] = []
  const why = (r.null_reason ?? {}) as Record<string, string | undefined>
  if ('early_room' in r) parts.push(r.early_room == null ? `early room not scored (${why.early_room})` : `early room ${Math.round(Number(r.early_room) * 100)}% of the first accounts habitually early`)
  if ('saturation' in r) {
    const s = r.saturation as { coins: number; graduated: number | null } | null
    parts.push(s == null ? `saturation not scored (${why.saturation})` : `${s.coins} coins launched off its posts${s.graduated == null ? '' : `, ${s.graduated} graduated`}`)
  }
  return parts.join('; ')
}

/** The brief as a model reads it: one block a narrative. */
export function briefText(body: Record<string, unknown>): string {
  const items = (body.narratives as BriefItem[]) ?? []
  if (items.length === 0) return `Nothing is forming, reviving or running on crypto X right now (brief built ${String(body.built_at)}).`
  const lines = items.map((n) => {
    const m = measuresText(n as unknown as Record<string, unknown>, body.odds_terms)
    return `${n.stage} · ${n.ticker ?? '—'} · ${n.label}\n  ${n.accounts} accounts, ${n.posts} posts · ${n.age_hours}h old${n.stage_hours === null ? '' : `, ${n.stage} for ${n.stage_hours}h`}\n${m ? `  ${m}\n` : ''}  why: ${n.why}\n  id ${n.id} · ${n.url}`
  })
  return `${lines.join('\n')}\n\nbuilt ${String(body.built_at)}. ${String(body.note)}`
}

/** A check as a model reads it: the best match, its room, the coins posted in it, and what else matched. */
export function checkText(a: Record<string, unknown>): string {
  const q = a.query as Record<string, string>
  const asked = q.ticker ? `$${q.ticker}` : `"${q.topic}"`
  const others = (a.others as { id: string; label: string; stage: string; accounts: number }[]) ?? []
  const more = others.length ? `\n\nalso matching:\n${others.map((o) => `  ${o.stage} · ${o.label} · ${o.accounts} accounts · id ${o.id}`).join('\n')}` : ''
  if (!a.found) return `${asked}: ${String(a.note)}${more}`
  const n = a.narrative as Record<string, string>
  const r = a.room as (Record<string, number | string> & { trend: string }) | null
  const c = a.coins_posted as { contracts: number; tickers: number; most_named: string[] } | null
  const scored = r ? roomScoresText(r) : ''
  const roomLine = r
    ? `${r.accounts} accounts, ${r.posts} posts in ${Number(r.window_hours) / 24} days; the top 3 wrote ${Math.round(Number(r.top3_share) * 100)}%; ${r.pushers} pushing a coin; ${r.trend} (${r.posts_recent} posts in the last ${r.trend_hours}h, ${r.posts_before} the ${r.trend_hours}h before)${scored ? `; ${scored}` : ''}`
    : 'no posts in the window'
  const coinLine = c ? `${c.contracts} contracts and ${c.tickers} tickers posted${c.most_named.length ? `; most named ${c.most_named.join(' ')}` : ''}` : 'coins not read'
  const m = measuresText(n, a.odds_terms)
  return `${asked} → ${n.stage} (${n.reading}) · ${n.ticker ?? '—'} · ${n.label}\n${m ? `  ${m}\n` : ''}  ${roomLine}\n  ${coinLine}\n  id ${n.id} · ${n.url}${more}\n\n${String(a.note)}`
}

/** A ticker or a topic from the action's options, else from the message: a $ticker wins, the words are the topic. */
export function checkArgs(text: string, options?: Record<string, unknown>): { ticker?: string; topic?: string } | null {
  const opt = (k: string) => (typeof options?.[k] === 'string' && (options[k] as string).trim() ? (options[k] as string).trim() : undefined)
  const ticker = opt('ticker') ?? text.match(/\$([A-Za-z][A-Za-z0-9]{1,11})\b/)?.[1]
  if (ticker) return { ticker: ticker.replace(/^\$/, '') }
  const topic = (opt('topic') ?? text).replace(/\s+/g, ' ').trim().slice(0, 200)
  return topic.length >= 3 ? { topic } : null
}
