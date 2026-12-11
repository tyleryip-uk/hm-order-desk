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
pence) and saves the replies as test fixtures. Tests only ever use these saved replies.

## Data and privacy

All customers and conversations in `data/` are fictional.

A real deployment would process customers' personal data (names, contact details, addresses and
messages) and must comply with UK GDPR. At minimum: a lawful basis and an updated privacy notice;
a data processing agreement with Anthropic and any other processors; keeping only what is needed
and deleting conversations after an agreed period; restricting access to staff; and checking where
data is processed and stored.
