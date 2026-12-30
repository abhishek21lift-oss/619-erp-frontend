# 619 ERP Frontend

Next.js (App Router) frontend for MY PT STUDIO: studio app, member portal, and platform console.

## Requirements

- Node.js >= 22.12
- npm (lockfile is committed)

## Setup

```bash
npm ci
cp .env.example .env.local   # fill the API URL and any provider keys
npm run dev
```

`npm run dev` and `npm run build` use `--webpack`. Do not switch to Turbopack without checking the Next.js docs shipped in `node_modules/next/dist/docs/`.

`src/proxy.ts` verifies the httpOnly access cookie. Set `JWT_PUBLIC_KEY` to the backend's RS256 public key (preferred — no signing secret in the frontend). Legacy HS256 setups can still set `JWT_SECRET` to the same value as the backend. Without either, signed-in requests redirect to `/login`.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit/component tests |
| `npm run lint` | ESLint |
| `npm run e2e` | Playwright end-to-end tests |
| `npm run api-contract` | API contract check |

Playwright needs the backend and a signed-in test session; the backend repo's `npm run e2e:setup` prepares it.

## Notes

- Shared UI lives in `src/components/ui` (`PageHero`, `PageContainer`, `Card`, `KpiCard`, `StatCard`, etc.). Use it instead of building page-specific primitives.
- `design-prototypes/` is non-shipping; do not put prototypes in `public/`.
- Do not commit `.env.local` or any secret.
