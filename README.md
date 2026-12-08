# MzansiDropshippers

A South African multi-supplier distribution platform with independently branded distributor storefronts.

## Stack

- Static frontend: HTML, CSS and browser-native JavaScript
- Backend: Node.js serverless functions on Vercel
- Request routing: Vercel Node.js Routing Middleware
- Authentication and database: Firebase Authentication + Cloud Firestore
- Product images: Cloudflare R2
- Payments: PayFast
- Email: Resend

No Next.js, TypeScript, Python runtime or separately managed app server.

## Local development

1. Install Node.js 20 or newer.
2. Run npm install.
3. Copy .env.example to .env.local and configure server-side values.
4. Put the Firebase Web App configuration in assets/js/config.js.
5. Run npm run dev.

Vercel serves the static HTML/CSS/JS and runs each /api endpoint as a managed Node.js function.

## Firebase

1. Create a Firebase project.
2. Enable Email/Password in Authentication.
3. Create a Cloud Firestore database.
4. Deploy firestore.rules and firestore.indexes.json.
5. Create a service account and put the complete JSON in FIREBASE_SERVICE_ACCOUNT_JSON as a Vercel environment variable.
6. Copy the Web App config into assets/js/config.js. This browser config is public; do not put service-account credentials there.
7. Restrict the Firebase API key to your domains and configure Firebase App Check before production launch.

### First administrator

Register your own account through the website as a distributor. In Firestore Console, change only your own users/{yourFirebaseUid} document's role field to admin. Do not expose any public admin-registration option. Once that is done, the admin-only approval endpoints and admin review UI become available.

## Vercel

Import the repository as a project and configure the environment variables in .env.example.

Set:
- PLATFORM_ROOT_DOMAIN to the root platform domain.
- PUBLIC_APP_URL to the canonical HTTPS platform URL.
- VERCEL_ACCESS_TOKEN to a token with permission to manage the project domains.
- VERCEL_PROJECT_ID to the Vercel project id or name.
- VERCEL_TEAM_ID only when the Vercel project belongs to a team.

Attach the platform root domain and wildcard subdomain to the project. Store domains are attached individually by the domain API. Vercel handles certificate issuance and renewal once DNS and verification are correct.

## Cloudflare R2

Create a private R2 bucket. Add its account id, S3-compatible access key, secret and bucket name to Vercel. Configure R2_PUBLIC_BASE_URL to the public custom media hostname if you choose to expose product images publicly. The API creates a short-lived signed upload URL; the browser never receives R2 credentials.

## PayFast

Start with PayFast sandbox credentials. Set PAYFAST_SANDBOX=true, merchant id, merchant key and passphrase. The checkout endpoint recalculates product prices and commission snapshots from Firestore, creates an order, then returns a signed PayFast form. Only a valid server ITN can mark payment complete. Browser redirects do not confirm payment.

The initial checkout supports one supplier per order. Delivery fees are currently zero and need to be configured before production transactions. PayFast sandbox and live ITN validation must be tested before real orders are accepted.

## Resend

Configure RESEND_API_KEY and a sender address from a domain verified with Resend. After a verified PayFast payment, the platform attempts to send an order receipt to the customer and new-order notification to the supplier. Email failures do not reverse a confirmed payment.

## Current implementation status

Implemented foundations include:
- Public platform marketing site and Firebase email/password account flow.
- Supplier application bootstrap and admin approval APIs.
- Distributor store creation, product selection, store publishing and sales/commission overview.
- Shared store shell with platform-subdomain and verified custom-domain resolution.
- Cloudflare R2 signed image upload URLs.
- Guest checkout form, PayFast order creation and server-side ITN verification path.
- Admin-approved fixed or percentage commissions, price snapshots, stock decrement, supplier fulfilment and commission ledger entries.
- A Node.js syntax-check script and unit tests for commission calculations.
- Resend order email notifications.

Not yet complete or production-verified:
- Admin approval workspace and supplier order fulfilment dashboard.
- Full cart quantity editor, shipping rates, courier integrations and returns/refunds workflow.
- Store branding editor and full theme controls.
- Custom-domain workflow must be tested with the actual Vercel project token and registrar DNS.
- PayFast sandbox/live validation, email deliverability, access-control tests and deployment smoke tests.
- Automated payouts. Supplier/distributor settlements remain manual until marketplace payment and South African compliance arrangements are confirmed.

Do not accept customer payments until provider configuration, sandbox testing, seller-of-record/consumer terms, delivery rules, refund handling and tax treatment are reviewed.

## Data model

Core Firestore collections include users, supplierApplications, suppliers, stores, storeDomains, products, storeProducts, orders, payments, supplierFulfilments and commissionLedger. Each order retains store, distributor, supplier and price snapshots.
