# @metamonitor/plugin-sak

A Solana Agent Kit plugin: the crowd behind crypto narratives on X and their lifecycle stage, paid from the agent's own wallet.

[metamonitor](https://www.metamonitor.live) watches crypto X, files the stories forming there as narratives, and follows each one through its stages. This plugin lets a Solana Agent Kit agent read the brief, check the crowd behind a topic or a ticker, and order a coin kit made from the room. Each call is paid over [x402](https://www.x402.org) in USDC: the plugin builds the payment, `agent.wallet` signs it, and the facilitator pays the network fee, so the wallet pays no SOL.

<!-- agents-lines:start (written by scripts/agents-manual.ts; do not edit by hand) -->
Each narrative is measured: its lifecycle stage, distinct accounts and posts, quality 0–100, organic or coordinated, and the odds its crowd grows 1.5x in 48h, with that score's graded record.

An attention layer for agent pipelines: a trading agent checks the crowd behind a ticker before it acts, and whether it is organic or coordinated (GET /v1/check); a coin launcher reads what is forming before it names a coin (GET /v1/brief, POST /v1/kit); a content agent finds what is worth a post, a thread, a newsletter or a script, and the posts to cite (GET /v1/brief, GET /v1/narratives/{id}/posts); a research or analytics agent reads how stories form and fade, stage by stage (GET /v1/narratives/{id}, GET /v1/events).
<!-- agents-lines:end -->

## Install

```sh
npm install @metamonitor/plugin-sak
```

It needs `solana-agent-kit` 2, `@solana/web3.js` and `zod`, which an agent built on Solana Agent Kit already has.

```ts
import { SolanaAgentKit } from 'solana-agent-kit'
import metamonitorPlugin from '@metamonitor/plugin-sak'

const agent = new SolanaAgentKit(wallet, rpcUrl, {
  OTHER_API_KEYS: { METAMONITOR_MAX_USD_PER_DAY: '5' },
}).use(metamonitorPlugin)

await agent.methods.metamonitorBrief(agent)
await agent.methods.metamonitorCheck(agent, { ticker: 'PEPE' })
await agent.methods.metamonitorNarratives(agent, { stage: ['forming', 'revival'], quality_min: 40 })
await agent.methods.metamonitorKit(agent, { topic: 'ai agents' })
```

| Method | Action | What comes back |
| --- | --- | --- |
| `metamonitorBrief` | `METAMONITOR_BRIEF` | the narratives forming, reviving and running now, each with its measures and one line on why |
| `metamonitorCheck` | `METAMONITOR_CHECK` | the crowd behind a topic or a ticker: stage and measures, accounts, the top three accounts' share, coins posted, trend |
| `metamonitorKit` | `METAMONITOR_KIT` | a coin kit: name, line, three tickers, a picture blueprint and the room it came from |
| `metamonitorNarratives` | | the narratives live now, with filters |
| `metamonitorEvents` | | stage changes after a cursor |
| `metamonitorSpentTodayUsd` | | what the plugin has paid today (UTC) |

## Settings

In `OTHER_API_KEYS`:

| Key | Default | What it does |
| --- | --- | --- |
| `METAMONITOR_KEY` | none | An mm555 holder's key (made at [metamonitor.live/export](https://www.metamonitor.live/export)): every call free except a kit, which is always paid. |
| `METAMONITOR_MAX_USD_PER_DAY` | 5 | The most the plugin pays in a UTC day, in dollars. A call past it is not paid and throws with its price. |
| `METAMONITOR_BASE_URL` | `https://www.metamonitor.live` | Where the API is. |

A payment is one transaction: a `TransferChecked` of exactly the price the 402 names to metamonitor's wallet, a memo, and the facilitator as fee payer, signed by `agent.wallet`. Every call carries `x-metamonitor-source: sak`.

<!-- agents-manual:start (written by scripts/agents-manual.ts from config; do not edit by hand) -->
## Paying, kits and credit

| Route | USD | What comes back |
| --- | --- | --- |
| GET /v1/brief | $0.10 | the narratives forming, reviving and running now, up to 12, each with stage, crowd size, its measures, age and one line on why |
| GET /v1/check?topic=… or ?ticker=… | $0.25 | the crowd behind a topic or a ticker: accounts, posts, the top three accounts’ share, coins already posted in it, stage, the narrative’s measures and trend |
| POST /v1/kit | $1 | a coin kit: name, line, three tickers cleared against the live index, the picture blueprint, the room it came from and the coins already posted there |
| GET /v1/events | $0.01 | stage changes, oldest first, cursor-paged |
| GET /v1/narratives | $0.015 | the narratives live now with their measures, filterable by kind, stage, domain, ticker, quality and interest, with each row’s top posts on request (include=posts) |
| GET /v1/narratives/{id} | $0.015 | one narrative with its measures, stage history and snapshots |
| GET /v1/narratives/{id}/posts | $0.03 | the posts behind a narrative, with engagement over time |
| alert (from house credit) | $0.05 | one stage change posted to your webhook |

- Three ways in: an mm555 holder's key (free, unlimited), a payment per call in USDC on Solana over x402, or a wallet's house credit spent by signing in with SIWX (sign-in-with-x). A sign-in is good once, at the route it was signed for: sign the challenge that route's 401 or 402 offers.
- A paid call sees live rows. A call with neither key nor payment gets a 402 with the price, and /v1/narratives also answers the free monitor's view: rows that moved in the last 24 hours come back locked, with their stage, how long ago they moved, the price and the route that opens them.
- A kit costs $1, is settled before it is made, and takes 90 to 130 seconds. The call answers 202 with a poll_url; polling it is free (every 10 seconds is enough). A kit that fails (no subject, every take refused, the day's ceiling reached) comes back as $1 of house credit on the wallet that paid. At most 5 kits per wallet per day.
- Paid alerts: top up house credit once ($5 to $100 with POST /v1/credit), register a webhook with a filter on stage, domain or ticker (POST /v1/alerts, signed in with SIWX), and each stage change that matches is posted to it for $0.05, signed with HMAC-SHA256. At most 5 webhooks per wallet and 100 alerts per webhook per day.
- The brief is rebuilt every 10 minutes from the board: one read, no model call. A brief older than 45 minutes is refused with a 503 before any payment is taken.
- Findings are the stages forming, running and revival. candidate is not a finding; crowded is late; decaying and dead are past; tracked is a major ticker and carries no verdict.
- Kit topics are demand we read: the subjects of kits finished in the last hour, with whether each came from a topic or the board, go to our own coin launcher as one of its inputs, and a kit without a topic never takes the subject of one of our launcher's latest coins. The kit itself (name, line, tickers) is not passed on.
- Measured edge, in attention: a story the board calls reaches a median 1.15x the distinct accounts that a random moment on a story its own size reaches over the next 48 hours (2284 calls graded against size-matched controls; 76% beat theirs; as of 2026-12-16, the live figure is in llms.txt). The edge is attention reach; price is not the claim.
- A stage is a reading of a crowd on crypto X, never a forecast of a price. None of this is advice to trade, and a kit is no promise of returns.
<!-- agents-manual:end -->

Built on [@metamonitor/agent](https://www.npmjs.com/package/@metamonitor/agent), which any TypeScript agent can use on its own.

## License

MIT
