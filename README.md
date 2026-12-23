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
- Real voice file intake: upload an audio file (MP3, M4A, OGG, WAV and other browser playable formats), play it in the browser with a decoded waveform, progress bar, duration and file size. The file stays on the device, nothing is uploaded to a server. Tap the waveform to seek.
- Two listener transcripts: Listener 1 and Listener 2 each type or paste what they hear, independently. Pure functions in core.js (`extractOrderFields`, `compareTranscripts`) extract items, quantities, quoted prices, customer name, delivery address, delivery time, phone and size from each transcript and compare them field by field. Agreement becomes a verified ticket with evidence quotes from both listeners. Any disagreement becomes one clarifying question listing the exact differing fields with both values, plus the fields that agreed. No ticket is issued and nothing is guessed on disagreement.
- Optional live dictation into either transcript box where the browser offers the Web Speech API, labelled browser dependent in the UI. Manual typing is the fallback and always works.
- A What's real table (real now vs simulated vs owner step), an FAQ and a roadmap on the home page.
- Three sample voice notes that parse into tickets in one tap.
- Paste any transcript, or use browser speech input where the browser offers it.
- Catalog matching with quantities, unit prices and the full heard evidence clause per line, wrapped in full in the UI with no ellipsis or clipping.
- A second local reading of every note, using a different quantity strategy, as the stand in for the simulated SN64 adapter. When the two readings disagree, the ticket and the reply ask a specific question naming the item or field and both values, such as "is it 1 or 2", never a generic confirmation.
- An editable judge path on disagreement: edit the clarifying question wording, type the clarifying answer as a customer would reply (a number, a number word, yes, no, a phone, a size, a time, or an area), pick Pass A or Pass B, change ticket line quantities (0 removes a line), or fix phone, area, size and time, then press Re-verify. Every check reruns, so a stale price still asks first. Invalid answers change nothing. Every edit is logged as a judge edit that simulates the customer answer, never as a customer confirmation, and Reset restores the original two readings. Judge deep link example: `?q=Please%20send%20jollof%20rice%20x2%20to%20Ikeja.%20My%20number%20is%200803%20555%200142.&answer=jollof:2`
- Honest simulated ceilings on every ticket and receipt: checked score capped at 90 percent while subnet passes are simulated (raw local checks shown beside it, and it is not a probability), 0 live subnet calls, transcription manual or browser dependent, 20 synthetic eval cases, 32 synthetic benchmark pairs, 7 demo catalog items, judge quantity ceiling 0 to 99, 0 auto sent replies.
- Checks for missing phone, missing delivery area, unknown delivery fee and stale prices quoted by the customer.
- A 20 case synthetic labelled eval in the hamburger menu. Current score is 19 of 20 exact, 95 percent, with item accuracy 95 percent and verdict accuracy 100 percent on that synthetic set. The one miss, eval-10, stays listed on the page.
- A material disagreement benchmark in the hamburger menu. Material differences (quantity, item present or absent, quoted price, phone digits, address, delivery time, size, a genuinely different name) must ask and never ticket. Immaterial differences (casing, punctuation, phone grouping and the +234 prefix, 7pm against 7:00pm or 19:00, address abbreviations and word order, price formatting, a minor name spelling variant such as Okafor against Okaforr) must not block and are recorded as notes. Core `classifyDiff` carries the rule and every diff is tagged material or immaterial. The benchmark runs 32 labelled synthetic transcript pairs live. Raw score 29 of 32 handled as labelled, 90.6 percent, sits beside a cost weighted score of 78.1 percent, because plain accuracy charges a material miss (a false ticket risk) the same as an immaterial false ask (one extra question), so easy formatting pairs can flatter it. Weighted score = max(0, 100 x (1 - (5 x material misses + 1 x immaterial false asks) / total pairs)), here max(0, 100 x (1 - (5 x 1 + 1 x 2) / 32)) = 78.1 percent, with 7 penalty points. Five to one is a stated judgement for this prototype, not a measured cost. Confusion counts: material caught 15, material missed 1, immaterial passed 14, immaterial false asks 2, plus a per category breakdown by field. Misses mat-16 (5 points), imm-15 and imm-16 (1 point each) stay listed with both transcripts. Synthetic only, neither number is a real world accuracy claim.
- Three verdicts: ready to confirm, ask one thing first, hold this one.
- A WhatsApp ready reply the owner copies and sends. Nothing auto sends.
- A proof receipt with highlighted evidence, the checks that ran and a local fingerprint.
- A mechanism lab with the tested miner scoring: accuracy squared, small speed bonus, hard cut for near duplicate answers, and a burn share on weak rounds.

## Honest limits

- Subnet calls are simulated adapters, labelled simulated in the app. SN64 Chutes is the planned inference route and SN75 Hippius the planned receipt store. No live subnet call, API key, wallet or testnet registration exists in this prototype.
- Uploaded audio plays locally with a real decoded waveform, but HearProof does not transcribe it on a server. Transcription is two human listeners typing what they hear, or optional browser dictation whose accuracy and privacy depend on the browser. Sample notes are still transcripts with a waveform drawing, not recorded audio.
- The catalog is a small demo menu in `core.js`. A real shop needs catalog editing and import.
- The fingerprint is a local checksum, not an on chain record.
- Parsing is rule based and tuned to the demo catalog. It will miss items it does not know, and it says so instead of guessing.
- The eval cases and benchmark pairs are synthetic, written and labelled for this prototype. The scores are not a real world accuracy claim and cover no real audio, Pidgin or other languages. Known misses include quantity written after the item in the draft, "half dozen", negation such as "no chicken", and a delivery instruction difference (gate against upstairs), because no instruction field is extracted yet. A name spelling variant only counts as immaterial when it is a doubled letter or trailing h or e; a changed letter asks.
- No WhatsApp Business API connection. The reply is copy and paste by design until the owner connects an official number.

## Why this fits Track 3

Track 3 rewards product relevance, effective use of subnets, creativity, technical execution, design, competitive advantage and growth, with bonus points for integrating several subnets. HearProof is a voice and multimodal product with a multi subnet route: inference on SN64, receipt storage on SN75, and a local verifier that turns disagreement into a question. The full research, rubric mapping and competitor table are in `RESEARCH.md`. The go to market summary is in `PITCH.md`.

## Files

- `index.html`, `styles.css`, `app.js`: the mobile first app.
- `core.js`: parsing, verification, reply drafting, miner scoring, samples and routes. Pure and tested.
- `tests/core.test.mjs`: 37 tests, run with `npm test`.
- `RESEARCH.md`, `PITCH.md`, `DEMO-SCRIPT.md`: research, pitch and demo plan.
- `CHANGELOG.md`, `IDEAS.md`, `LESSONS.md`: build log and next steps.

## Disclosure

Built during the hackathon window, starting 23 December 2026. No pre existing project code was reused. No spending, KYC, wallet, submission or deployment has happened yet. Those steps need the owner.

## Super upgrade, 2026-12-23
- Benchmark sensitivity: the synthetic weighted score swept across material miss weights from 1 to 1 up to 10 to 1 with a live slider, penalty share by field, and the plain verdict that misses do not move, only the price put on them.
- Daily prep list from the sample notes: item quantities across tickets, ready and held counts, ticket value, time buckets, copyable prep list and orders CSV with held status labelled.
- Buyer intent check on any pasted transcript: readiness score, ready buyer, price, delivery, pay on delivery, time pressure and missing field flags, each with the next action.
- Duplicate order check: same customer, same items, same place warns before prepping twice, shown as a labelled test on the sample note.
- Research checked 2026-12-23: voice order tools at dev.to/laiba_ashfaq_4b3f4b363ad4/voice-order-taker-3j47, abrege.app/en/solution/whatsapp-business-voice-note-transcription, 3650hq.com and zella.com.ng. Lessons used: daily prep lists and CSV order sheets are the shop output that matters, buyer intent flags answer money first, and summaries must keep quantities, prices and addresses exact. Subnets stay simulated, no customer is messaged.
- Tests 42 passing. Not deployed, not emailed.

## Proof of Functionality, 2026-12-23
- The Proof menu word opens a portfolio review view with three states: Actually implemented and tested (local audio upload and playback, two transcript field by field comparison, material disagreement rules, tested order extraction), Demonstration sample or mocked (synthetic material disagreement benchmark with 32 labelled pairs and a 78.1 percent weighted score, sample notes and eval, SN64 and SN75 simulated with 0 live calls), and Not yet implemented (no real ASR validation, no Pidgin validation, no live subnet integration, WhatsApp not connected).
- Tests 43 passing. Fresh 390px screenshot at screenshots/proof-390.png. Not deployed.

## Super cycle 2 features, 2026-12-23
- Research: Bittensor Global Track 3 rubric from HackQuest and event summaries. Product relevance 20, effective use of subnets 20, creativity 15, technical execution 15, design and UX 10, competitive advantage 10, growth 10, with bonus points for several subnets. Sources: https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon and https://dapp.ing/hackathons/bittensor-global-hackathon-2026
- Competitor lesson: Track 2 tools are crowded with dashboards and explorers, so HearProof stays a consumer outcome. Two readings, one ticket or one question.
- Added kitchen triage queue: held first, then promised time, missing phone or place, delivery fee asks and ticket size, each row with reasons and the next action.
- Added proof chain: tickets link by local checksum, verifyProofChain fails by index if an earlier ticket body changes, copyable proof packet with queue, chain and route.
- Added multi subnet route plan: transcribe, cross check, ask once on disagreement, price check, store proof, with planning time estimates and 0 live subnet calls stated.
- Motion: new cards use the sleek 3D tilt layer with a gradient edge and reduced motion guard. Hamburger lines become an X while open, menu words with small arrows unchanged.
- Honest limits kept: SN64 and SN75 simulated, no real ASR validation, no Pidgin validation, WhatsApp not connected, sample notes are demonstration material.
- Tests 48 passing. Writeup note: lead the demo with a disagreeing note, show the triage queue, then break the proof chain on purpose and show the fail index. Do not claim live subnet use.
