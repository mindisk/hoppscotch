import { platform } from "~/platform"
import * as E from "fp-ts/Either"

// Mirrors the backend validateUrl regex (packages/hoppscotch-backend/src/utils.ts).
// Keep these in sync — the backend rejects PROXY_APP_URL values that don't match.
export const PROXY_URL_REGEX = /^(http|https):\/\/[^ "]+$/

export const isValidProxyUrl = (value: string): boolean =>
  PROXY_URL_REGEX.test(value)

export const PUBLIC_HOPP_PROXY_URL = "https://proxy.hoppscotch.io/"

// A self-hosted instance sets VITE_PROXY_FALLBACK_URL so that the app never
// falls back to the public proxy, which would see every proxied request.
// An invalid value throws: a silent fallback to the public proxy is the leak
// this variable exists to prevent.
export const resolveFallbackProxyUrl = (configured?: string): string => {
  if (!configured) return PUBLIC_HOPP_PROXY_URL

  if (!isValidProxyUrl(configured)) {
    throw new Error(
      `VITE_PROXY_FALLBACK_URL is not a valid http(s) URL: "${configured}"`
    )
  }

  return configured
}

// Used when the backend gives no valid proxy URL, and before settings load.
export const DEFAULT_HOPP_PROXY_URL = resolveFallbackProxyUrl(
  import.meta.env.VITE_PROXY_FALLBACK_URL
)

// Get default proxy URL from platform or return default.
// Validates the server response so a legacy/empty DB row or a bad env-sync
// can't seed buildDefaultSettings() with junk that would then bypass the
// store-side validation in KernelInterceptorProxyStore.
export const getDefaultProxyUrl = async () => {
  const proxyAppUrl = platform?.infra?.getProxyAppUrl

  if (proxyAppUrl) {
    const res = await proxyAppUrl()

    if (E.isRight(res) && isValidProxyUrl(res.right.value)) {
      return res.right.value
    }

    return DEFAULT_HOPP_PROXY_URL
  }

  return DEFAULT_HOPP_PROXY_URL
}
