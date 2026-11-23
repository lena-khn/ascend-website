# ASCEND website

Landing page and waitlist for ASCEND. Plain HTML/CSS/JS plus one Vercel serverless function.
It's separate from the Expo app and doesn't touch it.

## Run locally

```
cd website
npm install
npm run dev     # http://localhost:4173, waitlist stored in a local Postgres (PGlite)
npm test        # waitlist API + SQL tests
```

## Deploy on Vercel

1. In Supabase → SQL editor, run `../supabase/migrations/20261124000000_waitlist.sql`.
2. Import the GitHub repo in Vercel and set **Root Directory** to `website`. Build settings come from `vercel.json`.
3. Add environment variables (Production and Preview):
   - `SUPABASE_URL` – your project URL
   - `SUPABASE_SECRET_KEY` – the secret / service-role key (server-only, never `EXPO_PUBLIC_`)
   - `WAITLIST_IP_SALT` – any long random string
   - `RESEND_API_KEY` and `WELCOME_FROM` (optional) – turn on the welcome email (see below)
   - `SITE_URL` (optional) – your custom domain, e.g. `https://ascend.app`; otherwise the Vercel domain is used
4. Optional: enable **Web Analytics** in the Vercel project (cookieless), then set `data-analytics="vercel"` on the `<html>` tag of each page.

## Before launch

- Add a contact email and any social accounts in `assets/js/site.js` (`SITE` at the top).
- View sign-ups in Supabase → Table editor → `waitlist` (newest last: `select email, first_name, created_at from waitlist order by created_at`).

## Troubleshooting

- The form says "temporarily unavailable": the function's env vars are missing or malformed. The
  function logs the exact reason (for example a key pasted with line breaks). Fix the value in
  Vercel → Settings → Environment Variables, then redeploy.
- Check a key locally without writing anything: `npm run check:supabase`.

## Welcome email

Every new sign-up gets a welcome email (subject: “You’re on the list. Welcome to ASCEND.”) with a
one-click link to leave the waitlist. It's sent through [Resend](https://resend.com):

1. Create a Resend account and verify a domain you own (Resend → Domains).
2. Create an API key (Resend → API Keys, “Sending access”).
3. In Vercel add `RESEND_API_KEY` and `WELCOME_FROM` (for example `ASCEND <hello@yourdomain.com>`),
   then redeploy.

Without those two variables sign-ups still work; the email is simply skipped and the confirmation
screen doesn't promise one. Template: `api/_lib/email.js`.
