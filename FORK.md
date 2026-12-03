# About this fork

This is a fork of [hoppscotch/hoppscotch](https://github.com/hoppscotch/hoppscotch).
It runs as a self-hosted Hoppscotch on one machine, for local API testing.
The work is on branch `local-proxy-fallback`. The `main` branch is not changed.

## Why the fork exists

Upstream Hoppscotch sends proxied requests to the public proxy
`https://proxy.hoppscotch.io/` when it does not have another proxy URL.
The public proxy receives the full request: URL, headers, tokens and body.

A self-hosted instance can set `PROXY_APP_URL` on the backend, and the app then
uses that URL. But the app still falls back to the public proxy in two cases:

1. The app cannot get the URL from the backend (the backend is down or slow).
2. The settings have not loaded yet. The first value in memory is the public proxy.

The URL is fixed in the code, in
`packages/hoppscotch-common/src/helpers/proxyUrl.ts`, and no setting changes it.
For an instance that must never send requests to a third party, this fallback is not acceptable.

## What the fork changes

The app reads the fallback proxy URL from a new variable, `VITE_PROXY_FALLBACK_URL`.

| `VITE_PROXY_FALLBACK_URL` | Fallback proxy |
|---|---|
| not set or empty | `https://proxy.hoppscotch.io/` (upstream behaviour) |
| a valid `http(s)://` URL | that URL |
| an invalid value | the app stops with an error, and does not use the public proxy |

The all-in-one container copies the `VITE_*` variables into the app when it starts,
so you set the variable at runtime. You do not need to rebuild the image to change it.
This works because the variable is listed in `.env.example`: the build only creates
runtime placeholders for the keys in that file.

Also set `PROXY_APP_URL` on the backend. If it is not set, the backend itself
gives the app `https://proxy.hoppscotch.io` as the proxy URL
(`packages/hoppscotch-backend/src/infra-config/helper.ts`), and the fallback is never used.

Changed files:

- `packages/hoppscotch-common/src/helpers/proxyUrl.ts`: the fallback logic.
- `packages/hoppscotch-common/src/helpers/__tests__/proxyUrl.spec.ts`: unit tests.
- `packages/hoppscotch-common/src/vite-envs.d.ts`: the type for the new variable.
- `.env.example`: the new variable, with a description.

The change is small and general. If upstream accepts it as a pull request, this fork is no longer necessary.

## Build the image from source

Requirements: Docker with at least 4 CPUs and 4 GB of memory for the build.
The first build takes a long time. Later builds use the Docker cache.

```sh
git clone https://github.com/mindisk/hoppscotch.git
cd hoppscotch
git switch local-proxy-fallback

# Required: the frontend build reads VITE_BASE_URL from .env (upstream CI does the same).
# Without it, the build fails with "Cannot read properties of undefined (reading 'endsWith')".
# The example values are placeholders; the container replaces them at startup.
cp .env.example .env

# All-in-one image: app, admin dashboard and backend in one container
docker build -f prod.Dockerfile --target aio -t hoppscotch-local:latest .
```

Then run it as the upstream AIO image, and add the fallback variable:

```sh
VITE_PROXY_FALLBACK_URL=http://localhost:9159/   # your own Proxyscotch
PROXY_APP_URL=http://localhost:9159              # the same proxy, given by the backend
```

Run your own proxy with the upstream image `hoppscotch/proxyscotch` (port 9159).
The database migrations are not automatic. Before the first start, and after an upgrade, run
`pnpm exec prisma migrate deploy` in `/dist/backend` of the image.

## Run the unit tests

```sh
docker run --rm -v "$PWD":/repo -w /repo node:24-bookworm sh -c '
  corepack enable &&
  pnpm install --frozen-lockfile --filter "@hoppscotch/common..." ;
  cd packages/hoppscotch-common &&
  pnpm exec vitest --run src/helpers/__tests__/proxyUrl.spec.ts'
```

The `postinstall` step of `@hoppscotch/common` can fail in this container. The unit tests do not need it.

## Update to a new upstream release

```sh
git fetch upstream --tags
git switch local-proxy-fallback
git merge <new-release-tag>      # for example 2026.12.0
```

Check that `proxyUrl.ts` still has the change, run the unit tests, then build the image again.
