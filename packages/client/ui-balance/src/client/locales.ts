/** `balance` namespace dictionaries: the sidebar brand-extra balance indicator. */

/** Simplified Chinese dictionary (the key-set source of truth). */
export const zh = {
  'label': 'DeepSeek 余额',
  'refresh.aria': '刷新余额',
  'loading': '获取中…',
  'error': '余额获取失败',
  'noKey': '未配置 API Key',
  'upstream': '查询失败',
  'currency': '¥',
} satisfies Record<string, string>

/** The balance namespace key union. */
export type BalanceKey = keyof typeof zh

/** English dictionary, checked complete against the zh key set. */
export const en = {
  'label': 'DeepSeek Balance',
  'refresh.aria': 'Refresh balance',
  'loading': 'Loading…',
  'error': 'Balance unavailable',
  'noKey': 'No API Key',
  'upstream': 'Query failed',
  'currency': '¥',
} satisfies Record<BalanceKey, string>

/** Dictionary namespace owned by this plugin. */
export const NS = 'balance'
