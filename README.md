# LendLoop

A small, privacy-minded neighborhood tool library: borrow what you need, lend what you don't. This take-home uses Next.js App Router, Clerk, Convex, Material UI, and n8n.

## What is included

- A public catalog that reads tool names and categories from Convex without exposing owners.
- A signed-in dashboard to browse/filter listings, list and edit your tools, request date ranges, respond to incoming requests, and mark loans returned.
- Backend authorization in Convex functions. A user can only change their own listings and participate in requests for their own tools or borrowing. Admin-only functions manage all-loan visibility, listing removal, and trusted-lender status.
- Three importable n8n workflows: signed request notifications (mock notification in run history), daily overdue reminder/write-back, and an error workflow.
- A no-credentials design preview so the UI can be reviewed before Clerk/Convex are configured. Its sample shelf is local-only; the configured public page uses Convex.

## Local setup

### 1. Install and configure the app

Requirements: Node.js 20.9+, npm, a Clerk application, and a Convex deployment.

```bash
npm install
cp .env.example .env.local
```

Set the public values in `.env.local`:

```dotenv
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
```

In Clerk, enable the Convex integration and configure its Convex JWT template/integration as described in the [Clerk + Convex setup guide](https://docs.convex.dev/auth/clerk). Create a Convex development deployment and set `CLERK_JWT_ISSUER_DOMAIN` on that deployment to the Clerk JWT issuer URL shown in the Clerk dashboard (typically `https://<your-clerk-domain>`):

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN 'https://your-clerk-domain'
```

Configure the Clerk sign-in URL as `/sign-in`. Do not put Clerk secret keys in `NEXT_PUBLIC_*` variables.

```bash
npx convex dev
```

The first run links the app to the deployment and generates the typed files in `convex/_generated/`. Keep `convex dev` running in one terminal and start the app in another:

```bash
npm run dev
```

### 2. Configure Convex and the initial administrator

Create a different random secret for HMAC signing and add the public n8n webhook URL. Convex deployment environment variables are set outside the app repository:

```bash
npx convex env set N8N_WEBHOOK_SECRET '<random-secret>'
npx convex env set N8N_REQUEST_WEBHOOK_URL 'https://your-public-n8n-host/webhook/lendloop/request'
npx convex env set ADMIN_CLERK_IDS '<your-clerk-user-id>'
```

Use the exact Clerk user ID (the `user_...` subject). The allowlist only grants the admin role on the server when that user's profile is initialized; clients cannot choose or change their role. To grant admin to an existing profile, add its ID and sign in again so `ensureProfile` applies the trusted server-side allowlist. Remove the ID from the environment after initial setup if you do not want the allowlist to remain a promotion mechanism.

### 3. Start n8n with Docker

The Compose service binds to localhost only. A publicly reachable HTTPS n8n webhook URL is needed for a hosted Convex deployment to call it. For local-only development, use a trusted HTTPS tunnel or a reachable test deployment; do not expose n8n's editor directly to the internet.

```bash
cp .env.docker.example .env
```

Set unique random values for `N8N_ENCRYPTION_KEY` and `N8N_WEBHOOK_SECRET` in `.env` (the signing secret must match the Convex value), plus the Convex HTTP actions origin, for example `https://your-deployment.convex.site`. `N8N_PUBLIC_WEBHOOK_URL` must be the external origin that routes back to this n8n instance. Generate secrets with a password manager or `openssl rand -hex 32`; never commit `.env`.

```bash
docker compose up -d
```

Open `http://localhost:5678`, create the n8n owner account, then import each JSON file from `n8n/workflows/`. Activate the request and overdue workflows. In n8n, set **Automation errors** as the error workflow for each workflow that should report failures. Check each node after import and use **Test workflow** with a non-production Convex deployment before activation.

The container exposes `N8N_WEBHOOK_SECRET` and `CONVEX_HTTP_ACTIONS_URL` to Code nodes. This is required by the exported workflows; restrict n8n editor access, keep the n8n instance private, and use a strong unique encryption key. The exported JSON contains no credentials or shared-secret values.

## Architecture

```text
Browser ── Clerk session ── Convex query/mutation ── Convex database
                                  │
                                  ├── signed HMAC POST ──> n8n request workflow
                                  │
                                  └── signed HTTP endpoint <── n8n daily workflow
```

- `src/components/` contains the public shelf, authenticated views, tool cards, and Material UI forms. Reusable palette, font, sizing, and shape values live in `src/theme/tokens.ts`, the MUI theme, and CSS custom properties.
- `convex/schema.ts` defines users, tools, loans, and automation events. Functions in `convex/tools.ts`, `convex/loans.ts`, and `convex/users.ts` enforce ownership, role checks, valid state changes, and date-overlap checks on the server.
- `convex/http.ts` exposes only the two n8n endpoints. Both require a timestamped HMAC-SHA256 signature with a five-minute replay window. The body signature is checked before JSON is trusted; reminder writes are idempotent by loan and UTC day.
- Loan request/status transitions enqueue an internal Convex action. It sends a minimal notification payload, retries transient failures, records success/failure in Convex, and surfaces failed actions to Convex logs.
- n8n's daily flow signs the overdue fetch and each reminder write-back. The write-back is validated against the current overdue loan and a unique key; a retried execution cannot create another reminder record for that loan/day.
- The default notification delivery is a deliberately small mock log in the n8n execution record. It can be replaced by an email/Slack node using an n8n credential without changing the app-facing API.

## Security and data minimization

- The public Convex query returns only the tool ID needed for interactions, name, and category. It never includes owner identity, condition, or description.
- Signed-in users see only their own request relationships; other users' loan details are not part of the public query. Admin-only queries verify the role from Convex data, not from client-supplied values.
- A profile stores Clerk subject, display name, role, and trusted-lender flag only. It does not duplicate contact information or sensitive identity claims.
- Loan status transitions are constrained in Convex. Borrowers cannot approve requests, lenders cannot change requests for unrelated tools, and no participant can mark a pending/declined loan returned.
- HMAC secrets stay in Convex/n8n environment configuration. Signatures cover the exact request body and a short-lived timestamp; HTTP responses are not cached.
- The n8n flows log only the event fields needed for mock delivery and the minimal reminder write-back. Error handling stores the workflow/node/execution and bounded error text, not the webhook body.

## Tests and checks

```bash
npx convex codegen
npm run lint
npm run build
```

The production build and live auth/data flows require configured Clerk and Convex deployments. Import and test the n8n flows in a non-production instance with a test secret before enabling them.

## Production changes

Before a real launch I would replace mock notifications with an approved delivery provider and managed n8n credentials; add authenticated profile onboarding and a verified contact channel only if delivery requires it; rate-limit listing/request creation; add abuse reporting and moderation; move notification dispatch to an outbox with explicit delivery attempts and deduplication; add a loan/permission audit trail, data-retention policy, backups, alerting, and integration contract tests; pin container images; and deploy n8n privately behind TLS/SSO with least-privilege access and a managed secrets store.
# lendloop
