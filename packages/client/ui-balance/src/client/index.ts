/**
 * Balance indicator plugin, browser half: registers the balance bar into the
 * sidebar's `sidebar.brand.extra` seat (below the brand row) and owns a small
 * snapshot store holding the last balance. Refresh triggers are two: the
 * store's `refresh` verb (clicks on the bar), and a session watcher that
 * re-queries whenever a conversation turn ends — detected as the current
 * session's `running` flag flipping true→false.
 *
 * The secret never crosses the wire boundary: the host half proxies the
 * provider balance API at `/api/deepseek-balance`; this half only fetches
 * that same-origin route.
 */
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { BalanceBar } from './BalanceBar.tsx'
import { en, NS, zh, type BalanceKey } from './locales.ts'
import { INITIAL_BALANCE, type BalanceMessage, type BalanceState } from './state.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Balance indicator copy. */
    balance: BalanceKey
  }
}

export type { BalanceBar, BalanceBarProps } from './BalanceBar.tsx'
export type { BalanceMessage, BalanceState } from './state.ts'

/** Required services: the slot registry, dictionaries, and the sessions feed. */
export const inject = ['slots', 'locale', 'sessions']

/**
 * Register the balance bar and the turn-end refresh watcher.
 * @param ctx - Client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-balance: dictionaries')

  const store = createSnapshotStore<BalanceState>(INITIAL_BALANCE)

  /** Parse the provider balance body into a structured failure or the total. */
  const parseBalance = (body: unknown): { balance: number; currency: string } | BalanceMessage => {
    if (typeof body !== 'object' || body === null) return 'unknown'
    const infos = (body as { balance_infos?: unknown }).balance_infos
    if (!Array.isArray(infos) || infos.length === 0) return 'unknown'
    const first = infos[0] as { total_balance?: unknown; currency?: unknown }
    const total = Number(first.total_balance)
    if (!Number.isFinite(total)) return 'unknown'
    return {
      balance: total,
      currency: typeof first.currency === 'string' && first.currency.length > 0 ? first.currency : 'CNY',
    }
  }

  /** Re-query the host proxy and fold the result into the store. */
  const refresh = async (): Promise<void> => {
    store.update((draft) => { draft.status = 'loading' })
    try {
      const res = await fetch('/api/deepseek-balance', { cache: 'no-store' })
      const body = await res.json() as unknown
      if (!res.ok) {
        const message = (typeof body === 'object' && body !== null
          && (body as { error?: string }).error === 'no-api-key')
          ? 'no-key' as const
          : 'upstream' as const
        store.update((draft) => { draft.status = 'error'; draft.message = message })
        return
      }
      const parsed = parseBalance(body)
      if (typeof parsed === 'string') {
        store.update((draft) => { draft.status = 'error'; draft.message = parsed })
        return
      }
      store.update((draft) => {
        draft.status = 'ok'
        draft.balance = parsed.balance
        draft.currency = parsed.currency
        draft.message = null
      })
    } catch {
      store.update((draft) => { draft.status = 'error'; draft.message = 'upstream' })
    }
  }

  // Refresh whenever the CURRENT session's turn ends. The sessions feed is
  // push-based: subscribe to the list snapshot for selection changes, and to
  // the selected session's conversation snapshot for the running flag. Rebinding
  // per selection change is handled by re-running the watch below.
  let lastRunning: boolean | undefined
  let unsubSession: (() => void) | undefined
  const watchSession = (): void => {
    unsubSession?.()
    unsubSession = undefined
    lastRunning = undefined
    const state = ctx.sessions.list.getSnapshot()
    const current = state.current
    if (current === undefined) return
    const binding = ctx.sessions.binding(current)
    if (binding === undefined) return
    const session = binding.session
    lastRunning = session.getSnapshot().running
    unsubSession = session.subscribe(() => {
      const running = session.getSnapshot().running
      if (lastRunning === true && running === false) {
        // A turn just ended: re-query the balance.
        void refresh()
      }
      lastRunning = running
    })
  }
  ctx.effect(() => {
    const unsubList = ctx.sessions.list.subscribe(watchSession)
    watchSession()
    return () => {
      unsubList()
      unsubSession?.()
    }
  }, 'ui-balance: session turn-end watch')

  // Register the bar into the brand-extra seat; a single occupant by
  // declaration, and the seat only renders while the sidebar is wide.
  ctx.slots.inject('sidebar.brand.extra', () => ctx.slots.register({
    name: 'sidebar.brand.extra',
    locale: NS,
    inject: () => ({
      hooks: { balance: store },
      refresh,
    }),
  }, BalanceBar))
}
