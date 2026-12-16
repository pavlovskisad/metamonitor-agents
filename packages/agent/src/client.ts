// A client for metamonitor's /v1, for agents: the crowd behind a crypto
// narrative on X and its lifecycle stage. It opens a call with a holder key
// when it has one, and otherwise pays the 402 over x402 from the agent's
// wallet, inside a daily budget the host sets. Every call says which channel
// it came from (x-metamonitor-source), which is how we count who uses what.
import { decodeJson, type Payer, type PaymentRequired, paymentRequiredOf, pickSolana, usdOf } from './x402.js'

export const DEFAULT_BASE_URL = 'https://www.metamonitor.live'

/** The channels a call can come from, as the site counts them. */
export type Source = 'sdk' | 'eliza' | 'sak' | 'skill' | 'bazaar' | 'teaser' | 'llms'

export interface ClientOptions {
  /** Which plugin is calling; this package used on its own is `sdk`. */
  source?: Source
  baseUrl?: string
  /** An mm555 holder's key: every call free. */
  key?: string
  /** Pays a 402 when there is no key (solanaPayer). Without one, a 402 is an error naming the price. */
  payer?: Payer
  /** The most this client pays in a UTC day, in dollars. A payment past it is not made. */
  maxUsdPerDay?: number
  fetch?: typeof fetch
  now?: () => number
}

/** A call that did not answer what was asked: the status, the body, and the price when it was a 402. */
export class MetamonitorError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
    readonly priceUsd: number | null = null,
  ) {
    super(message)
    this.name = 'MetamonitorError'
  }
}

export interface NarrativeFilters {
  /** One stage or several: forming, running and revival are the findings. */
  stage?: string | string[]
  kind?: string
  domain?: string
  ticker?: string
  quality_min?: number
  interest_min?: number
  active_within?: number
  limit?: number
  after?: string
  /** Each row's top posts, in the same call. */
  include_posts?: boolean
  posts_limit?: number
}

export interface KitOptions {
  /** What the coin should be about; without one, the room picks. */
  topic?: string
  /** Give up polling after this long (the kit keeps making; poll its url later). Default three times the slowest kit the site promises. */
  timeoutMs?: number
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const day = (t: number) => new Date(t).toISOString().slice(0, 10)

/**
 * Whether an answer spent the day's budget: its PAYMENT-RESPONSE says the
 * payment settled (a refusal carries one too, with success false), and the
 * site did not hand the money back as house credit because the call failed
 * after it was paid (x-metamonitor-refunded-usd).
 */
export function spentBy(headers: Headers): boolean {
  const settle = decodeJson(headers.get('payment-response'))
  return settle?.success === true && !headers.get('x-metamonitor-refunded-usd')
}

export class Metamonitor {
  readonly baseUrl: string
  private readonly f: typeof fetch
  private readonly now: () => number
  private spent = { day: '', usd: 0 }

  constructor(private readonly o: ClientOptions) {
    this.baseUrl = (o.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
    this.f = o.fetch ?? globalThis.fetch.bind(globalThis)
    this.now = o.now ?? Date.now
  }

  /** Dollars paid over x402 today (UTC) by this client. */
  spentTodayUsd(): number {
    return this.spent.day === day(this.now()) ? this.spent.usd : 0
  }

  private budgetLeft(): number {
    return (this.o.maxUsdPerDay ?? Number.POSITIVE_INFINITY) - this.spentTodayUsd()
  }

  private record(usd: number): void {
    const today = day(this.now())
    this.spent = { day: today, usd: (this.spent.day === today ? this.spent.usd : 0) + usd }
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      accept: 'application/json',
      'x-metamonitor-source': this.o.source ?? 'sdk',
      ...(this.o.key ? { authorization: `Bearer ${this.o.key}` } : {}),
      ...extra,
    }
  }

  /** One call, paid if it has to be: the parsed body and the status it came with. */
  async request(method: 'GET' | 'POST', pathOrUrl: string, body?: unknown): Promise<{ status: number; body: unknown }> {
    const url = pathOrUrl.startsWith('http') ? pathOrUrl : `${this.baseUrl}${pathOrUrl}`
    const init = (extra: Record<string, string> = {}): RequestInit => ({
      method,
      headers: this.headers(body === undefined ? extra : { 'content-type': 'application/json', ...extra }),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    const first = await this.f(url, init())
    const firstBody = await parse(first)
    if (first.status !== 402) return answer(first, firstBody)

    const required = paymentRequiredOf(first.headers.get('payment-required'), firstBody)
    const want = required ? pickSolana(required) : null
    const price = want ? usdOf(want) : null
    if (!required || !want || price === null) throw new MetamonitorError('the 402 named no Solana USDC requirement this client can pay', 402, firstBody)
    if (!this.o.payer) throw new MetamonitorError(`this call costs $${price} over x402 and no wallet or key is configured`, 402, firstBody, price)
    if (price > this.budgetLeft()) {
      throw new MetamonitorError(`this call costs $${price} and the day's budget has $${Math.max(0, this.budgetLeft()).toFixed(2)} left`, 402, firstBody, price)
    }
    const paid = await this.f(url, init({ 'payment-signature': await this.o.payer.pay(required as PaymentRequired, want) }))
    const paidBody = await parse(paid)
    if (spentBy(paid.headers)) this.record(price)
    return answer(paid, paidBody)
  }

  /** The narratives forming, reviving and running now, each with one line on why. */
  async brief(): Promise<Record<string, unknown>> {
    return (await this.request('GET', '/v1/brief')).body as Record<string, unknown>
  }

  /** Whether a crowd stands behind a topic or a ticker: stage, accounts, top-three share, coins posted, trend. */
  async check(q: { topic?: string; ticker?: string }): Promise<Record<string, unknown>> {
    const p = new URLSearchParams()
    if (q.ticker) p.set('ticker', q.ticker)
    if (q.topic) p.set('topic', q.topic)
    return (await this.request('GET', `/v1/check?${p}`)).body as Record<string, unknown>
  }

  async narratives(f: NarrativeFilters = {}): Promise<Record<string, unknown>> {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(f)) {
      if (v === undefined || k === 'include_posts') continue
      p.set(k, Array.isArray(v) ? v.join(',') : String(v))
    }
    if (f.include_posts) p.set('include', 'posts')
    return (await this.request('GET', `/v1/narratives${p.size ? `?${p}` : ''}`)).body as Record<string, unknown>
  }

  async narrative(id: string): Promise<Record<string, unknown>> {
    return (await this.request('GET', `/v1/narratives/${encodeURIComponent(id)}`)).body as Record<string, unknown>
  }

  async posts(id: string, o: { order?: 'newest' | 'oldest'; limit?: number; after?: string } = {}): Promise<Record<string, unknown>> {
    const p = new URLSearchParams()
    if (o.order === 'newest') p.set('order', 'newest')
    if (o.limit) p.set('limit', String(o.limit))
    if (o.after) p.set('after', o.after)
    return (await this.request('GET', `/v1/narratives/${encodeURIComponent(id)}/posts${p.size ? `?${p}` : ''}`)).body as Record<string, unknown>
  }

  /** Stage changes after a cursor; keep next_cursor (or the last id) and pass it back. */
  async events(o: { after?: string; stage?: string; limit?: number } = {}): Promise<Record<string, unknown>> {
    const p = new URLSearchParams()
    if (o.after) p.set('after', o.after)
    if (o.stage) p.set('stage', o.stage)
    if (o.limit) p.set('limit', String(o.limit))
    return (await this.request('GET', `/v1/events${p.size ? `?${p}` : ''}`)).body as Record<string, unknown>
  }

  /**
   * A coin kit: pays (a kit takes a payment, never a key), then polls the
   * poll_url it answers, which is free, until the kit is made or has failed.
   * A failed kit comes back as house credit on the paying wallet and is
   * thrown here with the refund in its body.
   */
  async kit(o: KitOptions = {}): Promise<Record<string, unknown>> {
    const asked = await this.request('POST', '/v1/kit', o.topic ? { topic: o.topic } : {})
    const a = asked.body as { poll_url?: string; retry_after?: number; expect_seconds?: [number, number] | { min: number; max: number } }
    if (!a.poll_url) throw new MetamonitorError('the kit was paid for but no poll_url came back', asked.status, asked.body)
    const slowest = Array.isArray(a.expect_seconds) ? a.expect_seconds[1] : (a.expect_seconds?.max ?? 130)
    const deadline = this.now() + (o.timeoutMs ?? slowest * 3 * 1000)
    let wait = (a.retry_after ?? 10) * 1000
    for (;;) {
      await sleep(wait)
      const polled = await this.f(a.poll_url, { headers: this.headers() })
      const body = await parse(polled)
      if (polled.status === 200) return body as Record<string, unknown>
      if (polled.status !== 202) throw new MetamonitorError(`the kit failed (${polled.status})`, polled.status, body)
      if (this.now() > deadline) throw new MetamonitorError(`the kit is still making; poll ${a.poll_url} later (free)`, 202, body)
      wait = Number(polled.headers.get('retry-after') ?? a.retry_after ?? 10) * 1000
    }
  }
}

async function parse(res: Response): Promise<unknown> {
  const text = await res.text()
  try {
    return text ? JSON.parse(text) : null
  } catch {
    return text
  }
}

function answer(res: Response, body: unknown): { status: number; body: unknown } {
  if (res.ok) return { status: res.status, body }
  const why = body && typeof body === 'object' && 'error' in body ? String((body as { error: unknown }).error) : `HTTP ${res.status}`
  throw new MetamonitorError(why, res.status, body)
}
