# HearProof

Voice notes in. Verified order tickets out.

HearProof is a Track 3 prototype for the 2026 Bittensor Global Hackathon. It turns a customer voice note into an order ticket with evidence for every line item, a catalog price check, a clear verdict, a reply a person can approve, and a proof receipt.

The idea in one line: two independent passes read the same messy note. Where they agree, you get a ticket. Where they disagree, you get a question, not a guess.

## Run it

```bash
npm start
# open http://localhost:4173
npm test
```

No build step, no dependencies, no keys, no wallet. It is plain HTML, CSS and JavaScript modules, mobile first.

## What works today

- Clean list menu: search and New ticket and voice actions on top, modern icon left, one word per row, no menu copy. Search filters the list and Enter opens the first match.
- Three sample voice notes that parse into tickets in one tap.
- Paste any transcript, or use browser speech input where the browser offers it.
- Catalog matching with quantities, unit prices and the full heard evidence clause per line, wrapped in full in the UI with no ellipsis or clipping.
- A second local reading of every note, using a different quantity strategy, as the stand in for the simulated SN64 adapter. When the two readings disagree, the ticket and the reply ask a specific question naming the item or field and both values, such as "is it 1 or 2", never a generic confirmation.
- An editable judge path on disagreement: edit the clarifying question wording, type the clarifying answer as a customer would reply (a number, a number word, yes, no, a phone, a size, a time, or an area), pick Pass A or Pass B, change ticket line quantities (0 removes a line), or fix phone, area, size and time, then press Re-verify. Every check reruns, so a stale price still asks first. Invalid answers change nothing. Every edit is logged as a judge edit that simulates the customer answer, never as a customer confirmation, and Reset restores the original two readings. Judge deep link example: `?q=Please%20send%20jollof%20rice%20x2%20to%20Ikeja.%20My%20number%20is%200803%20555%200142.&answer=jollof:2`
- Honest simulated ceilings on every ticket and receipt: checked score capped at 90 percent while subnet passes are simulated (raw local checks shown beside it, and it is not a probability), 0 live subnet calls, 0 real audio notes processed, 20 synthetic eval cases, 7 demo catalog items, judge quantity ceiling 0 to 99, 0 auto sent replies.
- Checks for missing phone, missing delivery area, unknown delivery fee and stale prices quoted by the customer.
- A 20 case synthetic labelled eval in the hamburger menu. Current score is 17 of 20 exact, 85 percent, with item accuracy 85 percent and verdict accuracy 100 percent on that synthetic set. The three misses stay listed on the page.
- Three verdicts: ready to confirm, ask one thing first, hold this one.
- A WhatsApp ready reply the owner copies and sends. Nothing auto sends.
- A proof receipt with highlighted evidence, the checks that ran and a local fingerprint.
- A mechanism lab with the tested miner scoring: accuracy squared, small speed bonus, hard cut for near duplicate answers, and a burn share on weak rounds.

## Honest limits

- Subnet calls are simulated adapters, labelled simulated in the app. SN64 Chutes is the planned inference route and SN75 Hippius the planned receipt store. No live subnet call, API key, wallet or testnet registration exists in this prototype.
- Sample notes are transcripts with a waveform drawing, not recorded audio. Real audio needs the live inference adapter or a speech service.
- The catalog is a small demo menu in `core.js`. A real shop needs catalog editing and import.
- The fingerprint is a local checksum, not an on chain record.
- Parsing is rule based and tuned to the demo catalog. It will miss items it does not know, and it says so instead of guessing.
- The eval cases are synthetic, written and labelled for this prototype. The 85 percent score is not a real world accuracy claim and covers no real audio, Pidgin or other languages. Known misses include quantity written after the item in the draft, "half dozen", and negation such as "no chicken".
- No WhatsApp Business API connection. The reply is copy and paste by design until the owner connects an official number.

## Why this fits Track 3

Track 3 rewards product relevance, effective use of subnets, creativity, technical execution, design, competitive advantage and growth, with bonus points for integrating several subnets. HearProof is a voice and multimodal product with a multi subnet route: inference on SN64, receipt storage on SN75, and a local verifier that turns disagreement into a question. The full research, rubric mapping and competitor table are in `RESEARCH.md`. The go to market summary is in `PITCH.md`.

## Files

- `index.html`, `styles.css`, `app.js`: the mobile first app.
- `core.js`: parsing, verification, reply drafting, miner scoring, samples and routes. Pure and tested.
- `tests/core.test.mjs`: 24 tests, run with `npm test`.
- `RESEARCH.md`, `PITCH.md`, `DEMO-SCRIPT.md`: research, pitch and demo plan.
- `CHANGELOG.md`, `IDEAS.md`, `LESSONS.md`: build log and next steps.

## Disclosure

Built during the hackathon window, starting 23 December 2026. No pre existing project code was reused. No spending, KYC, wallet, submission or deployment has happened yet. Those steps need the owner.
