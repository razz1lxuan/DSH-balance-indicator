/**
 * BalanceBar: the DeepSeek account balance indicator rendered below the
 * sidebar brand row. A gradient progress bar whose fill width tracks the
 * balance against a 50-currency-unit full bar, and whose hue runs from red
 * (residual, <=10) through to blue (healthy, >=50). Clicking the bar
 * re-queries; the plugin also refreshes after each conversation turn ends.
 *
 * The data arrives through the injected `useBalance` selector hook backed by
 * the plugin-owned snapshot store; `refresh` is the same store-writer the
 * session watcher calls, so a click and a turn-end land on one code path.
 */
import { useCallback, useEffect } from 'react'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots'
import type { BalanceState } from './state.ts'
import type { BalanceKey } from './locales.ts'
import css from './BalanceBar.module.css'

export interface BalanceBarProps {
  /** Snapshot selector hook over the plugin's balance store. */
  useBalance: SnapshotSelectorHook<BalanceState>
  /** Re-query the balance and update the store. */
  refresh: () => Promise<void>
  /** Locale seat for this namespace. */
  t: (key: BalanceKey) => string
}

/** Full-bar balance: balances at or above this render a full blue bar. */
const FULL_BAR = 50
/** Below this balance the bar reads as residual red. */
const LOW_EDGE = 10
/** Healthy hue (blue). */
const HEALTHY_HUE = 220
/** Residual hue (red). */
const LOW_HUE = 0

/** Interpolate the bar hue from residual red to healthy blue by balance. */
function hueFor(balance: number): number {
  if (balance >= FULL_BAR) return HEALTHY_HUE
  if (balance <= LOW_EDGE) return LOW_HUE
  const t = (balance - LOW_EDGE) / (FULL_BAR - LOW_EDGE)
  return Math.round(LOW_HUE + t * (HEALTHY_HUE - LOW_HUE))
}

/** Fill width (0-100%) against the full-bar balance. */
function widthPercent(balance: number): number {
  if (balance <= 0) return 0
  return Math.min(balance / FULL_BAR, 1) * 100
}

/**
 * Render the balance indicator bar.
 * @param props - store hook, refresh verb, and locale seat.
 * @returns the clickable gradient bar (or a muted status line while loading / errored).
 */
export function BalanceBar({ useBalance, refresh, t }: BalanceBarProps) {
  const state = useBalance(s => s)

  const handleRefresh = useCallback(() => { void refresh() }, [refresh])

  // Load once on mount; subsequent refreshes are driven by the session
  // watcher (apply()) and by clicks.
  useEffect(() => {
    void refresh()
  }, [refresh])

  if (state.status === 'loading') {
    return (
      <div className={css.root} data-status="loading">
        <span className={css.label}>{t('label')}</span>
        <div className={css.track}>
          <div className={css.fill} data-status="loading" />
        </div>
        <span className={css.amount}>{t('loading')}</span>
      </div>
    )
  }

  if (state.status === 'error' || state.balance === null) {
    const message = state.status === 'error'
      ? state.message === 'no-key' ? t('noKey')
        : state.message === 'upstream' ? t('upstream')
          : t('error')
      : t('loading')
    return (
      <button
        type="button"
        className={css.root}
        data-status="error"
        onClick={handleRefresh}
        aria-label={`${t('label')} — ${message}`}
      >
        <span className={css.label}>{t('label')}</span>
        <div className={css.track}>
          <div className={css.fill} data-status="error" style={{ width: '6%' }} />
        </div>
        <span className={css.amount}>{message}</span>
      </button>
    )
  }

  const hue = hueFor(state.balance)
  const width = widthPercent(state.balance)
  const amount = `${state.currency ?? t('currency')}${state.balance.toFixed(2)}`

  return (
    <button
      type="button"
      className={css.root}
      onClick={handleRefresh}
      title={t('refresh.aria')}
      aria-label={`${t('label')}: ${amount}`}
    >
      <span className={css.label}>{t('label')}</span>
      <div className={css.track}>
        <div
          className={css.fill}
          style={{
            width: `${width}%`,
            background: `linear-gradient(90deg, hsl(${hue} 85% 38%), hsl(${hue} 92% 58%))`,
          }}
        />
      </div>
      <span className={css.amount}>{amount}</span>
    </button>
  )
}
