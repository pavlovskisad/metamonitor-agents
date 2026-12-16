// Paying an x402 `exact` requirement on Solana from an agent's wallet.
//
// The layout is the x402 reference client's, the one the facilitator's static
// check expects and the site's own payer builds (web/lib/x402Pay.ts;
// web/lib/agentPlugins.test.ts holds the two byte for byte): a v0 transaction
// with the facilitator as fee payer, compute unit limit, compute unit price,
// one TransferChecked from the agent's USDC account to the pay-to wallet's,
// and a memo of 16 random bytes in hex, signed by the agent only. The agent
// pays no SOL: the facilitator adds its signature as fee payer when it settles.
//
// @solana/web3.js is passed in rather than imported: every host that holds a
// Solana wallet already has it (Solana Agent Kit depends on it; the ElizaOS
// plugin loads it when a key is configured), and this package stays free of
// dependencies. The signer is the host's own: a Keypair, or Solana Agent
// Kit's wallet.signTransaction.
import { encodeJson, type Payer, type PaymentPayload, type PaymentRequired, type PaymentRequirements, toBase64, USDC_DECIMALS, X402_VERSION } from './x402.js'

export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
/** The reference client's compute budget: a transfer and a memo use about 7,000 units; the price is the floor. */
export const COMPUTE_UNIT_LIMIT = 20_000
export const COMPUTE_UNIT_PRICE_MICROLAMPORTS = 1

/** The parts of a web3.js PublicKey used here. */
export interface PublicKeyLike {
  toBase58(): string
  toBuffer(): Uint8Array
}

/** The parts of a web3.js VersionedTransaction used here. */
export interface VersionedTransactionLike {
  serialize(): Uint8Array
}

interface AccountMeta {
  pubkey: PublicKeyLike
  isSigner: boolean
  isWritable: boolean
}

/** What a TransactionInstruction is made from. */
interface InstructionFields {
  programId: PublicKeyLike
  keys: AccountMeta[]
  data: Uint8Array
}

/** What a TransactionMessage is made from. */
interface MessageFields {
  payerKey: PublicKeyLike
  recentBlockhash: string
  instructions: unknown[]
}

/**
 * The parts of @solana/web3.js the payer builds with, as the module exports
 * them, so `import * as web3 from '@solana/web3.js'` passes as it is. The
 * three constructors take the module's own types, which these structural
 * types cannot name: `never` accepts the real constructors, and each call
 * below passes fields typed here (InstructionFields, MessageFields).
 */
export interface Web3Like {
  PublicKey: { new (value: string): PublicKeyLike; findProgramAddressSync(seeds: Uint8Array[], programId: PublicKeyLike): [PublicKeyLike, number] }
  TransactionInstruction: new (fields: never) => unknown
  TransactionMessage: new (fields: never) => { compileToV0Message(): unknown }
  VersionedTransaction: new (message: never) => VersionedTransactionLike
  ComputeBudgetProgram: {
    setComputeUnitLimit(o: { units: number }): unknown
    setComputeUnitPrice(o: { microLamports: number }): unknown
  }
}

/** The wallet that pays: its address, and a way to sign a transaction with it. */
export interface SolanaSigner {
  publicKey: PublicKeyLike
  signTransaction<T extends VersionedTransactionLike>(tx: T): Promise<T>
}

/** A signer from a web3.js Keypair: the payment is signed with it, here, and the key goes nowhere else. */
export function keypairSigner(keypair: { publicKey: PublicKeyLike }): SolanaSigner {
  return {
    publicKey: keypair.publicKey,
    async signTransaction(tx) {
      // The transaction is the web3.js VersionedTransaction paymentTransaction made.
      ;(tx as unknown as { sign(signers: unknown[]): void }).sign([keypair])
      return tx
    },
  }
}

function ata(web3: Web3Like, owner: PublicKeyLike, mint: PublicKeyLike): PublicKeyLike {
  return web3.PublicKey.findProgramAddressSync([owner.toBuffer(), new web3.PublicKey(TOKEN_PROGRAM).toBuffer(), mint.toBuffer()], new web3.PublicKey(ATA_PROGRAM))[0]
}

function transferData(amount: bigint, decimals: number): Uint8Array {
  const data = new Uint8Array(10)
  const view = new DataView(data.buffer)
  view.setUint8(0, 12)
  view.setBigUint64(1, amount, true)
  view.setUint8(9, decimals)
  return data
}

function randomMemo(): string {
  const bytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The unsigned payment for one requirement, laid out as the reference client lays it out. */
export function paymentTransaction(web3: Web3Like, o: { owner: PublicKeyLike; want: PaymentRequirements; blockhash: string; memo?: string }): VersionedTransactionLike {
  const feePayer = o.want.extra?.feePayer
  if (typeof feePayer !== 'string' || feePayer === '') throw new Error('the requirements name no fee payer')
  const mint = new web3.PublicKey(o.want.asset)
  const payTo = new web3.PublicKey(o.want.payTo)
  const memoText = o.memo ?? (typeof o.want.extra?.memo === 'string' ? o.want.extra.memo : randomMemo())
  const transfer: InstructionFields = {
    programId: new web3.PublicKey(TOKEN_PROGRAM),
    keys: [
      { pubkey: ata(web3, o.owner, mint), isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: ata(web3, payTo, mint), isSigner: false, isWritable: true },
      { pubkey: o.owner, isSigner: true, isWritable: false },
    ],
    data: transferData(BigInt(o.want.amount), USDC_DECIMALS),
  }
  const memo: InstructionFields = { programId: new web3.PublicKey(MEMO_PROGRAM), keys: [], data: new TextEncoder().encode(memoText) }
  const fields: MessageFields = {
    payerKey: new web3.PublicKey(feePayer),
    recentBlockhash: o.blockhash,
    instructions: [
      web3.ComputeBudgetProgram.setComputeUnitLimit({ units: COMPUTE_UNIT_LIMIT }),
      web3.ComputeBudgetProgram.setComputeUnitPrice({ microLamports: COMPUTE_UNIT_PRICE_MICROLAMPORTS }),
      new web3.TransactionInstruction(transfer as never),
      new web3.TransactionInstruction(memo as never),
    ],
  }
  return new web3.VersionedTransaction(new web3.TransactionMessage(fields as never).compileToV0Message() as never)
}

/**
 * A Payer for the client: builds the payment for the 402's Solana
 * requirement, has the wallet sign it, and answers the PAYMENT-SIGNATURE
 * header. `blockhash` is the host's RPC (connection.getLatestBlockhash).
 */
export function solanaPayer(o: { web3: Web3Like; signer: SolanaSigner; blockhash: () => Promise<string> }): Payer {
  return {
    async pay(required: PaymentRequired, want: PaymentRequirements): Promise<string> {
      const tx = paymentTransaction(o.web3, { owner: o.signer.publicKey, want, blockhash: await o.blockhash() })
      const signed = await o.signer.signTransaction(tx)
      const payload: PaymentPayload = {
        x402Version: X402_VERSION,
        ...(required.resource ? { resource: required.resource } : {}),
        accepted: want,
        payload: { transaction: toBase64(signed.serialize()) },
      }
      return encodeJson(payload)
    },
  }
}
