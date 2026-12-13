# CLAUDE.md: Hollins & Marsh Order Desk

Guidance for Claude Code in this repository.

## What this is

A prototype for Hollins & Marsh, a UK maker of made-to-measure, high-end bathroom furniture.
About 80% of orders are made to measure. Customers send their choices by phone, email, Instagram
and WhatsApp, and staff spend hours reading back through messages and chasing customers before
they can quote or start making. Everything runs off one Google Sheet that the team trusts.

The Order Desk turns a customer conversation into a **confirmed order spec** that staff can trust:

1. Import or paste a conversation (email thread, WhatsApp export, Instagram DMs). *Planned: the
   prototype has four fictional sample conversations, read ahead of time (`record-fixtures`).*
2. AI extracts the spec: size (width, height, depth), paint colour, stone top, basin, taps (and how
   many), waste.
   Each field has a status (`confirmed`, `missing`, `conflict`, `unverified`), the value, and the
   exact quote and message it came from.
3. Staff review and approve each field. Missing decisions produce a draft chase message that staff
   edit and send themselves.
4. Approved orders are written as a row to the existing Google Sheet (CSV export as fallback).
5. An order board shows every order's status ("Ready to quote", "Waiting on customer: taps, waste").

The founder's words: "I don't want a lazy button that makes mistakes. I want something my team
will trust and actually use." Every design decision should serve that.

## Trust rules (never break these)

1. **No invented values.** Every extracted value must carry at least one evidence quote, and every
   quote must appear verbatim in the message it is attributed to. If any quote fails, the field
   becomes `unverified` and is never shown as confirmed.
   - **"Verbatim" means** the words, numbers and punctuation match exactly, and only these
     differences are ignored (implemented in `src/lib/text/normalise.ts`):
     1. upper vs lower case;
     2. runs of whitespace (spaces, tabs, line breaks, non-breaking spaces) count as one space,
        and leading/trailing whitespace is ignored;
     3. dash variants (en dash –, em dash —, minus sign, Unicode hyphens) count as a hyphen `-`;
     4. quote-mark variants (curly ‘ ’ and “ ”, primes) count as straight `'` and `"`.
     Nothing else is relaxed: a paraphrase, a changed word or a missing word fails.
   - **The customer's own words are required.** A field may have several quotes, but at least one
     must come from a customer message. A staff message (e.g. a suggestion the customer then
     accepts) can only be supporting context, never the only evidence.
2. **Catalogue check.** Values must match `data/catalogue.json` (allowed sizes, paint colours,
   stone tops, basins, taps, wastes). Ambiguous wording ("the dark green one") must not be guessed:
   mark it `conflict` or `missing` and list the candidate options.
   - **The customer's words must support the value.** Each catalogue option has `match_words`;
     all of them (any `|` alternative) must appear as whole words in the field's *customer*
     quotes (hyphens count as spaces). Staff quotes never count. If words are missing, or they
     also fit another option, the field is `conflict` with candidates. Generic words ("wall",
     "marble", colour words like "green") are never match words on their own.
   - **Numbers can't be approved into being.** A size, a taps quantity above 1 and a delivery
     date must be in a customer quote; if not, the field is a blocking `conflict` (sort it with
     the customer) and no approval can clear it. Implemented in `src/lib/evidence/sizes.ts`,
     `checkQuantitySupport` and `readSingleDate`.
     - **Sizes** must be given for that measurement: a letter attached to the number ("1000w",
       "W1000"), an explicit "W x H x D" label, or the nearest of wide/width, high/height/tall,
       deep/depth within 3 words. A lone letter never counts ("I'd"). "A 900mm vanity" is the
       width. Units as written (130 cm, 1.3 m = 1300 mm). A number given without saying which
       measurement it is ("1300 x 550 x 460") is the only size case a person may approve.
     - **Size options** offered by the model are kept only if the customer gave that size.
     - **Delivery week:** if the value is a date, a customer quote must give the same day and
       month (and year, if the value has one); the sheet converts the date from that quote.
       Wording that isn't a date is checked like the town (a person may approve it).
   - **Taps quantity.** Taps have a quantity, 1 unless the customer says otherwise; any other
     number must appear in a customer quote that mentions taps or a mixer ("two basins" doesn't
     count), and no approval can clear that. A basin's `taps_expected` (2 for the double basin)
     is an expectation, not a hard rule: a mismatch makes taps `conflict` until a person
     approves that quantity. The sheet has no quantity column, so "Taps xN" (N > 1) goes in Notes.
   - **Notes need quotes too.** Each note for the Notes column goes through the same evidence
     check. A note that fails is an unverified suggestion: it reaches the sheet only if a person
     approves that exact text, and it's never shown as confirmed.
3. **Latest decision wins, but show the history.** If a customer changes their mind, use the latest
   value and show the earlier one, marked as `conflict` until a person approves.
4. **Nothing happens automatically.** The app never sends messages to customers and never writes to
   the Google Sheet without a person approving. Chase messages are drafts.
5. **Model output is untrusted.** Validate every Claude response against the schema; on failure,
   show a clear error and keep the order in "needs review".
6. **Fictional data only.** All customers and conversations in `data/` are fictional. Never add real
   personal data. Note GDPR considerations in the README for a real deployment.

## Stack

- Next.js (App Router), React, TypeScript (strict)
- Claude API with tool use and structured output, server only (`src/lib/extract/extract.server.ts`).
  Today it's only called by `npm run record-fixtures`; pages use the saved replies
- Google Sheets API (service account) for the sheet; CSV export fallback
- Tests: unit tests for extraction validation, evidence check, catalogue check and status logic,
  using recorded Claude responses (fixtures); tests never call the live API
- Deployed on Vercel. The public demo uses pre-computed results for the sample conversations.
  *Planned:* a rate-limited "try it live" option behind `LIVE_AI=true` (not built)

## Commands

- `npm run dev`: local app at http://localhost:3000
- `npm test`: unit tests (Vitest, `src/**/*.test.ts`); `npm run test:watch` while working
- `npm run test:e2e`: browser checks (Playwright, `e2e/*.spec.ts`); always starts its own dev server
  on port 3100 (build folder `.next-e2e`) with the Google Sheet settings blank, and stops if that
  server reports the sheet as set up, so tests never write to a real sheet. Uses recorded replies,
  never the live API. First time: `npx playwright install chromium`
- `npm run typecheck`: `tsc --noEmit`
- `npm run lint`: ESLint
- `npm run build`: production build
- `npm run record-fixtures`: calls the live Claude API (costs money) for the four sample
  conversations and saves the response bodies to `data/recorded-replies/`. The app's sample
  orders and the tests use these recordings, so pages never call the live API. Run by hand only

## Settings (`.env.local`, see `.env.example`)

- `ANTHROPIC_API_KEY`: server only, never in code or commits
- `ANTHROPIC_MODEL`: Claude model for extraction; defaults to `claude-opus-5-5` (`src/lib/config.ts`)
- `SHEET_WRITE_ENABLED` (must be `true` to add rows), `GOOGLE_SHEET_ID`, `GOOGLE_SHEET_TAB` (default
  "Orders"), `GOOGLE_APPLICATION_CREDENTIALS` (path to the service-account key file, outside the
  project): the Google Sheet (`src/lib/sheet/config.ts`). POST /api/sheet only accepts same-origin
  JSON (`src/lib/sheet/request-guard.ts`).
  Never read or print the key file; only check the settings are set and the file exists.
  Unit tests use a fake sheet client; `google-auth-library` is stubbed in `vitest.config.mts`

## Working style

- Propose a short plan before multi-file changes and wait for approval.
- Keep logic in pure, tested functions under `src/lib/`; keep components simple.
- Add or update tests for every logic change; run tests, typecheck and build before committing.
- Never put API keys or credentials in code or commits. Secrets live in `.env.local`.
- Plain, readable code over clever code: this is a tool for a small non-technical team.
- Write UI copy in plain English for bathroom-furniture staff, not developers.
