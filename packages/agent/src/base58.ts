// Base58 (the Bitcoin alphabet Solana uses), decode only: a wallet's secret
// key arrives as base58 text in an agent's settings.
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

export function base58Decode(text: string): Uint8Array {
  const s = text.trim()
  if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(s)) throw new Error('not base58')
  const bytes: number[] = []
  for (const ch of s) {
    let carry = ALPHABET.indexOf(ch)
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i]! * 58
      bytes[i] = carry & 0xff
      carry >>= 8
    }
    while (carry > 0) {
      bytes.push(carry & 0xff)
      carry >>= 8
    }
  }
  for (const ch of s) {
    if (ch !== '1') break
    bytes.push(0)
  }
  return new Uint8Array(bytes.reverse())
}

/** A secret key from settings: base58, or a JSON array of bytes as solana-keygen writes it. */
export function secretKeyBytes(raw: string): Uint8Array {
  const s = raw.trim()
  const bytes = s.startsWith('[') ? Uint8Array.from(JSON.parse(s) as number[]) : base58Decode(s)
  if (bytes.length !== 64) throw new Error(`a Solana secret key is 64 bytes; this one is ${bytes.length}`)
  return bytes
}
