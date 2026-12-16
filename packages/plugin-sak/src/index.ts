// metamonitor for Solana Agent Kit: the crowd behind crypto narratives on X
// and their lifecycle stage, paid from the agent's own wallet.
//
//   const agent = new SolanaAgentKit(wallet, rpcUrl, { OTHER_API_KEYS: { METAMONITOR_MAX_USD_PER_DAY: '5' } }).use(metamonitorPlugin)
//   await agent.methods.metamonitorBrief(agent)
//   await agent.methods.metamonitorCheck(agent, { ticker: 'PEPE' })
//   await agent.methods.metamonitorKit(agent, { topic: 'ai agents' })
//
// Each call without a holder key is paid over x402 in USDC on Solana: the
// plugin builds the payment, agent.wallet signs it, and the facilitator pays
// the fee (the wallet pays no SOL). With METAMONITOR_KEY in OTHER_API_KEYS
// (an mm555 holder's key) every call is free, except a kit, which is always
// paid. METAMONITOR_MAX_USD_PER_DAY (default 5) caps what it pays in a UTC
// day. Calls are marked as this plugin's (x-metamonitor-source: sak).
import * as web3 from '@solana/web3.js'
import type { Action, Plugin, SolanaAgentKit } from 'solana-agent-kit'
import { z } from 'zod'
import { briefText, checkText, KIT_SECONDS, Metamonitor, type NarrativeFilters, PRICES_USD, type PublicKeyLike, solanaPayer, usd, type Web3Like } from '@metamonitor/agent'

const DEFAULT_MAX_USD_PER_DAY = 5

const clients = new WeakMap<SolanaAgentKit, Metamonitor>()

/** One client per agent, paying from its wallet. */
export function clientFor(agent: SolanaAgentKit): Metamonitor {
  let c = clients.get(agent)
  if (!c) {
    const keys = agent.config.OTHER_API_KEYS ?? {}
    const max = Number(keys.METAMONITOR_MAX_USD_PER_DAY ?? DEFAULT_MAX_USD_PER_DAY)
    c = new Metamonitor({
      source: 'sak',
      baseUrl: keys.METAMONITOR_BASE_URL,
      key: keys.METAMONITOR_KEY,
      maxUsdPerDay: Number.isFinite(max) && max > 0 ? max : DEFAULT_MAX_USD_PER_DAY,
      // The casts: web3.js types toBuffer() with the npm `buffer` package's Buffer,
      // which newer TypeScript libs no longer count as a Uint8Array. The objects
      // are the ones solanaPayer expects; only the declared types disagree.
      payer: solanaPayer({
        web3: web3 as unknown as Web3Like,
        signer: {
          publicKey: agent.wallet.publicKey as unknown as PublicKeyLike,
          signTransaction: (tx) => agent.wallet.signTransaction(tx as unknown as web3.VersionedTransaction) as unknown as Promise<typeof tx>,
        },
        blockhash: async () => (await agent.connection.getLatestBlockhash('confirmed')).blockhash,
      }),
    })
    clients.set(agent, c)
  }
  return c
}

const checkSchema = z
  .object({
    ticker: z.string().min(1).max(12).optional().describe('A ticker, with or without $, e.g. "PEPE"'),
    topic: z.string().min(3).max(200).optional().describe('Words, e.g. "ai agents"'),
  })
  .refine((q) => Boolean(q.ticker ?? q.topic), { message: 'give a ticker or a topic' })

const kitSchema = z.object({ topic: z.string().min(3).max(200).optional().describe('What the coin should be about; without one, the room picks') })

const briefAction: Action = {
  name: 'METAMONITOR_BRIEF',
  similes: ['whats the meta', 'what is forming on crypto twitter', 'crypto narratives now'],
  description: `What the crypto crowd on X is forming around now: the narratives at forming, revival or running, each with its distinct accounts, quality, organic or coordinated, the odds its crowd grows, age and one line on why. ${usd(PRICES_USD.brief)} a call over x402; free with a holder key. Attention, not price.`,
  examples: [[{ input: {}, output: { status: 'success', brief: 'forming · $EXAMPLE · …' }, explanation: 'The narratives forming, reviving and running now.' }]],
  schema: z.object({}),
  handler: async (agent) => ({ status: 'success', brief: briefText(await clientFor(agent).brief()) }),
}

const checkAction: Action = {
  name: 'METAMONITOR_CHECK',
  similes: ['is there a crowd behind this coin', 'check the narrative', 'read the room'],
  description: `Whether a crowd stands behind a topic or a ticker on crypto X: the best-matching narrative's lifecycle stage, quality, organic or coordinated, the odds its crowd grows, distinct accounts, posts, the top three accounts' share, coins already posted in it and its trend; no handles. ${usd(PRICES_USD.check)} a call over x402; free with a holder key. Not advice to trade.`,
  examples: [[{ input: { ticker: 'PEPE' }, output: { status: 'success', check: '$PEPE → running (…)' }, explanation: 'The crowd behind $PEPE on crypto X.' }]],
  schema: checkSchema,
  handler: async (agent, input) => ({ status: 'success', check: checkText(await clientFor(agent).check(input as z.infer<typeof checkSchema>)) }),
}

const kitAction: Action = {
  name: 'METAMONITOR_KIT',
  similes: ['make a memecoin from the meta', 'coin kit', 'name a coin from crypto twitter'],
  description: `A meme coin kit from the crowd on crypto X: name, line, three tickers cleared against the live ticker index, a picture blueprint and the room it came from. ${usd(PRICES_USD.kit)}, paid before it is made, ready in ${KIT_SECONDS.min} to ${KIT_SECONDS.max} seconds; a kit that fails comes back as house credit on the paying wallet. No promise of returns.`,
  examples: [[{ input: { topic: 'ai agents' }, output: { status: 'success', kit: { name: '…', tickers: ['…'] } }, explanation: 'A coin kit about ai agents.' }]],
  schema: kitSchema,
  handler: async (agent, input) => ({ status: 'success', kit: await clientFor(agent).kit(input as z.infer<typeof kitSchema>) }),
}

export const metamonitorPlugin = {
  name: 'metamonitor',
  methods: {
    metamonitorBrief: async (agent: SolanaAgentKit) => clientFor(agent).brief(),
    metamonitorCheck: async (agent: SolanaAgentKit, q: { ticker?: string; topic?: string }) => clientFor(agent).check(q),
    metamonitorNarratives: async (agent: SolanaAgentKit, f: NarrativeFilters = {}) => clientFor(agent).narratives(f),
    metamonitorEvents: async (agent: SolanaAgentKit, o: { after?: string; stage?: string; limit?: number } = {}) => clientFor(agent).events(o),
    metamonitorKit: async (agent: SolanaAgentKit, o: { topic?: string } = {}) => clientFor(agent).kit(o),
    metamonitorSpentTodayUsd: async (agent: SolanaAgentKit) => clientFor(agent).spentTodayUsd(),
  },
  actions: [briefAction, checkAction, kitAction],
  initialize(): void {},
} satisfies Plugin

export default metamonitorPlugin
