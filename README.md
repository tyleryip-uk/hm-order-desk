# Order Desk: Hollins & Marsh (prototype)

## What this is

Hollins & Marsh make made-to-measure, high-end bathroom furniture in the UK. Customers send their
choices by email, WhatsApp, Instagram and phone, and staff spend hours reading back through
messages and chasing details before they can quote. Everything runs off one Google Sheet the team
trusts.

The Order Desk turns a customer conversation into an order spec staff can trust: size, paint
colour, stone top, basin, taps and waste, each shown with the customer's own words it came from.
Staff approve what needs a person, get a ready-to-edit message for anything still missing, and add
the finished order to the sheet. Nothing is sent to a customer or written to the sheet without a
person confirming it.

This prototype shows four sample orders. The customers and conversations are fictional, and
Claude read them ahead of time (the replies are saved in `data/recorded-replies/`). It doesn't
yet import a new conversation or call Claude live, approvals are saved only in your browser, and
there's no sign-in.

## Try the live demo

**[Live demo](https://hm-order-desk-zl5p.vercel.app/)**

Start on the order board, open an order, and click any field to see the customer's words it came
from. Approve Sophie's two changes to see her order become Ready to quote. On the demo, "Write to
sheet" offers the CSV download only. "Reset demo" clears your approvals.

**What you'll see:**

- **Order board (`/`)**: one card per order, sorted by action needed (Needs staff check, then
  Waiting on customer, then Ready to quote; newest customer message first in each group).
- **Order page (`/orders/[id]`)**: the field table beside the conversation (stacked on narrow
  screens). Selecting a field or note highlights the customer's words it came from. Staff approve
  changed values, choose between candidates when the customer's words don't say which option, and
  approve unverified note suggestions (exact text only). Approval never clears an unverified quote,
  a catalogue or rule problem, or a number the customer didn't write (a size for that
  measurement, a taps quantity, a delivery date). Every approval and withdrawal is listed in the
  approval history.
- **Draft a message to the customer** (on the order page): a ready-to-edit message asking for the
  choices still missing, and for anything only the customer can settle (e.g. "did you mean Lichen
  Green or Forest Green?", or a field that can't be verified or isn't in the catalogue). Built from
  fixed templates (no AI) in the style of the customer's latest channel: WhatsApp short, email with
  a greeting, our options and a sign-off, Instagram asking them to email the details. Staff edit it
  and press Copy; **the app never sends it**. When the waste is missing and the taps are known, the
  WhatsApp and email drafts name the waste in the same finish (from the catalogue's `finish`, e.g.
  "To match your Brushed Brass taps, the matching option is the Click-clack Waste, Brushed
  Brass."). Changes staff can approve themselves aren't asked about, and "Ready to quote" orders
  don't get a draft.
- **Notes** show the customer's own words beside them ("Quoted from the customer"), on the order
  page and in the sheet preview, so staff can check the note says what the customer said.
- **Write to sheet** (on the order page, for orders that are Ready to quote): a preview of the
  exact row in the sheet's column order (`data/google-sheet-columns.md`), with "Taps x2" and
  approved notes in Notes and the delivery week as "w/c 18 Jan 2027". If the customer didn't give
  the year, it's highlighted and staff must tick "The delivery year 2027 is right". **Nothing is
  written until the person confirms the preview.** With the sheet set up, "Add this row to the
  sheet" adds it with the next Order ID; otherwise "Download CSV" gives the same row (Order ID
  blank) to add by hand.

## How it decides what to trust

The founder's brief: "I don't want a lazy button that makes mistakes. I want something my team will
trust and actually use." So the AI's answer is treated as a suggestion, and every value is checked
in code before it's shown as confirmed:

- **The customer's own words, word for word.** Every value needs a quote that appears exactly in
  the message it's attributed to (ignoring only case, spacing, dash and quote-mark styles), and at
  least one quote must be from the customer, not staff. If a quote can't be found, the field is
  unverified and never shown as confirmed.
- **The words must fit the catalogue.** Values must be in `data/catalogue.json`, and the
  customer's words must name that option and no other. "The dark green one" isn't guessed: staff
  see the candidates and the draft message asks the customer.
- **Numbers can't be approved into being.** A size must be given for that measurement ("1000mm
  wide", "W1000"), and a taps quantity or delivery date must be in the customer's words. If not,
  the order waits for the customer; no approval can clear it.
- **Latest decision wins, with the history shown.** If the customer changes their mind, the new
  value is used, the earlier one is shown, and a person approves the change.
- **Rules that span fields.** For example, double basins need a width of at least 1200 mm, and a
  taps count that doesn't fit the basin needs a staff check.
- **Nothing happens automatically.** Messages to customers are drafts staff copy themselves. A row
  is added to the sheet only after a person confirms an exact preview, and the server rebuilds the
  order and refuses if anything differs.
- **The AI's reply is checked first.** If it doesn't match the expected format, the order shows a
  clear error and stays under "Needs staff check", and staff read the conversation themselves.

The full rules are in `CLAUDE.md`; the checks are tested in `src/lib/**/*.test.ts`.

## How to run it

Needs Node.js 20.12 or later.

```bash
npm install
npm run dev        # http://localhost:3000
```

No settings are needed to run the app or the tests. In another terminal: `npm test` (unit tests)
and `npm run test:e2e` (browser checks; first time `npx playwright install chromium`).

Optional settings go in `.env.local` (copy `.env.example`):

- `ANTHROPIC_API_KEY` is only for `npm run record-fixtures`, which sends the four sample
  conversations to Claude (live API, costs a few pence; use a dedicated key with a low spending
  limit) and **overwrites** the saved replies in `data/recorded-replies/`. The sample orders and
  the tests are built from those files, so re-recording can change what the app shows and make
  tests fail until they're updated. Run it by hand only.
- The Google Sheet settings: see below.

`CLAUDE.md` holds this project's guidance for AI coding assistants (the brief, trust rules and
commands). `AGENTS.md` is written by Next.js itself when `next dev` runs; it's kept as Next writes it.

### Google Sheet set-up (optional)

1. In Google Cloud, create a service account, turn on the Google Sheets API, and create a JSON key.
   Save the key file **outside this project folder** (the app refuses one inside it).
2. Share the team's sheet with the service account's email address as an **Editor**.
3. In `.env.local`: `SHEET_WRITE_ENABLED=true` (adding rows is off without it),
   `GOOGLE_SHEET_ID` (from the sheet's address), `GOOGLE_SHEET_TAB` (default "Orders") and
   `GOOGLE_APPLICATION_CREDENTIALS` (full path to the key file). Restart `npm run dev`.

The app only checks these are set and that the key file exists; it never opens, logs or shows the
key. Before adding a row, the server:

- refuses requests that don't come from the Order Desk's own page (the browser's `Origin` must
  match, the body must be JSON and under 64 KB), so another website can't make your browser add
  a row while the app is running;
- rebuilds the order from its conversation, Claude's answer and the approvals, and refuses if the
  row isn't exactly the preview the person confirmed;
- refuses if the tab's header row isn't exactly the team's 20 columns;
- refuses if the sheet already has a row for this customer with the same "Last updated" (the same
  order), and warns if the customer has older rows;
- gives the row the next Order ID for the year (HM-2026-0143), and adds it as plain values
  (Google's RAW option), so nothing a customer wrote is run as a formula.

Automated tests never touch a real sheet: unit tests use a fake sheet, and the browser checks run
their own server with these settings blank and stop if it reports the sheet as set up.

**Don't set these on the public demo:** there's no sign-in, so anyone with the link could add rows.
Left unset (or with `SHEET_WRITE_ENABLED` not `true`), the demo only offers the CSV download.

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
  sign-in, so the whole team sees the same history. "Reset demo" clears them (and this browser's
  note of orders added to the sheet; rows in the sheet stay).
- **Browser tests don't cover a real sheet write.** `npm run test:e2e` (Playwright, in `e2e/`)
  checks the board order, approving Sophie's changes (order page and board), keyboard-only
  approval, the "choose an option first" message, the customer message draft, the sheet preview
  and CSV download, and Reset demo. They start their own server on port 3100 with the Google Sheet
  settings blank, so they never write to a real sheet. Narrow-window checks are still
  done by hand, and so is adding a row to a real sheet. Before the first run:
  `npx playwright install chromium`.
- **Order IDs could clash** if two people add rows at the same moment (each takes the next number
  after the highest in the sheet). A real version would assign IDs in one place on the server.
- **Updating a row.** If a customer changes an order already in the sheet, the Order Desk adds a
  new row (and warns about the older one); it never edits existing rows.
- **The duplicate check is simple.** The same order is found by the same customer name and Last
  updated date (read as a date and time, so a reformatted cell still matches). It won't spot a row
  where someone changed the name's spelling or the date by hand, a row on another tab, or one added
  by someone else in the moment between the check and the write. An order with no Last updated
  date is refused rather than guessed.
- **The record of rows added is per browser**, like approvals. The server's duplicate check is
  what stops a second row.
- **Anyone who isn't staff counts as the customer.** The conversation format marks staff messages;
  every other sender (a partner, a designer, a builder copied in) counts as the customer, and their
  words can confirm a value. A real version would let staff mark who in a thread may decide.
- **Write to sheet on Vercel** needs the key from a secret setting rather than a file path.

## What I'd do next

- **Staff record how a value was confirmed** (e.g. "by phone, 14 Dec"). Today a size, taps
  quantity or delivery date the customer didn't write can't be confirmed at all: the order waits
  for the customer to put it in writing. A real version would let staff record a confirmation
  from a call, with who took it and when, as its own kind of evidence.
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
