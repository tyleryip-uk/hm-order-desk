# Day 1 prompts for Claude Code

Work in a new folder, for example `~/Projects/hm-order-desk`. Copy `CLAUDE.md` and the `data/`
folder from this starter kit into it, run `git init`, then start `claude` there.

Use the same loop as before: **ask for a plan → review it → approve → check → commit.**
Type `/clear` between tasks. Keep notes of anything you corrected; you'll need them for the video.

---

## Prompt 1: understand the brief and plan

> Read CLAUDE.md and everything in data/. Summarise the problem in three sentences as if
> explaining it to the founder, Sam. Then propose a plan for today: project scaffold (Next.js,
> TypeScript, tests), the order-spec types and statuses, catalogue validation, the evidence check,
> and the Claude extraction with tool use. Don't write code yet.

What to check in the plan:
- Statuses include `confirmed`, `missing`, `conflict`, `unverified`.
- Evidence check and catalogue check are **separate, pure functions with tests**.
- Tests use recorded Claude responses, never the live API.
- The Claude call happens on the server only.

## Prompt 2: scaffold, types and catalogue validation

> Go ahead with the scaffold, the order-spec types and the catalogue validation only. Include the
> rules from the catalogue: width range and step, allowed heights and depths, and the double basin's
> minimum width. Add unit tests, then run npm test, typecheck and build.

## Prompt 3: evidence check

> Add the evidence check: given the conversation text and a field's quote, return whether the quote
> appears verbatim (ignore case and repeated whitespace). Fields with a missing or non-matching quote
> become `unverified`. Write tests, including a quote that is slightly paraphrased (must fail) and one
> with different spacing (must pass).

## Prompt 4: Claude extraction

> Plan first: add a server function that sends one conversation plus the catalogue to the Claude
> API and returns the order spec using a tool with a strict JSON schema. For each field return the
> value, status, evidence quote, message timestamp, and candidate options when ambiguous. Also
> return earlier values when the customer changed their mind, and the partner if one is mentioned.
> Then run the result through schema validation, the catalogue check and the evidence check.
> Read ANTHROPIC_API_KEY from .env.local. Save each real response as a test fixture.

Then set up the key (same as the cockpit: dedicated key, low spending limit):
```bash
cp .env.example .env.local   # if Claude created one; otherwise create .env.local
open -e .env.local           # add ANTHROPIC_API_KEY=...
```

## Prompt 5: run it on the four sample conversations

> Run the extraction on all four conversations in data/conversations and show me a table per
> conversation: field, value, status, evidence quote. Compare each with the "Expected outcome" line
> at the top of the file and list any differences. Don't fix anything yet.

What good looks like:
- **Emma:** everything `confirmed`, ready to quote.
- **Raj:** taps and waste `missing`; paint colour `conflict` with candidates Lichen Green and Forest Green.
- **Sophie:** width 1300 (earlier 1100) and Arabescato Marble (earlier White Quartz); the double basin
  passes the 1200 mm rule only with the new width.
- **Daniel:** "gold taps" not in the catalogue, then confirmed as Wall-mounted Mixer, Brushed Brass;
  waste `missing`; partner Hart Interiors.

Review each difference yourself: is it the prompt, the schema or the checks? Decide the fix, then:

> Fix [the issues you chose], update the fixtures and tests, run everything, and commit.

---

## End of Day 1

You should have a tested extraction engine that gives trustworthy results on all four
conversations. Day 2 is the app: order board, order page with evidence, approve buttons, chase-message
drafts, Google Sheet write and Vercel deploy.
