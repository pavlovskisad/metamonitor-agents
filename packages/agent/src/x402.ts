// The x402 v2 wire, the client's half: read a 402, choose the Solana USDC
// requirement, and write the PAYMENT-SIGNATURE header. No dependencies, so
// the plugins carry nothing a host did not already have.

export const X402_VERSION = 2
/** USDC has six decimals; every price here is USDC on Solana. */
export const USDC_DECIMALS = 6

export interface PaymentRequirements {
  scheme: string
  network: string
  /** Atomic units, as a decimal string. */
  amount: string
  asset: string
  payTo: string
  maxTimeoutSeconds: number
  extra?: Record<string, unknown>
}

export interface ResourceInfo {
  url: string
  description?: string
  mimeType?: string
  [key: string]: unknown
}

export interface PaymentRequired {
  x402Version: number
  error?: string
  resource?: ResourceInfo
  accepts: PaymentRequirements[]
  extensions?: Record<string, unknown>
  /** What our 402s add: the price in dollars, and a hint naming the ways to pay. */
  price_usd?: number
  hint?: string
}

export interface PaymentPayload {
  x402Version: number
  resource?: ResourceInfo
  accepted: PaymentRequirements
  payload: { transaction: string }
}

/** Pays one requirement: answers the PAYMENT-SIGNATURE header's value. */
export interface Payer {
  pay(required: PaymentRequired, want: PaymentRequirements): Promise<string>
}

export function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export function fromBase64(text: string): Uint8Array {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

/** A value as x402 headers carry it: base64 of its JSON. */
export function encodeJson(value: unknown): string {
  return toBase64(new TextEncoder().encode(JSON.stringify(value)))
}

/** A base64 JSON header as an object, or null for anything that is not one. */
export function decodeJson(value: string | null | undefined): Record<string, unknown> | null {
  if (!value || !/^[A-Za-z0-9+/=_-]+$/.test(value.trim())) return null
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(fromBase64(value.trim())))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** The 402's requirements, from the PAYMENT-REQUIRED header or else the body. */
export function paymentRequiredOf(header: string | null, body: unknown): PaymentRequired | null {
  const fromHeader = decodeJson(header)
  const candidate = (fromHeader ?? body) as Partial<PaymentRequired> | null
  if (!candidate || typeof candidate !== 'object' || !Array.isArray(candidate.accepts)) return null
  const price = body && typeof body === 'object' ? (body as Record<string, unknown>).price_usd : undefined
  return { ...(candidate as PaymentRequired), ...(typeof price === 'number' && candidate.price_usd === undefined ? { price_usd: price } : {}) }
}

/** The requirement this client can pay: the exact scheme on a Solana network. */
export function pickSolana(required: PaymentRequired): PaymentRequirements | null {
  return required.accepts.find((a) => a.scheme === 'exact' && a.network.startsWith('solana:') && /^\d+$/.test(a.amount)) ?? null
}

/** A requirement's price in dollars (USDC). */
export function usdOf(want: PaymentRequirements): number {
  return Number(want.amount) / 10 ** USDC_DECIMALS
}
