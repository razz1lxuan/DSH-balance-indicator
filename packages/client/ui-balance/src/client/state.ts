/** Balance indicator snapshot: the only data the browser half holds. */

/** One structured failure reason (copy keys live in locales.ts). */
export type BalanceMessage = 'no-key' | 'upstream' | 'unknown'

/** Lifecycle status of the balance query. */
export type BalanceStatus = 'loading' | 'ok' | 'error'

/** The plugin-owned balance store snapshot. */
export interface BalanceState {
  status: BalanceStatus
  /** Total balance in the provider currency; null while loading / failed. */
  balance: number | null
  /** Provider-reported currency code (e.g. CNY); null while loading / failed. */
  currency: string | null
  /** Structured failure reason; null while loading / ok. */
  message: BalanceMessage | null
}

/** Initial snapshot: loading, no data. */
export const INITIAL_BALANCE: BalanceState = {
  status: 'loading',
  balance: null,
  currency: null,
  message: null,
}
