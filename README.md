
# Janpath — civic organization website template

Janpath is a fictional Indian civic/political organization. This starter uses placeholder details and illustrative imagery. Replace the organization name, copy, contact details, leadership, photos, and links before publishing. It makes no claims about real organizations, people, endorsements, or achievements.

## Stack

- React + Vite and custom responsive CSS
- Express REST API, PostgreSQL, Zod validation
- bcrypt password hashing, JWT in an HttpOnly cookie, Helmet, rate limiting
- Local uploads restricted to image/video MIME types and 8 MB

## Prerequisites

- Node.js 20 or later
- PostgreSQL 14+ for production or an external database. Local development uses an embedded PostgreSQL engine (PGlite) and does not require installing PostgreSQL.

## Setup

1. Copy `.env.example` to `.env`.
2. Set a long random `JWT_SECRET` and a unique `ADMIN_PASSWORD` of at least 12 characters. Set `ADMIN_EMAIL` to the email you will use to sign in. The example credentials are placeholders and the server rejects the example password.
3. Install packages with `npm install`.
4. Run the app with `npm run dev` (Vite at port 5173, API at port 4000). Local database files are created under `server/data/` and persist across restarts.
5. Visit `/admin` and sign in using the configured email and password.

For a local external PostgreSQL server, set `DATABASE_URL` and `LOCAL_DATABASE=false`, then apply `server/schema.sql`. In production, set `NODE_ENV=production` and a real `DATABASE_URL`; the embedded local database is intentionally disabled in production.

The server creates the first admin from environment variables on startup if no admin row already exists. Password changes require an explicit credential-management procedure; changing `ADMIN_PASSWORD` does not overwrite an existing account. Never commit `.env`.

## Production and deployment

- Build the frontend: `npm run build`; deploy `client/dist` to Vercel.
- Deploy `server` to Render with Node 20+, `npm install` as the build command and `npm start` as the start command. Set `NODE_ENV=production`, `PORT`, `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CLIENT_URL` (the deployed frontend origin), and `COOKIE_SECURE=true`.
- Run `server/schema.sql` against the production PostgreSQL database before starting the service. Configure a persistent disk for `UPLOAD_DIR` if retaining local uploads on Render; alternatively replace local storage with a private object-storage provider and signed upload flow.
- Set `VITE_API_BASE_URL` to the API origin when frontend and API are deployed separately; configure the API CORS origin to exactly match the frontend.
- For production, use HTTPS, rotate credentials, back up the database, and configure monitoring and a data-retention policy. The default local upload store is a simple deployment baseline, not a scalable media CDN.

## Routes

Public pages: `/`, `/about`, `/vision`, `/leadership`, `/representatives`, `/news`, `/events`, `/gallery`, `/videos`, `/join`, `/volunteer`, `/membership`, `/contact`, `/privacy`.

Admin: `/admin`. APIs are under `/api`; `/api/health` checks API/database availability.

## Data and localization

Public registration forms store submissions in PostgreSQL only after the user checks the consent box. The dashboard can review and update submission status. Site text/settings support English and Hindi columns. Replace all illustrative profiles and content in the admin dashboard before public use. Keep personal data access restricted and define a clear retention and deletion process for your deployment.

Repository: poletry_form, a political organization website template.
