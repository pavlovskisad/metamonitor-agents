// metamonitor for ElizaOS: what the crypto crowd on X is forming around, in
// the agent's context, and a check on whether a crowd stands behind a topic
// or a ticker. A reading of attention, never a forecast of a price.
//
// - METAMONITOR_BRIEF, a provider: the brief (the narratives forming, reviving
//   and running now, each with one line on why), refreshed at most every
//   METAMONITOR_BRIEF_MINUTES (default 60), so its cost is one paid call an
//   interval however often the agent thinks.
// - CHECK_NARRATIVE, an action: the best-matching narrative for a topic or a
//   $ticker, its stage, its crowd, the top three accounts' share, the coins
//   already posted in it and its trend.
//
// It pays with METAMONITOR_KEY (an mm555 holder's key, every call free) or,
// without one, over x402 in USDC on Solana from SOLANA_PRIVATE_KEY, inside
// METAMONITOR_MAX_USD_PER_DAY (default 5). The wallet pays no SOL. Calls are
// marked as this plugin's (x-metamonitor-source: eliza).
import type { Action, ActionExample, ActionResult, HandlerCallback, IAgentRuntime, Memory, Plugin, Provider, ProviderResult, State } from '@elizaos/core'
import { briefText, checkArgs, checkText, keypairSigner, Metamonitor, MetamonitorError, PRICES_USD, type PublicKeyLike, secretKeyBytes, solanaPayer, usd, type Web3Like } from '@metamonitor/agent'

const DEFAULT_RPC = 'https://api.mainnet-beta.solana.com'
const DEFAULT_MAX_USD_PER_DAY = 5
const DEFAULT_BRIEF_MINUTES = 60

function setting(runtime: IAgentRuntime, key: string): string | null {
  const v = runtime.getSetting(key)
  return v === null || v === undefined || v === '' ? null : String(v)
}

function numberSetting(runtime: IAgentRuntime, key: string, fallback: number): number {
  const n = Number(setting(runtime, key) ?? fallback)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

/** web3.js, loaded only when a wallet is configured; the name is a variable so a bundler does not require it. */
async function loadWeb3(): Promise<Web3Like & { Keypair: { fromSecretKey(b: Uint8Array): { publicKey: PublicKeyLike } }; Connection: new (url: string, c: string) => { getLatestBlockhash(c: string): Promise<{ blockhash: string }> } }> {
  const name = '@solana/web3.js'
  try {
    return (await import(name)) as never
  } catch {
    throw new Error('SOLANA_PRIVATE_KEY is set but @solana/web3.js is not installed: add it to the agent, or use METAMONITOR_KEY')
  }
}

const clients = new WeakMap<IAgentRuntime, Promise<Metamonitor>>()

/** One client per agent, made on first use from its settings. */
export function clientFor(runtime: IAgentRuntime): Promise<Metamonitor> {
  let made = clients.get(runtime)
  if (!made) {
    made = (async () => {
      const key = setting(runtime, 'METAMONITOR_KEY')
      const secret = key ? null : setting(runtime, 'SOLANA_PRIVATE_KEY')
      let payer: ConstructorParameters<typeof Metamonitor>[0]['payer']
      if (secret) {
        const web3 = await loadWeb3()
        const keypair = web3.Keypair.fromSecretKey(secretKeyBytes(secret))
        const connection = new web3.Connection(setting(runtime, 'SOLANA_RPC_URL') ?? DEFAULT_RPC, 'confirmed')
        payer = solanaPayer({
          web3,
          signer: keypairSigner(keypair),
          blockhash: async () => (await connection.getLatestBlockhash('confirmed')).blockhash,
        })
      }
      return new Metamonitor({
        source: 'eliza',
        baseUrl: setting(runtime, 'METAMONITOR_BASE_URL') ?? undefined,
        key: key ?? undefined,
        payer,
        maxUsdPerDay: numberSetting(runtime, 'METAMONITOR_MAX_USD_PER_DAY', DEFAULT_MAX_USD_PER_DAY),
      })
    })()
    clients.set(runtime, made)
  }
  return made
}

const briefs = new WeakMap<IAgentRuntime, { at: number; text: string }>()

/** The brief in context, at most one paid call per METAMONITOR_BRIEF_MINUTES. */
export const briefProvider: Provider = {
  name: 'METAMONITOR_BRIEF',
  description: `What the crypto crowd on X is forming around now: the narratives at forming, revival or running, each with its crowd, quality, organic or coordinated, the odds its crowd grows and one line on why, refreshed at the interval METAMONITOR_BRIEF_MINUTES sets (${usd(PRICES_USD.brief)} a refresh over x402; free with a holder key). Attention, not price.`,
  async get(runtime: IAgentRuntime, _message: Memory, _state: State): Promise<ProviderResult> {
    const every = numberSetting(runtime, 'METAMONITOR_BRIEF_MINUTES', DEFAULT_BRIEF_MINUTES) * 60_000
    const held = briefs.get(runtime)
    if (held && Date.now() - held.at < every) return { text: held.text, values: { metamonitorBrief: held.text } }
    try {
      const text = `# What the crypto crowd on X is forming around (metamonitor)\n${briefText(await (await clientFor(runtime)).brief())}`
      briefs.set(runtime, { at: Date.now(), text })
      return { text, values: { metamonitorBrief: text } }
    } catch (err) {
      // A provider never breaks the agent's turn: no brief this time, and the
      // last one if there was one. Tried again next interval, not next message.
      briefs.set(runtime, { at: Date.now(), text: held?.text ?? '' })
      return { text: held?.text ?? '', data: { metamonitorError: err instanceof Error ? err.message : String(err) } }
    }
  },
}

const examples: ActionExample[][] = [
  [
    { name: '{{user1}}', content: { text: 'is there actually a crowd behind $PEPE right now?' } },
    { name: '{{agentName}}', content: { text: 'Checking who is talking about $PEPE on crypto X.', actions: ['CHECK_NARRATIVE'] } },
  ],
  [
    { name: '{{user1}}', content: { text: 'before I launch: is anyone talking about ai agent memecoins?' } },
    { name: '{{agentName}}', content: { text: 'Reading the room on ai agent memecoins first.', actions: ['CHECK_NARRATIVE'] } },
  ],
]

/** Whether a crowd stands behind a topic or a ticker on crypto X. */
export const checkNarrativeAction: Action = {
  name: 'CHECK_NARRATIVE',
  similes: ['CHECK_CROWD', 'CHECK_META', 'READ_THE_ROOM'],
  description: `Whether a crowd stands behind a topic or a $ticker on crypto X: the best-matching narrative's lifecycle stage, quality, organic or coordinated, the odds its crowd grows, its distinct accounts and posts, the top three accounts' share, the coins already posted in it and its trend; no handles. ${usd(PRICES_USD.check)} a call over x402; free with a holder key. A reading of attention, not advice to trade.`,
  examples,
  async validate(runtime: IAgentRuntime, message: Memory): Promise<boolean> {
    const configured = Boolean(setting(runtime, 'METAMONITOR_KEY') ?? setting(runtime, 'SOLANA_PRIVATE_KEY'))
    return configured && checkArgs(message.content.text ?? '') !== null
  },
  async handler(runtime: IAgentRuntime, message: Memory, _state?: State, options?: Record<string, unknown>, callback?: HandlerCallback): Promise<ActionResult> {
    const args = checkArgs(message.content.text ?? '', options)
    if (!args) return { success: false, text: 'Give a $ticker, or a topic of at least three characters.' }
    try {
      const text = checkText(await (await clientFor(runtime)).check(args))
      await callback?.({ text, actions: ['CHECK_NARRATIVE'] })
      return { success: true, text }
    } catch (err) {
      const text = err instanceof MetamonitorError ? `metamonitor: ${err.message}` : `metamonitor failed: ${err instanceof Error ? err.message : String(err)}`
      return { success: false, text }
    }
  },
}

export const metamonitorPlugin: Plugin = {
  name: 'metamonitor',
  description: 'The crowd behind crypto narratives on X, each with its lifecycle stage, quality, organic or coordinated, and the odds its crowd grows: the brief in context, and a crowd check on a topic or a ticker. Pays over x402 in USDC on Solana, or takes an mm555 holder key.',
  providers: [briefProvider],
  actions: [checkNarrativeAction],
}

export default metamonitorPlugin
