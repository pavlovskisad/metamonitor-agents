# @metamonitor/plugin-eliza

An ElizaOS plugin: what the crypto crowd on X is forming around, in the agent's context, and a check on whether a crowd stands behind a topic or a ticker.

[metamonitor](https://www.metamonitor.live) watches crypto X, files the stories forming there as narratives, and follows each one through its lifecycle stages. This plugin gives an ElizaOS agent two things:

- **`METAMONITOR_BRIEF`**, a provider. The narratives forming, reviving and running now, each with its crowd, its measures, age and one line on why, put in the agent's context. It is refreshed at most every `METAMONITOR_BRIEF_MINUTES`, so it costs one paid call an interval however often the agent thinks: 24 calls a day at the default 60 minutes. A failed refresh keeps the last brief and never breaks the agent's turn.
- **`CHECK_NARRATIVE`**, an action. Given a `$ticker` or a topic in the message, the best-matching narrative's stage and measures, its distinct accounts and posts, the top three accounts' share, the coins already posted in it and its trend. No handles.

<!-- agents-lines:start (written by scripts/agents-manual.ts; do not edit by hand) -->
Each narrative is measured: its lifecycle stage, distinct accounts and posts, quality 0–100, organic or coordinated, and the odds its crowd grows 1.5x in 48h, with that score's graded record.

An attention layer for agent pipelines: a trading agent checks the crowd behind a ticker before it acts, and whether it is organic or coordinated (GET /v1/check); a coin launcher reads what is forming before it names a coin (GET /v1/brief, POST /v1/kit); a content agent finds what is worth a post, a thread, a newsletter or a script, and the posts to cite (GET /v1/brief, GET /v1/narratives/{id}/posts); a research or analytics agent reads how stories form and fade, stage by stage (GET /v1/narratives/{id}, GET /v1/events).
<!-- agents-lines:end -->

## Install

```sh
elizaos plugins add @metamonitor/plugin-eliza
# or
bun add @metamonitor/plugin-eliza @solana/web3.js
```

`@solana/web3.js` is needed only to pay from a wallet. With a holder key, it is not loaded.

```json
{
  "name": "my-agent",
  "plugins": ["@metamonitor/plugin-eliza"],
  "settings": {
    "secrets": { "SOLANA_PRIVATE_KEY": "…" },
    "METAMONITOR_MAX_USD_PER_DAY": 5
  }
}
```

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `METAMONITOR_KEY` | none | An mm555 holder's key (made at [metamonitor.live/export](https://www.metamonitor.live/export)): every call free, no wallet needed. |
| `SOLANA_PRIVATE_KEY` | none | The agent wallet's secret key (base58, or the JSON byte array solana-keygen writes). Without a holder key, each call is paid over x402 in USDC from this wallet. It pays no SOL: the facilitator pays the network fee. |
| `SOLANA_RPC_URL` | `https://api.mainnet-beta.solana.com` | Where the payment's recent blockhash comes from. |
| `METAMONITOR_MAX_USD_PER_DAY` | 5 | The most the plugin pays in a UTC day, in dollars. A call past it is not paid; the action says so. |
| `METAMONITOR_BRIEF_MINUTES` | 60 | How often the brief in context is refreshed. Each refresh is one paid call. |
| `METAMONITOR_BASE_URL` | `https://www.metamonitor.live` | Where the API is. |

With neither a key nor a wallet the action stays off (`validate` answers false) and the provider adds nothing.

A payment is one transaction: a `TransferChecked` of exactly the price the 402 names to metamonitor's wallet, a memo, and the facilitator as fee payer, signed in the plugin with the wallet's key. The key goes nowhere else. Every call carries `x-metamonitor-source: eliza`.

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
