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

- Three sample voice notes that parse into tickets in one tap.
- Paste any transcript, or use browser speech input where the browser offers it.
- Catalog matching with quantities, unit prices and the exact heard evidence per line.
- Checks for missing phone, missing delivery area, unknown delivery fee and stale prices quoted by the customer.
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
- No WhatsApp Business API connection. The reply is copy and paste by design until the owner connects an official number.

## Why this fits Track 3

Track 3 rewards product relevance, effective use of subnets, creativity, technical execution, design, competitive advantage and growth, with bonus points for integrating several subnets. HearProof is a voice and multimodal product with a multi subnet route: inference on SN64, receipt storage on SN75, and a local verifier that turns disagreement into a question. The full research, rubric mapping and competitor table are in `RESEARCH.md`. The go to market summary is in `PITCH.md`.

## Files

- `index.html`, `styles.css`, `app.js`: the mobile first app.
- `core.js`: parsing, verification, reply drafting, miner scoring, samples and routes. Pure and tested.
- `tests/core.test.mjs`: 8 tests, run with `npm test`.
- `RESEARCH.md`, `PITCH.md`, `DEMO-SCRIPT.md`: research, pitch and demo plan.
- `CHANGELOG.md`, `IDEAS.md`, `LESSONS.md`: build log and next steps.

## Disclosure

Built during the hackathon window, starting 23 December 2026. No pre existing project code was reused. No spending, KYC, wallet, submission or deployment has happened yet. Those steps need the owner.
