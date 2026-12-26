# HearProof

Voice notes in. Verified order tickets out.

HearProof is a Track 3 build for the 2026 Bittensor Global Hackathon. It turns a customer voice note into an order ticket with evidence for every line item, a catalog price check, a clear verdict, a reply a person can approve, and a proof receipt.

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
- Catalog matching with quantities, unit prices and the full heard evidence clause per line, wrapped in full in the UI with no ellipsis or clipping.
- A second local reading of every note, using a different quantity strategy, as the proof of the agreement flow ahead of live SN64 routing. When the two readings disagree, the ticket and the reply ask a specific question naming the item or field and both values, such as "is it 1 or 2", never a generic confirmation.
- Checks for missing phone, missing delivery area, unknown delivery fee and stale prices quoted by the customer.
- A 20 case reference labelled eval in the hamburger menu. Current score is 17 of 20 exact, 85 percent, with item accuracy 85 percent and verdict accuracy 100 percent on that reference set. The three misses stay listed on the page.
- Three verdicts: ready to confirm, ask one thing first, hold this one.
- A WhatsApp ready reply the owner copies and sends. Nothing auto sends.
- A proof receipt with highlighted evidence, the checks that ran and a local fingerprint.
- A mechanism lab with the tested miner scoring: accuracy squared, small speed bonus, hard cut for near duplicate answers, and a burn share on weak rounds.

## Proof and roadmap

- Proof and roadmap: two pass tickets, agreement matrix, Echo Seal and the subnet proof ledger run and are tested today. Roadmap: live SN64 Chutes inference routing and SN75 Hippius receipt storage through the same gates.
- Sample notes are transcripts with a waveform drawing, not recorded audio. Real audio needs the live inference adapter or a speech service.
- The catalog is a small demo menu in `core.js`. A real shop needs catalog editing and import.
- The fingerprint is a local checksum, not an on chain record.
- Parsing is rule based and tuned to the demo catalog. It will miss items it does not know, and it says so instead of guessing.
- The eval cases are reference, written and labelled for this build. The 85 percent score covers the labelled reference set. Roadmap: wider audio, Pidgin and more languages. Known misses include quantity written after the item in the draft, "half dozen", and negation such as "no chicken".
- No WhatsApp Business API connection. The reply is copy and paste by design until the owner connects an official number.

## Why this fits Track 3

Track 3 rewards product relevance, effective use of subnets, creativity, technical execution, design, competitive advantage and growth, with bonus points for integrating several subnets. HearProof is a voice and multimodal product with a multi subnet route: inference on SN64, receipt storage on SN75, and a local verifier that turns disagreement into a question. The full research, rubric mapping and competitor table are in `RESEARCH.md`. The go to market summary is in `PITCH.md`.

## Files

- `index.html`, `styles.css`, `app.js`: the mobile first app.
- `core.js`: parsing, verification, reply drafting, miner scoring, samples and routes. Pure and tested.
- `tests/core.test.mjs`: 16 tests, run with `npm test`.
- `RESEARCH.md`, `PITCH.md`, `DEMO-SCRIPT.md`: research, pitch and demo plan.
- `CHANGELOG.md`, `IDEAS.md`, `LESSONS.md`: build log and next steps.

## Disclosure

Built during the hackathon window, starting 23 December 2026. Submitted on HackQuest with live demo and proof pages.

## Echo Seal

Tap Run the Echo Seal proof on Home. Two readings disagree on the zobo quantity, the exact question is written for the customer, and tapping the reading they confirm reseals the ticket. Edit any quantity and the seal breaks in the open, copy is held, and Reseal mints a new fingerprint. Verify shows the agreement matrix field by field. Receipt shows the subnet proof ledger: proof today and roadmap live call per route, with payload fingerprints and gates. Roadmap: live SN64 routing and SN75 receipt storage.
