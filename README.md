# Sambhash AI — Public SaaS Landing Page

A premium, modern, responsive public-facing marketing and product presentation website for **Sambhash AI** ([https://SambhashAi.com](https://sambhashai.com/)), an AI voice-calling and business automation SaaS platform.

---

## 🚀 Key Highlights & Sections

1. **Navigation Bar**: Responsive header with brand identity, smooth scroll links (`Features`, `How It Works`, `Preview`, `Use Cases`, `Pricing`, `FAQ`), and entry points to `Log In` and `Get Started`.
2. **Hero Section**: 
   - Tagline: *"Turn Every Conversation Into an Opportunity."*
   - Clear value proposition & primary/secondary CTAs.
   - High-fidelity product interface preview with interactive agent status, active call duration, waveform visualizer, and illustrative lead pipeline.
3. **Product Capabilities (6-Grid)**:
   - AI Voice Agents
   - Lead Management
   - Calling Campaigns
   - Call Intelligence
   - Workflow Automation
   - Usage and Billing
4. **How It Works**: 4-step structured process (`Add Leads` ➔ `Configure Agent` ➔ `Launch Campaign` ➔ `Review Results`) with compliance & telecom notices.
5. **Interactive Product Preview**: Realistic tabbed dashboard simulation (`Overview`, `AI Agents`, `Leads`, `Campaigns`, `Calls & Intelligence`, `Wallet & Usage`).
6. **Industry Use Cases**: Real Estate, Coaching Centres, Consultancies, and Sales & Support Teams.
7. **Integrations**: Connectivity overview featuring n8n, CRM platforms, WhatsApp, spreadsheets, speech providers (Sarvam AI / OmniDimension), and Razorpay billing.
8. **Transparent Usage-Based Pricing**:
   - **Basic**: ₹3.50 / min
   - **Standard**: ₹5.00 / min
   - **Premium**: ₹7.00 / min
   - Clearly documented tax details & wallet drawdown terms.
9. **Trust & Reliability**: Transparent usage tracking, operational visibility, role-based controls, and credential encryption.
10. **Frequently Asked Questions (FAQ)**: 8 accordion answers covering agents, imports, bulk calling, recordings, and billing.
11. **Final Call to Action**: Clear entry points to start or sign in.
12. **Footer & Legal Routes**: Dynamic copyright year, support email (`support@sambhashai.com`), along with dedicated `Privacy Policy` (`/privacy`) and `Terms of Service` (`/terms`) pages.
13. **Auth Entry Routes**: Dedicated `/login` and `/signup` pages matching the Sambhash AI design system.

---

## 🛠 Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Styling**: Tailwind CSS with custom palette (slate charcoal, soft off-white background `#FAFAFC`, indigo brand accent `#4F46E5`)
- **Icons**: Lucide React
- **Typography**: Inter / system clean sans-serif
- **Accessibility**: Reduced motion query support, semantic HTML5, aria attributes

---

## 💻 Local Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build production static bundle
npm run build
```
"# sambhash-ai" 

## Workspace app setup

The authenticated app scaffold uses Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui-style components, Prisma ORM, PostgreSQL, and Auth.js (NextAuth). Each user's records are scoped to a `Workspace` in `prisma/schema.prisma`.

1. Install packages: `npm install`
2. Copy `.env.example` to `.env.local` and set `AUTH_SECRET`. Add Google OAuth credentials to enable Google sign-in.
3. Choose a PostgreSQL database. For local development, start `docker compose up -d` and keep the sample `DATABASE_URL` and `DIRECT_URL`. For Supabase, set `DATABASE_URL` to the Transaction pooler URL (port `6543`) for the running app and `DIRECT_URL` to the Session pooler URL (port `5432`) for Prisma migrations. Copy both from Project Dashboard > Connect and replace the password in each. The Supabase project URL and anon key are for the Supabase client; Prisma signup still needs PostgreSQL connection strings. Prisma-managed models live in the separate `sambhash` schema so existing Supabase Auth tables in `public` and `auth` remain untouched.
4. Apply the first database migration: `npx prisma migrate dev --name init`
5. Start the app: `npm run dev`
6. Open `/auth/signup` to create a workspace. The app shell is at `/workspace`.

The Prisma schema includes `Workspace`, `User`, `Lead`, `LeadList`, `Agent`, `Campaign`, `CallAttempt`, `Conversation`, `ActionLog`, `CreditLedger`, and `PaymentOrder`, plus Auth.js adapter and join models.

For a database already initialized from an earlier schema, create and apply a migration for the new `Lead.whatsappOptIn` and `ActionLog.idempotencyKey` fields with `npm run db:migrate -- --name plivo_post_call_actions` before using the updated app.

Useful commands: `npm run db:generate`, `npm run db:migrate`, `npm run db:studio`, `npm run typecheck`, and `npm run lint`.

### AI employees and campaigns

Create AI employees at `/workspace/agents` with a plain-language instruction, language, voice, opening line, and transfer rule. Campaigns at `/workspace/campaigns` can use saved lead lists and active employees. They respect configured weekdays, local calling hours, concurrency, retry policy, consent, and Do Not Call flags. Campaign execution uses BullMQ and Redis; run `npm run worker` in a separate terminal alongside `npm run dev`.

The `CallProvider` interface and `PlivoCallProvider` are in `src/lib/call-provider.ts`. Configure Plivo credentials and an external bidirectional AI audio-stream service before starting real campaigns; a basic Plivo call status does not infer sales intent. The stream service receives a signed `contextUrl` containing the agent instruction and must POST an outcome to the signed `outcomeUrl` supplied in its WebSocket query. Accepted outcomes are Interested, Call back, Not interested, Booked, and No answer. Plivo's answer and status callbacks and the stream outcome endpoint are under `/api/webhooks/plivo`. Campaigns recheck call consent and DND immediately before dialing and again when Plivo requests the answer XML. Call attempts and provider actions are recorded in the workspace ActionLog. Scheduler, signature, and idempotency unit tests run with `npm test`.

Required Plivo variables: `PLIVO_AUTH_ID`, `PLIVO_AUTH_TOKEN`, `PLIVO_FROM_NUMBER`, `PLIVO_CALLBACK_SECRET`, `APP_BASE_URL` (public HTTPS origin), and `PLIVO_AUDIO_STREAM_URL` (secure `wss://` AI service). The AI stream service should use the context URL to fetch lead/agent context and post JSON containing `outcome`, `durationSeconds`, and optional `transcript`, `summary`, `recordingUrl`, and string `extractedFields` to the supplied outcome URL. Failed or altered callback tokens are rejected. If call submission times out ambiguously, the attempt is held active to avoid an accidental duplicate call.

Optional post-call actions are environment configured. `CALL_OUTCOME_WEBHOOK_URL` receives a JSON event signed with `CALL_OUTCOME_WEBHOOK_SECRET` in `X-Sambhash-Signature`. WhatsApp Cloud API uses `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and an approved `WHATSAPP_TEMPLATE_NAME`; the lead must have call consent, no DND, and explicit `whatsappOptIn` set on the lead. Messages use the international E.164 number and are sent as a template, which works outside the 24-hour customer service window only when the recipient has opted in. Google Calendar uses `GOOGLE_CALENDAR_ID`, `GOOGLE_CALENDAR_SERVICE_ACCOUNT_EMAIL`, and `GOOGLE_CALENDAR_SERVICE_ACCOUNT_PRIVATE_KEY`; share the target calendar with the service account. A Calendar event is created only for a `Booked` outcome with valid `appointmentStart` and `appointmentEnd` fields. Each post-call action is idempotency-keyed and audited.

### Razorpay credits billing

Copy the Razorpay **test mode** credentials into `.env.local` (the key ID starts with `rzp_test_`): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and the matching `NEXT_PUBLIC_RAZORPAY_KEY_ID`. The secret key is server-only. Add a Razorpay webhook pointing to `/api/webhooks/razorpay` and subscribe to `payment.captured`, `order.paid`, and `payment.failed`. The billing page at `/workspace/billing` creates INR orders with 18% GST; the taxable base is credited to the wallet only after the signed webhook arrives. The Checkout callback only verifies and records the signature. Campaign calls reserve credits before dialing and debit one credit per started call minute by default; configure `CREDITS_PER_CALL_MINUTE` to change the rate. Campaigns pause automatically when the wallet cannot cover another minute. Receipts are available from payment history.

### Leads and intake API

Leads are available at `/workspace/leads`. CSV import supports column mapping, India (`+91`) and selected country defaults for local numbers, E.164 normalization, workspace duplicate detection, and a row-by-row import report. Lead detail pages keep notes and status/import events in a timeline.

Workspace owners and admins can generate or rotate a lead intake key under `/workspace/integrations`. The API accepts `POST /api/lead-intake/{workspace-slug}` with the `X-Outpero-Lead-Secret` header. The secret is shown once and stored as a bcrypt hash. Payloads require `name` and `phone`; optional fields include `email`, `company`, `source`, `notes`, `consentStatus`, `doNotCall`, and `whatsappOptIn`.
