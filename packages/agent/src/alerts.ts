// Checking a paid alert's signature, for the agent that receives it. Each
// POST carries x-metamonitor-signature: t=<unix seconds>,v1=<hex HMAC-SHA256
// of "<t>.<raw body>"> under the secret POST /v1/alerts answered once.
// web/lib/agentAlerts.ts signs; web/lib/agentPlugins.test.ts holds the two to
// the same bytes. Web Crypto, so it runs in Node 20+ and a browser alike.

export const ALERT_SIGNATURE_HEADER = 'x-metamonitor-signature'

export interface VerifyOptions {
  /** Now, in unix seconds; defaults to the clock. */
  nowSeconds?: number
  /** How old a t may be before the delivery is refused as a replay. Default 300. */
  toleranceSeconds?: number
}

/**
 * True when the header was made with `secret` over exactly `rawBody` (the
 * bytes as received, before any JSON parse) within the tolerance.
 */
export async function verifyAlert(secret: string, header: string | null | undefined, rawBody: string, options: VerifyOptions = {}): Promise<boolean> {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec((header ?? '').trim())
  if (!m) return false
  const t = Number(m[1])
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000)
  if (Math.abs(now - t) > (options.toleranceSeconds ?? 300)) return false
  const text = new TextEncoder()
  const key = await globalThis.crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  return globalThis.crypto.subtle.verify('HMAC', key, hexBytes(m[2]!), text.encode(`${t}.${rawBody}`))
}

function hexBytes(hex: string) {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}
