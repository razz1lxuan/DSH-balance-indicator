/**
 * Balance indicator plugin, host half: owns the only privileged operation —
 * resolving the DeepSeek API key and proxying the official balance endpoint.
 * The browser half never sees the key: it fetches this same-origin route and
 * receives the balance JSON.
 *
 * The route deliberately mirrors how the provider is reached elsewhere: the
 * credential reference is `DEEPSEEK_API_KEY` (the llm-deepseek default) and
 * the endpoint base honors `$DEEPSEEK_BASE_URL` before the public API, so a
 * deployment pointing its agent at an internal gateway reads the same balance
 * the gateway serves.
 */
import type { Context } from '@deepseek-ai/cordis'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'

/** Public API default, matching @deepseek-ai/dsh-llm-deepseek. */
const PUBLIC_BASE_URL = 'https://api.deepseek.com'

/** Environment variable naming the provider endpoint, same as llm-deepseek. */
const BASE_URL_ENV = 'DEEPSEEK_BASE_URL'

/**
 * Read the provider endpoint override from the launching environment. The
 * client build face pins `process.env` to its own vocabulary, so the host
 * half reads through an explicit record cast.
 */
function providerBaseURL(): string {
  const override = (process.env as Record<string, string | undefined>)[BASE_URL_ENV]
  return override !== undefined && override.length > 0 ? override : PUBLIC_BASE_URL
}

/** The credential reference resolved per request (the provider's default). */
const API_KEY_REF = credentialRef('DEEPSEEK_API_KEY')

/** Stable Cordis plugin name. */
export const name = 'client-ui-balance'

/** Services required: the route registry and the credential seam. */
export const inject = ['webServer', 'credentials']

/**
 * Register the same-origin balance proxy.
 * @param ctx - Host plugin context.
 */
export function apply(ctx: Context): void {
  const route: WebRoute = {
    kind: 'exact',
    path: '/api/deepseek-balance',
    handler: async (_req, res) => {
      const credentials = ctx.get('credentials')
      const hit = credentials === undefined ? undefined : await credentials.resolve(API_KEY_REF)
      if (hit === undefined || hit.value.length === 0) {
        res.writeHead(503, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ok: false, error: 'no-api-key' }))
        return
      }
      const baseURL = providerBaseURL()
      try {
        const upstream = await fetch(`${baseURL}/user/balance`, {
          headers: { authorization: `Bearer ${hit.value}` },
        })
        const body = await upstream.text()
        res.writeHead(upstream.status, {
          'content-type': 'application/json',
          'cache-control': 'no-store',
        })
        res.end(body)
      } catch (error) {
        res.writeHead(502, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          ok: false,
          error: 'upstream-failed',
          message: error instanceof Error ? error.message : String(error),
        }))
      }
    },
  }
  ctx.effect(() => ctx.webServer.register(route), 'ui-balance: /api/deepseek-balance route')
}
