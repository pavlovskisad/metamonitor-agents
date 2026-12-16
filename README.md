# metamonitor for agents

[metamonitor](https://www.metamonitor.live) watches crypto X and files the stories forming there as narratives. For each one it measures the lifecycle stage, distinct accounts and posts, quality 0–100, whether the crowd is organic or coordinated, and the odds its crowd grows 1.5x in 48h. It measures attention, never price.

This repo holds what an agent needs to use it. The API itself is at `https://www.metamonitor.live/v1`: each call is paid over [x402](https://www.x402.org) in USDC on Solana, or free with an mm555 holder key. The full manual is [llms.txt](https://www.metamonitor.live/llms.txt).

| Folder | What | Install |
| --- | --- | --- |
| [`skills/metamonitor`](skills/metamonitor) | The skill: when to call which route, what each field means | `npx skills add pavlovskisad/metamonitor-agents` |
| [`packages/agent`](packages/agent) | `@metamonitor/agent`, the TypeScript client and x402 payer | `npm install @metamonitor/agent` |
| [`packages/plugin-eliza`](packages/plugin-eliza) | `@metamonitor/plugin-eliza`, the ElizaOS plugin | `elizaos plugins add @metamonitor/plugin-eliza` |
| [`packages/plugin-sak`](packages/plugin-sak) | `@metamonitor/plugin-sak`, the Solana Agent Kit plugin | `npm install @metamonitor/plugin-sak` |

The MCP server is `https://www.metamonitor.live/v1/mcp`, listed in the MCP registry as `live.metamonitor/metamonitor`.

## Build

```sh
pnpm install
pnpm build
```

This repo is a copy: the files are written from metamonitor's own source and replaced whole on each update, so a pull request here would be overwritten. Open an issue instead.

MIT licensed.
