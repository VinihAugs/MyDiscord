# YODA COMMS

[Português brasileiro](README.pt-BR.md) · [Production](https://mymy-ruddy.vercel.app)

Temporary invitation-based rooms for text, voice, webcam and screen sharing. [Midnight Violet](docs/redesign/README.md) uses an original waveform mark and a responsive call stage. Participants choose a nickname; there are no user accounts.

![Room interface captured from the local application](docs/screenshots/room.png)

Actual local UI capture with fictitious participants and an isolated test database. [Mobile landing capture](docs/screenshots/landing-mobile.png).

## Implemented features

- Up to eight participants per room, with a 45-second presence lease.
- Text chat, microphone audio, simultaneous webcam and screen sharing. Screen audio depends on the browser and selected capture source.
- Separate local volume for each participant's voice and screen audio, master headphone volume, microphone gain and local mute.
- Microphone replacement during a call; output selection and noise suppression when supported by the browser.
- Speaking indicators, fullscreen video and locally processed webcam backgrounds: original, blur, map image or uploaded image.
- MediaPipe runtime/models served from the application; background images are processed in the current tab.

## Architecture and decisions

```mermaid
flowchart LR
    A[Browser A] -->|HTTPS: room membership, chat, SDP, ICE| API[Next.js Route Handlers]
    B[Browser B] -->|HTTPS polling every 1.5 seconds| API
    API -->|Transactions and room row locks| DB[(PostgreSQL)]
    A <-->|WebRTC audio and video| B
    A <-.->|Optional relay| TURN[TURN server]
    TURN <-.-> B
    A -->|Authenticated ICE configuration| ICE[POST /api/ice]
```

Next.js App Router hosts the UI and APIs. PostgreSQL stores rooms, participants, text and signaling events. Each room operation runs in a transaction with a row lock, so capacity checks and departure handling use a consistent membership view. SQL values are parameterized. Migrations use an advisory lock and checksums; applied migrations must not be edited.

WebRTC uses a mesh: each participant connects to every other participant. Perfect negotiation handles competing offers, pending ICE candidates are queued, and failed or persistently disconnected connections request an ICE restart. Explicit stream identifiers distinguish camera, screen and voice. Web Audio graphs handle outgoing microphone gain and independent incoming audio levels. Media tracks and peer listeners are released when leaving.

Polling is retained to work with the existing serverless deployment without adding a persistent signaling service. A healthy client makes approximately 40 poll requests per minute; eight clients make approximately 320, excluding sends. These are arithmetic estimates from the configured interval, not measured capacity. Poll requests do not overlap. The client displays the latest 500 chat messages; the room's full chat remains in the database until room deletion.

## Stack and structure

Node.js 22, Next.js 16, React 19, strict TypeScript, PostgreSQL (`pg`), WebRTC, Web Audio, MediaPipe Selfie Segmentation and Lucide. Exact resolved dependency versions are in `package-lock.json`.

```text
app/                 page, styles, layout and HTTP endpoints
components/          media controls and accessible modal
lib/                 room rules, protocol, request guards and media utilities
db/migrations/       additive PostgreSQL migrations
scripts/             migrations and local MediaPipe asset copying
tests/               Node test runner, media doubles and PGlite integration
.github/workflows/   installation, typecheck, lint, tests and production build
docs/                audit, asset inventory and manual validation
public/maps/         existing map artwork; rights require confirmation
```

## Local development

Use Node.js 22.18 or newer within the 22.x line (tests import erasable TypeScript directly) and a separate development PostgreSQL database.

```bash
git clone https://github.com/VinihAugs/MyDiscord.git
cd MyDiscord
npm ci
```

Copy `.env.example` to `.env.local` (`Copy-Item .env.example .env.local` in PowerShell, or `cp .env.example .env.local` in a POSIX shell), configure the database, then run:

```bash
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`. Camera, microphone and screen capture require a secure context: HTTPS in deployment, or localhost during development. Dev and build scripts copy the pinned MediaPipe assets into the ignored `public/segmentation/` directory.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Required PostgreSQL connection string; `POSTGRES_URL` is an alternative. Preserve the provider's TLS parameters. |
| `DATABASE_URL_UNPOOLED` | Optional direct connection for migrations; otherwise uses the runtime connection. |
| `TURN_URL` | Optional comma-separated `turn:` / `turns:` URLs. |
| `TURN_SECRET` | Server-only coturn-compatible shared secret. Configure together with `TURN_URL`. |

Never prefix these values with `NEXT_PUBLIC_` or commit local environment files. No mandatory paid service is introduced; database and relay hosting still need provisioned infrastructure.

## Validation

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm audit
```

Tests cover room isolation, participant tokens, lease expiration, capacity, departure, malformed payloads, signal targeting, bounded request bodies, SQL rate limiting, audio routing, gain, device replacement rollback and negotiation helpers. Media unit tests use doubles, not physical devices. PGlite does not prove PostgreSQL multi-connection lock behavior. See [manual validation](docs/MANUAL-TESTS.md) and the [audit report](docs/AUDIT.pt-BR.md) for actual results and limits.

For the optional browser smoke test, install a test browser with `npx playwright install chromium`, start the production build with `npm start` in another terminal, then run `npm run test:browser`. `TEST_BASE_URL` overrides localhost and `BROWSER_CHANNEL=chrome` selects an installed Chrome. The test checks HTTP guards, two-client chat/media, cleanup and axe results; room requests are intercepted into PGlite and capture devices are synthetic. It writes local screenshots and `docs/browser-validation.json`. It does not connect to the production database or exercise external TURN.

ESLint 9 is pinned to satisfy the current Next.js plugin peer ranges. npm reports that this major is out of support; upgrading the lint stack without incompatible peers remains a documented tooling task.

## Deployment

Production is deployed automatically through the existing Vercel integration. The repository's `vercel.json` uses `npm ci` and `npm run build`; select Node.js 22 and configure server environment variables in Vercel. GitHub Actions validates pushes and pull requests independently; it does not itself deploy or enforce Vercel's deployment gating.

Before releasing these changes, apply migrations to the intended database using `npm run db:migrate`, including `002_rate_limits.sql`. Use a staging database first and take a backup according to your operating procedure. The application does not run migrations during build. No production migration or push was performed by this audit.

A regular Node host can also use `npm run build` followed by `npm start`. Configure HTTPS and PostgreSQL connectivity. TURN is needed for clients that cannot connect directly; configure relay port ranges, allocation quotas and monitoring on the TURN server.

## Security, privacy and retention

- A room link is an invitation capability: anyone with it may join while space remains. There is no moderator, identity verification or revocation UI.
- Participant tokens authorize polling, sending and leaving and remain in browser memory. The server returns participant names/IDs, not their tokens. A nickname and device preferences are stored locally.
- `POST /api/ice` requires an active participant. TURN credentials last one hour and refresh every 45 minutes; the shared secret never goes to the browser. Previously issued credentials remain usable until expiry even after leaving.
- JSON body reading is bounded to 70 KB for room requests and 1 KB for ICE. Signal/state payload shapes and same-room signal recipients are validated. React renders chat as text.
- Shared database rate limits allow 30 create/join requests, 1,200 other room requests and 60 ICE requests per minute per source. On Vercel the platform-owned IP header determines the source; other hosts use a shared deployment bucket. Configure an ingress limiter for wider self-hosted use. These limits are not DDoS protection or a defense against distributed anonymous room creation.
- Audio/video are not recorded by this application. WebRTC peers and relay operators can learn network metadata; other participants can record received media independently.
- Chat and SDP/ICE are stored server-side. Non-chat events older than one minute are removed during polling. Rooms are deleted when the last participant explicitly leaves; abandoned rooms are physically cleaned on later room creation or access. Expiration does not guarantee immediate physical erasure while the application is idle. Provider backups/logs have their own retention.

## Known limits and next steps

A full eight-person mesh has 28 peer pairs and up to seven outgoing copies of each local source. The room limit is a product guardrail, not a tested performance guarantee. CPU, bandwidth, media effects and mobile thermal constraints need measurement. Background tabs may miss the presence lease; media permissions, output switching and screen audio vary across browsers. Long-lived room chat can grow in the database.

Priorities: real PostgreSQL concurrency tests, cross-browser call automation, mobile/network testing, scheduled retention, telemetry without message/token contents, and measured polling/backoff improvements. Consider persistent signaling and an SFU only when measured usage warrants the operational cost. The page still owns substantial session orchestration; incremental extraction needs lifecycle tests first.

Brazilian Portuguese is the default. English is available through the language switcher. Existing map artwork and the legacy favicon have no verified provenance in this repository: see [asset inventory](docs/ASSETS.md). No license for the project's own source has been selected here.
