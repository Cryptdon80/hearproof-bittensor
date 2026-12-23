# Changelog

## 0.1.0, 23 December 2026

- Researched the official HackQuest page, past Bittensor winners and seven similar products. Notes in RESEARCH.md.
- Chose Track 3, Build with Subnets. Track 1 parked because it needs a live testnet NetUID and wallet steps that belong to the owner.
- Built HearProof: sample voice notes, paste a transcript, browser voice input where available.
- Core engine in core.js: catalog parsing with evidence, phone, size, time and place capture, price conflict flags, three verdicts, reply drafting, miner scoring with copy cut and weak round burn, local fingerprint.
- Mobile first UI with Inbox, Ticket, Proof and Lab views, bottom navigation and modern inline SVG icons.
- Honesty labels in the app: subnet adapters simulated, verifier real, nothing auto sends.
- 8 unit tests passing. Mobile screenshot captured.
- No spending, KYC, wallet, submission or deployment.

## 2026-12-23 fintech UI fix
Dark fintech dashboard like OrbitSend Kwara mechanism. Logo left, small hamburger far right with menu panel, quick action icon row on Home, full width bottom nav Home Ticket Verify Receipt with modern SVG icons. Proof split into Verify and Receipt views, mechanism lab in hamburger menu. Tests 8 of 8, mobile 390 no overflow.

## 2026-12-23 light mode, bottom nav removed
Light fintech mode added with bare moon sun toggle in header, no circle or box. Choice saved, theme query supported for judges and screenshots. Bottom Home Ticket Verify Receipt navigation removed entirely per DoN, navigation is hamburger menu plus in page quick actions only. Fresh light and dark home screenshots at 390. Tests 8 of 8.

## 2026-12-23 review fix: evidence, disagreement, synthetic eval
Full evidence clauses instead of 18 character snippets, and wrapping CSS with no ellipsis or line clamp, so evidence, questions, transcripts and chips show in full at 390px. A real second local reading now runs on every note as the stand in for the simulated SN64 adapter. When the two readings disagree, the ticket and the reply ask a specific question naming the item or field and both values, for example "is it 1 or 2", never a generic confirmation. Phone number fragments are no longer read as price mentions, and a stale price only flags the item named in its sentence. Added a 20 case synthetic labelled eval in the hamburger menu, in core.js and in tests. It scores 17 of 20 exact, 85 percent, with misses eval-10, eval-11 and eval-12 written on the page. Synthetic only, not customer data and not a real world accuracy claim. Tests 16 of 16. Fresh 390px screenshots of the disagreement ticket and the eval page. Subnet adapters stay labelled simulated. No bottom nav, bare moon sun toggle kept.

## Real preview images
- Customer sample notes now use real avatar photos instead of letter tiles.
- Pass A glass card and hero now show a real shop counter photo instead of blank bars. The 85 percent ring sits on a solid disc so it never reads blank.

## 2026-12-23 editable judge path and simulated ceilings

Disagreement is now actionable instead of a dead end. The judge can edit the clarifying question wording, type the clarifying answer (number, number word, yes, no, phone, size, time or area), pick Pass A or Pass B, edit ticket line quantities with 0 removing a line, and fix phone, area, size or time, then press Re-verify. Core `applyJudgeEdits` applies a settled answer to both passes, reruns every check so other flags such as a stale price still ask first, rejects invalid values atomically with nothing changed, caps quantity at 99, and logs each edit as a judge edit simulating the customer answer, never a customer confirmation. Reset restores the original readings. Honest simulated ceilings now sit on every ticket and receipt, and the checked score is capped at 90 percent while subnet passes are simulated, with raw local checks shown and a plain note that it is not a probability: 0 live subnet calls, 0 real audio, 20 synthetic eval cases, 7 demo catalog items, 0 auto sent. Tests 23 of 23. Fresh 390px screenshots of the disagreement judge path and the re-verified ticket.

## 2026-12-23 clean list menu

Menu rebuilt SeeSaw style: search pill plus New ticket and voice action buttons on top, then a clean list with a modern icon tile left, one word per row and a chevron, hairline dividers, no footer copy and no subtitles. Search filters rows live, Enter opens the first match, Escape clears then closes, and the current page word is highlighted. Judge edit path untouched and rechecked in the live DOM. Tests 24 of 24. Fresh 390px menu screenshots in dark and light.
- 2026-12-23 menu words only, icons removed, small arrows.

- Menu top chips removed. Search kept, words and small arrows only.

## 2026-12-23 real voice intake core

Real audio file intake on Home: upload a voice note file, play it locally in the browser with a decoded waveform (tap to seek), progress bar, duration and file size. The file never leaves the device. Listener 1 and Listener 2 each type or paste what they hear, with optional Web Speech API dictation labelled browser dependent and manual typing as the fallback. New pure core functions `extractOrderFields` and `compareTranscripts` extract items, quantities, quoted prices, customer name, delivery address, delivery time, phone and size from each transcript and compare field by field. Agreement becomes a verified ticket with evidence quotes from both listeners (plus a stale quoted price flag against the catalog). Disagreement issues no ticket and produces one clarifying question listing the exact differing fields with both values, the evidence quotes, and the fields that agreed. Nothing is guessed. Added a What's real table (real now vs simulated vs owner step), FAQ and roadmap. SN64 and SN75 adapters stay simulated and labelled simulated, menu stays words with small arrows, no em dash. Tests 30 of 30. Fresh 390px screenshots of the voice intake with an uploaded file and of the disagreement result. Not deployed.

## 2026-12-23 material disagreement benchmark

Defined material against immaterial disagreement and measured it. Material: quantity, item present or absent, quoted price, phone digits, address, delivery time, size, and a genuinely different customer name. Those must ask and never ticket. Immaterial: casing, punctuation and spacing, phone grouping and the +234 prefix, time format such as 7pm against 7:00pm or 19:00, address punctuation, abbreviations and word order, price formatting, quantity or size as a word against a digit, an item alias, and a minor name spelling variant (doubled letter or trailing h or e only, so Amara against Amaka still asks). Those must not block and are recorded as notes. New core `classifyDiff`, `classifyDifference`, `MATERIALITY_RULES`, canonical phone, time and address normalisers, and materiality tags on every diff from both comparison paths. Fixed immaterial blockers found by the benchmark work: +234 spaced phone numbers were not read as phone numbers, size: 12 and size twelve were not read as sizes, 19:00 against 7pm and Ave against Avenue blocked in the two pass comparison, and an exclamation mark leaked into the delivery address. New Material benchmark page in the hamburger menu (words and small arrows kept) showing live computed metrics, the materiality rules table, misses with both transcripts, all 32 labelled synthetic pairs, and the simulated ceilings. Benchmark result: material caught 15 of 16, 93.8 percent; false asks on immaterial 2 of 16, 12.5 percent; verified correctly 14 of 16, 87.5 percent; 29 of 32 overall. Misses listed honestly: mat-16 delivery instruction not extracted yet, imm-15 half dozen, imm-16 negation. Synthetic only, not customer data and not a real world accuracy claim. Subnet adapters stay simulated. Tests 36 of 36. Fresh 390px screenshot of the benchmark page. Not deployed.

## 2026-12-23 benchmark weighting fix

Plain benchmark accuracy charged a material miss (false ticket risk) the same as an immaterial false ask (one extra question), so the 90.6 percent raw headline (29 of 32) flattered the one material miss. The benchmark page now leads with a cost weighted score of 78.1 percent beside the raw counts: weighted score = max(0, 100 x (1 - (5 x material misses + 1 x immaterial false asks) / total pairs)), here 7 penalty points (mat-16 at 5, imm-15 and imm-16 at 1 each). Five to one is a stated judgement, not a measured cost. Confusion counts (material caught 15, missed 1, immaterial passed 14, false asks 2), a per category breakdown by field, the formula with the numbers plugged in, and penalty points on each listed miss. Tests prove a material miss drops the weighted score five times as far as a false ask on same sized sets while raw accuracy drops the same, and that confusion and per category totals reconcile. Synthetic label kept, no accuracy claim. Tests 37 of 37. Fresh 390px screenshot of the benchmark page. Not deployed.

## Super upgrade, 2026-12-23
- Benchmark sensitivity: the synthetic weighted score swept across material miss weights from 1 to 1 up to 10 to 1 with a live slider, penalty share by field, and the plain verdict that misses do not move, only the price put on them.
- Daily prep list from the sample notes: item quantities across tickets, ready and held counts, ticket value, time buckets, copyable prep list and orders CSV with held status labelled.
- Buyer intent check on any pasted transcript: readiness score, ready buyer, price, delivery, pay on delivery, time pressure and missing field flags, each with the next action.
- Duplicate order check: same customer, same items, same place warns before prepping twice, shown as a labelled test on the sample note.
- Research checked 2026-12-23: voice order tools at dev.to/laiba_ashfaq_4b3f4b363ad4/voice-order-taker-3j47, abrege.app/en/solution/whatsapp-business-voice-note-transcription, 3650hq.com and zella.com.ng. Lessons used: daily prep lists and CSV order sheets are the shop output that matters, buyer intent flags answer money first, and summaries must keep quantities, prices and addresses exact. Subnets stay simulated, no customer is messaged.
- Tests 42 passing. Not deployed, not emailed.

## Proof of Functionality, 2026-12-23
- Added a visible Proof of Functionality view for portfolio review, reached from the hamburger menu by the word Proof with its small arrow. Three states only: Actually implemented and tested, Demonstration sample or mocked, and Not yet implemented. The old proof alias to Verify was removed so the Proof view opens directly, including by the view query.
- Implemented state covers local audio upload and playback, two transcript field by field comparison, material disagreement rules and tested order extraction. Sample state states plainly that the material disagreement benchmark is synthetic with 32 labelled pairs and a 78.1 percent weighted score, and that SN64 and SN75 are simulated with 0 live calls. Not yet state states no real ASR validation, no Pidgin validation, no live subnet integration, and WhatsApp not connected.
- Tests 43 passing, including a proof view test that cross checks the benchmark total and weighted score. Fresh 390px screenshot at screenshots/proof-390.png. Not deployed.

## Super cycle 2, 2026-12-23
- Research: Bittensor Global Track 3 rubric from HackQuest and event summaries. Product relevance 20, effective use of subnets 20, creativity 15, technical execution 15, design and UX 10, competitive advantage 10, growth 10, with bonus points for several subnets. Sources: https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon and https://dapp.ing/hackathons/bittensor-global-hackathon-2026
- Competitor lesson: Track 2 tools are crowded with dashboards and explorers, so HearProof stays a consumer outcome. Two readings, one ticket or one question.
- Added kitchen triage queue: held first, then promised time, missing phone or place, delivery fee asks and ticket size, each row with reasons and the next action.
- Added proof chain: tickets link by local checksum, verifyProofChain fails by index if an earlier ticket body changes, copyable proof packet with queue, chain and route.
- Added multi subnet route plan: transcribe, cross check, ask once on disagreement, price check, store proof, with planning time estimates and 0 live subnet calls stated.
- Motion: new cards use the sleek 3D tilt layer with a gradient edge and reduced motion guard. Hamburger lines become an X while open, menu words with small arrows unchanged.
- Honest limits kept: SN64 and SN75 simulated, no real ASR validation, no Pidgin validation, WhatsApp not connected, sample notes are demonstration material.
- Tests 48 passing. Writeup note: lead the demo with a disagreeing note, show the triage queue, then break the proof chain on purpose and show the fail index. Do not claim live subnet use.

## Close focus, 2026-12-23 late
- Fixed three known parser misses: half dozen and dozen quantities, negation exclusions (no chicken, without serum), delivery instruction field (gate, upstairs, reception, security, call on arrival, doorstep) compared as material.
- Fixed name extraction reading "Call me when you arrive" as a name.
- Benchmark expanded 32 to 40 labelled synthetic pairs, now 40 of 40, weighted 100 synthetic only. Eval 19 of 20 synthetic, miss eval-10 stays listed.
- Shop catalog CSV import with bad row reporting and imported item test parse.
- Hero head graphic replaced with clean voice waveform ticket visual.
- Tests 51 passing. Not deployed in this pass, repairs deploying separately. Live link still https://cryptdon80.github.io/hearproof-bittensor/
