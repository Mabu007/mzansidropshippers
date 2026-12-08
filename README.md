# MzansiDropshippers

A multi-supplier distribution platform for South African product businesses and independent online storefronts.

## Technology

- Frontend: HTML, CSS and browser-native JavaScript (no framework or build step)
- Backend: JavaScript on Vercel Node.js Functions
- Routing: Vercel Routing Middleware (Node.js)
- Authentication: Firebase Authentication
- Database: Cloud Firestore
- Product media: Cloudflare R2
- Payments: PayFast (server-created checkout and verified ITN)
- Email: Resend

There is no Next.js, TypeScript, Python runtime, or separately managed application server.

## Local development

1. Install Node.js 20 or newer.
2. Run npm install.
3. Copy .env.example to .env.local and fill in the server-side values.
4. Fill public Firebase configuration in public/config.js.
5. Run npm run dev.

The frontend is static HTML and JavaScript. Vercel serves the static files and runs the /api functions as managed Node.js serverless functions.

## Firebase setup

Create a Firebase project, enable Email/Password Authentication, create a Firestore database, and deploy firestore.rules. Create a service account for server-side API access and place its JSON values in the Firebase Admin environment variables. Never commit service-account credentials.

The Firebase browser configuration in public/config.js is public application configuration, not a service-account key. Restrict its API key to the production domains and enable Firebase App Check before production launch.

## Vercel setup

Import this repository as a project. Configure the environment variables from .env.example. Add the platform root domain and wildcard subdomain to the Vercel project, then configure custom domains through Vercel's for-platforms domain workflow. Domain mapping in Firestore must be verified before a hostname serves a store.

## Cloudflare R2

Create a private R2 bucket. Configure its S3-compatible endpoint, access key, secret, bucket name and public media base URL in Vercel. The API creates short-lived signed upload URLs; clients must never receive R2 credentials.

## PayFast

Start with a PayFast sandbox merchant account. Configure the sandbox merchant ID, merchant key and passphrase. Payment confirmation is only accepted through the server-side ITN endpoint after signature, merchant, amount, order and PayFast validation checks. A browser return URL never marks an order paid.

## Current implementation status

This repository is the application foundation. It includes the public entry site, a tenant-aware storefront shell, account bootstrap, supplier catalogue API, store creation/resolution, secure media upload signing, and the first PayFast checkout/ITN path. Live payment processing, automated settlements, full domain lifecycle provisioning, and production launch checks must be completed and tested with real provider credentials before taking customer payments.

## Core data model

- users
- suppliers
- distributors
- stores
- storeDomains
- products
- storeProducts
- carts
- orders
- supplierFulfilments
- payments
- commissionLedger
- auditLogs

Orders retain supplier, distributor, store, and price snapshots. The first checkout slice deliberately restricts an order to one supplier while keeping line-level supplier attribution in the order schema.
