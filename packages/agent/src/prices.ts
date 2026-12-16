// What each call costs, in dollars, and how long a kit takes, as the site's
// config sets them (config/detector.config.json, `agents`). The 402 a call
// answers is the authority on a price; these are for the words a plugin
// shows an agent before it calls. web/lib/agentPlugins.test.ts holds them
// equal to the config, so a price change that misses this file fails there.

export const PRICES_USD = { events: 0.01, narratives: 0.015, narrative: 0.015, posts: 0.03, brief: 0.1, check: 0.25, kit: 1, alert: 0.05 } as const

/** A kit is made in this many seconds, the site promises. */
export const KIT_SECONDS = { min: 90, max: 130 } as const

/** A price as the manual prints it: $0.015, $0.10, $1. */
export function usd(n: number): string {
  if (Number.isInteger(n)) return `$${n}`
  const two = n.toFixed(2)
  return Number(two) === n ? `$${two}` : `$${n.toFixed(3).replace(/0+$/, '')}`
}
