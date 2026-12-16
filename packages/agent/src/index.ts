// @metamonitor/agent: the crowd behind a crypto narrative on X and its
// lifecycle stage, for agents. A holder key, or x402 in USDC on Solana from
// the agent's own wallet. The ElizaOS and Solana Agent Kit plugins are built
// on this; it is usable on its own from any TypeScript agent.
export { DEFAULT_BASE_URL, type ClientOptions, type KitOptions, Metamonitor, MetamonitorError, type NarrativeFilters, type Source } from './client.js'
export { ALERT_SIGNATURE_HEADER, verifyAlert, type VerifyOptions } from './alerts.js'
export { briefText, checkArgs, checkText } from './text.js'
export { keypairSigner, paymentTransaction, type PublicKeyLike, solanaPayer, type SolanaSigner, type Web3Like } from './solana.js'
export { decodeJson, encodeJson, type Payer, type PaymentRequired, type PaymentRequirements, paymentRequiredOf, pickSolana, usdOf } from './x402.js'
export { base58Decode, secretKeyBytes } from './base58.js'
export { KIT_SECONDS, PRICES_USD, usd } from './prices.js'
