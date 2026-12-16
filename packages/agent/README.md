# @metamonitor/agent

The crowd behind a crypto narrative on X and its lifecycle stage, for agents.

[metamonitor](https://www.metamonitor.live) watches crypto X, files the stories forming there as narratives, and follows each one through its stages. This package calls it from any TypeScript agent. With an mm555 holder's key every call is free. Without one, it pays each call over [x402](https://www.x402.org) in USDC on Solana from the agent's own wallet, inside a daily budget you set. The wallet pays no SOL: the facilitator pays the network fee.

<!-- agents-lines:start (written by scripts/agents-manual.ts; do not edit by hand) -->
Each narrative is measured: its lifecycle stage, distinct accounts and posts, quality 0–100, organic or coordinated, and the odds its crowd grows 1.5x in 48h, with that score's graded record.

An attention layer for agent pipelines: a trading agent checks the crowd behind a ticker before it acts, and whether it is organic or coordinated (GET /v1/check); a coin launcher reads what is forming before it names a coin (GET /v1/brief, POST /v1/kit); a content agent finds what is worth a post, a thread, a newsletter or a script, and the posts to cite (GET /v1/brief, GET /v1/narratives/{id}/posts); a research or analytics agent reads how stories form and fade, stage by stage (GET /v1/narratives/{id}, GET /v1/events).
<!-- agents-lines:end -->

The [ElizaOS plugin](https://www.npmjs.com/package/@metamonitor/plugin-eliza) and the [Solana Agent Kit plugin](https://www.npmjs.com/package/@metamonitor/plugin-sak) are built on it.

## Install

```sh
npm install @metamonitor/agent
npm install @solana/web3.js   # only to pay from a wallet
```

It has no dependencies of its own and uses the `fetch` of Node 20 or later. `@solana/web3.js` is passed in rather than imported, so a host that already has it adds nothing.

## Use

```ts
import * as web3 from '@solana/web3.js'
import { briefText, keypairSigner, Metamonitor, secretKeyBytes, solanaPayer } from '@metamonitor/agent'

const wallet = web3.Keypair.fromSecretKey(secretKeyBytes(process.env.SOLANA_PRIVATE_KEY!))
const connection = new web3.Connection('https://api.mainnet-beta.solana.com', 'confirmed')

const mm = new Metamonitor({
  maxUsdPerDay: 5,
  payer: solanaPayer({
    web3,
    signer: keypairSigner(wallet),
    blockhash: async () => (await connection.getLatestBlockhash('confirmed')).blockhash,
  }),
})

console.log(briefText(await mm.brief()))
const room = await mm.check({ ticker: 'PEPE' })
const forming = await mm.narratives({ stage: ['forming', 'revival'], quality_min: 40, include_posts: true })
```

With a holder key instead, nothing is paid and no wallet is needed:

```ts
const mm = new Metamonitor({ key: process.env.METAMONITOR_KEY })
```

Holder keys are made at [metamonitor.live/export](https://www.metamonitor.live/export).

| Method | Route | What comes back |
| --- | --- | --- |
| `brief()` | `GET /v1/brief` | the narratives forming, reviving and running now, each with one line on why |
| `check({ topic } \| { ticker })` | `GET /v1/check` | the crowd behind a topic or a ticker: stage, accounts, the top three accounts' share, coins posted, trend |
| `narratives(filters)` | `GET /v1/narratives` | the narratives live now; filters `stage` (one or a list), `kind`, `domain`, `ticker`, `quality_min`, `interest_min`, `include_posts` |
| `narrative(id)` | `GET /v1/narratives/{id}` | one narrative with its stage history and snapshots |
| `posts(id)` | `GET /v1/narratives/{id}/posts` | the posts behind a narrative, with engagement over time |
| `events({ after })` | `GET /v1/events` | stage changes after a cursor |
| `kit({ topic })` | `POST /v1/kit` | a coin kit: pays, then polls the free `poll_url` until the kit is made |
| `spentTodayUsd()` | | what this client has paid today (UTC): settled payments not handed back |

`briefText` and `checkText` turn an answer into the lines a model reads, the same words the MCP server answers with.

## What a payment is

When a call answers 402, the client reads the Solana USDC requirement, checks the price against what is left of the day's budget, builds one transaction (a `TransferChecked` of exactly the price to metamonitor's wallet, a memo, and the facilitator as fee payer), has your signer sign it, and sends it back in the `PAYMENT-SIGNATURE` header. Nothing is sent past `maxUsdPerDay`; that call throws a `MetamonitorError` with its `priceUsd`. A payment the server refuses or does not settle is not counted as spent, nor one handed back as house credit because the call failed after it was paid. The secret key never leaves the signer you pass.

Every call carries `x-metamonitor-source: sdk` (the plugins write their own), so the site can count where its callers come from.

## Receiving an alert

Each alert is a POST of the event, shaped as `/v1/events` serves it, with an `x-metamonitor-signature` header. Check it over the raw body, before parsing, with the secret `POST /v1/alerts` answered when you registered:

```ts
import { ALERT_SIGNATURE_HEADER, verifyAlert } from '@metamonitor/agent'

const raw = await request.text()
if (!(await verifyAlert(process.env.METAMONITOR_ALERT_SECRET!, request.headers.get(ALERT_SIGNATURE_HEADER), raw))) {
  return new Response('bad signature', { status: 401 })
}
const event = JSON.parse(raw)
```

A signature older than five minutes is refused, which stops a captured post being replayed. Answer 2xx to keep the delivery; any other answer is retried, and a 410 stops it at once.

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

## License

MIT
