import { afterEach, describe, expect, it, vi } from "vitest"
import * as E from "fp-ts/Either"

const getProxyAppUrl = vi.fn()

vi.mock("~/platform", () => ({
  platform: { infra: { getProxyAppUrl } },
}))

const PUBLIC = "https://proxy.hoppscotch.io/"
const LOCAL = "http://localhost:9159/"

// DEFAULT_HOPP_PROXY_URL is computed when the module loads,
// so each case loads a fresh copy after it sets the env variable.
const loadModule = async (fallback?: string) => {
  vi.resetModules()
  if (fallback !== undefined) vi.stubEnv("VITE_PROXY_FALLBACK_URL", fallback)
  return import("../proxyUrl")
}

afterEach(() => {
  vi.unstubAllEnvs()
  getProxyAppUrl.mockReset()
})

describe("resolveFallbackProxyUrl", () => {
  it("returns the public proxy when no value is configured", async () => {
    const { resolveFallbackProxyUrl } = await loadModule()
    expect(resolveFallbackProxyUrl(undefined)).toBe(PUBLIC)
    expect(resolveFallbackProxyUrl("")).toBe(PUBLIC)
  })

  it("returns the configured URL when it is valid", async () => {
    const { resolveFallbackProxyUrl } = await loadModule()
    expect(resolveFallbackProxyUrl(LOCAL)).toBe(LOCAL)
  })

  it("throws for an invalid URL instead of using the public proxy", async () => {
    const { resolveFallbackProxyUrl } = await loadModule()
    expect(() => resolveFallbackProxyUrl("localhost:9159")).toThrow(
      /VITE_PROXY_FALLBACK_URL/
    )
  })
})

describe("DEFAULT_HOPP_PROXY_URL", () => {
  it("is the public proxy when VITE_PROXY_FALLBACK_URL is empty", async () => {
    const { DEFAULT_HOPP_PROXY_URL } = await loadModule("")
    expect(DEFAULT_HOPP_PROXY_URL).toBe(PUBLIC)
  })

  it("is VITE_PROXY_FALLBACK_URL when it is set", async () => {
    const { DEFAULT_HOPP_PROXY_URL } = await loadModule(LOCAL)
    expect(DEFAULT_HOPP_PROXY_URL).toBe(LOCAL)
  })

  it("makes the module fail to load when VITE_PROXY_FALLBACK_URL is invalid", async () => {
    await expect(loadModule("localhost:9159")).rejects.toThrow(
      /VITE_PROXY_FALLBACK_URL/
    )
  })
})

describe("getDefaultProxyUrl", () => {
  it("uses the configured fallback when the backend call fails", async () => {
    getProxyAppUrl.mockResolvedValue(E.left("PROXY_APP_URL_FETCH_FAILED"))
    const { getDefaultProxyUrl } = await loadModule(LOCAL)
    await expect(getDefaultProxyUrl()).resolves.toBe(LOCAL)
  })

  it("uses the configured fallback when the backend value is invalid", async () => {
    getProxyAppUrl.mockResolvedValue(E.right({ value: "" }))
    const { getDefaultProxyUrl } = await loadModule(LOCAL)
    await expect(getDefaultProxyUrl()).resolves.toBe(LOCAL)
  })

  it("prefers a valid backend value over the fallback", async () => {
    getProxyAppUrl.mockResolvedValue(E.right({ value: "http://backend:9159/" }))
    const { getDefaultProxyUrl } = await loadModule(LOCAL)
    await expect(getDefaultProxyUrl()).resolves.toBe("http://backend:9159/")
  })
})
