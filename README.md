# Zeta

**Zeta is an unofficial build of [Theta](https://github.com/osogdata/theta) —
more or less Theta, but sovereign.** It is an independent fork of the Theta
mobile app (the unofficial Android build `dk.zeta.app`, "Zeta"), rebranded and
stripped of US-owned services (Firebase, Sentry, EAS). Zeta is **not** built,
signed or endorsed by the Theta project (theta.dk / Os & Data FMBA); the
rebrand is explained in [TRADEMARKS.md](TRADEMARKS.md). The upstream project's
own pages — [om.theta.dk](https://om.theta.dk) (Danish, with an
[English version](https://om.theta.dk/en)) — describe the original.

All Zeta changes to the upstream code were written 100% by GLM v5.3 Flash
(Z.ai), running on Hetzner Cloud infrastructure.

**A new digital home for communities and public debate.** Zeta is where
associations, local groups, parent groups, patient associations and hobby
networks gather around posts, messages and events.

Upstream Theta is non-profit and democratically owned. It is an initiative of
Os & Data, a cooperative that has studied social media for ten years, and is
supported by a coalition of Danish foundations working for civil society's
digital sovereignty. The aim is democratic digital infrastructure for civil
society: a place to organise, coordinate and share knowledge that isn't built
to maximise time spent.

The app is in Danish, English and Greenlandic. This repository is the fork's
source, published under the AGPL so that the people who use it can see how it
works.

> **Status.** This is the code the unofficial build is cut from. It builds and
> runs locally (below), but self-hosting is not supported and outside
> contributions are not accepted; see [Contributing](#contributing).

## Stack

| | |
|---|---|
| **Frontend** | Next.js (App Router), React, TypeScript, Tailwind, TanStack Query |
| **Mobile** | Expo / React Native (iOS and Android): native screens plus WebViews of the web app |
| **Backend** | Fastify, TypeScript on `node --experimental-strip-types` |
| **Database** | PostgreSQL, Drizzle ORM, row-level security |
| **Jobs** | pg-boss; the queue is a schema in the same database |
| **Contract** | Zod → OpenAPI → a generated, branded TypeScript client |
| **Mail** | Resend's HTTP API in production; SMTP (nodemailer) as the alternative transport |
| **Push** | Web Push (VAPID) for the browser, Expo push for the app |
| **Files** | S3-compatible object storage; images resized with sharp, video transcoded by the backend's own worker |
| **Identity** | Email with a password or a one-time code; MitID (via an OIDC broker) for verified profiles |

## Layout

```
backend/        Fastify service, Drizzle schema, and jobs
  src/schemas/    Zod, the source of every wire shape
  src/routes/     /api/v1, the only surface the frontend speaks
  src/data/       the repository chokepoint; all SQL lives here
  src/db/         schema, migrations, RLS, the visibility predicate
  src/modules/    domain logic: content, groups, notifications, mail, uploads
next-app/       the Next.js app
mobile/         the Expo app (its own pnpm workspace)
packages/
  api-client/     generated from openapi.json, never edited by hand
scripts/        CI contract gates, the publishability check, dev tooling
docs/           i18n and accessibility notes
```

Each of `backend/`, `next-app/`, `mobile/` and `scripts/` has its own README.
[`CONVENTIONS.md`](CONVENTIONS.md) holds the project conventions, for people
and coding agents alike.

## Getting started

You need **Node 22+**, **pnpm 10** (`corepack enable` picks the pinned version)
and **Docker** (or Podman) for Postgres.

```bash
docker compose up -d                 # Postgres 17 on 127.0.0.1:5432
pnpm install                         # root workspace: next-app + packages/*
cd backend && pnpm install           # backend is its own workspace root
cp .env.example .env                 # works as-is locally (dev keys, loopback only)
pnpm db:migrate
pnpm db:seed                         # made-up people, groups and posts (local only)
pnpm dev                             # API on :4000
```

In a second terminal:

```bash
cd next-app && pnpm dev              # web on :3000, talks to :4000
```

Open <http://localhost:3000> and log in as `mette@theta.test` (or any other
seeded `*@theta.test` address) with the password `theta-test-1234`.

The mobile app is a separate workspace; see [`mobile/README.md`](mobile/README.md).

`backend/` is deliberately a separate pnpm workspace root. Sharing one store
put two major versions of vitest in the same place and broke the frontend's
types; the split is load-bearing, not an accident.

Mail is off by default (`THETA_EMAILS_ENABLED=0`). MitID, push notifications,
error reporting and calls need accounts with third-party services;
`backend/.env.example` documents every variable and what it is for.

## Testing

```bash
cd backend && pnpm test              # the backend suite, against a real Postgres
cd next-app && pnpm test             # component tests
pnpm contract:check                  # the four API contract gates
scripts/check-publishable.sh         # nothing internal or secret in the tracked tree
```

The backend suite needs a Postgres it may create and drop databases in; see
[`backend/README.md`](backend/README.md) for the variables.

## Contributing

**Outside contributions are not accepted.** Issues and pull requests are
closed on this fork. Upstream intends to open up, and upstream's
[CONTRIBUTING.md](https://github.com/osogdata/theta/blob/main/CONTRIBUTING.md)
says what has to be in place first.

## Licence

Zeta is free software under the [GNU Affero General Public License](LICENSE),
version 3 or any later version (`AGPL-3.0-or-later`). If you run a modified
version as a network service, the AGPL requires you to offer its source to the
people who use it. Third-party notices are in [NOTICE](NOTICE). The Zeta name
and the Theta name and logos are not covered by the licence; see
[TRADEMARKS.md](TRADEMARKS.md).
