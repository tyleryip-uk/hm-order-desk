# Order Desk: Hollins & Marsh (prototype)

Turns a customer conversation (email, WhatsApp, Instagram) into a confirmed order spec that staff
review and approve before anything is written to the Orders sheet. See `CLAUDE.md` for the brief
and the trust rules.

## Getting started

```bash
npm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY (dedicated key, low spending limit)
npm run dev
npm test
```

`npm run record-fixtures` sends the four sample conversations to Claude (live API, costs a few
pence) and saves the replies to `data/recorded-replies/`. The app's sample orders and the tests
only ever use these saved replies: opening a page never calls Claude.

## Screens

- **Order board (`/`)**: one card per order, sorted by action needed (Needs staff check, then
  Waiting on customer, then Ready to quote; newest customer message first in each group).
- **Order page (`/orders/[id]`)**: the field table beside the conversation (stacked on narrow
  screens). Selecting a field or note highlights the customer's words it came from. Staff approve
  changed values, choose between candidates when the customer's words don't say which option, and
  approve unverified note suggestions (exact text only). Approval never clears an unverified quote
  or a catalogue or rule problem. Every approval and withdrawal is listed in the approval history.
- **Draft a message to the customer** (on the order page): a ready-to-edit message asking for the
  choices still missing, and for anything only the customer can settle (e.g. "did you mean Lichen
  Green or Forest Green?", or a field that can't be verified or isn't in the catalogue). Built from
  fixed templates (no AI) in the style of the customer's latest channel: WhatsApp short, email with
  a greeting, our options and a sign-off, Instagram asking them to email the details. Staff edit it
  and press Copy; **the app never sends it**. When the waste is missing and the taps are known, the
  WhatsApp and email drafts name the waste in the same finish (from the catalogue's `finish`, e.g.
  "To match your Brushed Brass taps, the matching option is the Click-clack Waste, Brushed Brass."). Changes staff can approve themselves aren't asked
  about, and "Ready to quote" orders don't get a draft.

## Known limits

- **Unknown order addresses return HTTP 200, not 404.** `/orders/<unknown>` shows the "Order not
  found" page, but with status 200. The order is read inside `<Suspense>` (needed with Next.js 16
  Cache Components), so the response has already started streaming before the page knows the
  order doesn't exist, and `dynamicParams = false` isn't available with Cache Components.
  Next.js adds a `noindex` tag to the not-found page. Revisit when orders come from real storage.
- **Approvals are saved only in the browser** (localStorage), keyed per order, as an add-only log
  of approvals and withdrawals. The board and order page rebuild each order in the browser from the
  saved conversation and Claude's recorded answer, using the same checks as the tests. There is no
  sign-in: staff type their name. A real version would store approvals on the server, behind staff
  sign-in, so the whole team sees the same history. "Reset demo" clears them.
- **Browser tests cover the approval flow only.** `npm run test:e2e` (Playwright, in `e2e/`)
  checks the board order, approving Sophie's changes (order page and board), keyboard-only
  approval, the "choose an option first" message, the customer message draft and Reset demo. Narrow-window checks are still
  done by hand. Before the first run: `npx playwright install chromium`.

## Next steps

- **Structured rule reasons in chase drafts** (e.g. double basin ≥ 1200 mm). Today a rule problem
  gives a generic "Could you confirm which basin you'd like?"; with the rule's reason kept as data,
  the draft could ask "Would you like to go to 1200 mm or wider, or choose a single basin?".

## Data and privacy

All customers and conversations in `data/` are fictional.

A real deployment would process customers' personal data (names, contact details, addresses and
messages) and must comply with UK GDPR. At minimum: a lawful basis and an updated privacy notice;
a data processing agreement with Anthropic and any other processors; keeping only what is needed
and deleting conversations after an agreed period; restricting access to staff; and checking where
data is processed and stored. Approval records hold staff names, so they need the same care.
