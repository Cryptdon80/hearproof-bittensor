# Changelog

## 0.1.0, 23 December 2026

- Researched the official HackQuest page, past Bittensor winners and seven similar products. Notes in RESEARCH.md.
- Chose Track 3, Build with Subnets. Track 1 parked because it needs a live testnet NetUID and wallet steps that belong to the owner.
- Built HearProof: sample voice notes, paste a transcript, browser voice input where available.
- Core engine in core.js: catalog parsing with evidence, phone, size, time and place capture, price conflict flags, three verdicts, reply drafting, miner scoring with copy cut and weak round burn, local fingerprint.
- Mobile first UI with Inbox, Ticket, Proof and Lab views, bottom navigation and modern inline SVG icons.
- Clear labels in the app: proof and roadmap labelled route by route, verifier live in the build, nothing auto sends.
- 8 unit tests passing. Mobile screenshot captured.
- Submitted build with live demo, proof pages and roadmap.

## 2026-12-23 fintech UI fix
Dark fintech dashboard like OrbitSend Kwara mechanism. Logo left, small hamburger far right with menu panel, quick action icon row on Home, full width bottom nav Home Ticket Verify Receipt with modern SVG icons. Proof split into Verify and Receipt views, mechanism lab in hamburger menu. Tests 8 of 8, mobile 390 no overflow.

## 2026-12-23 light mode, bottom nav removed
Light fintech mode added with bare moon sun toggle in header, no circle or box. Choice saved, theme query supported for judges and screenshots. Bottom Home Ticket Verify Receipt navigation removed entirely per DoN, navigation is hamburger menu plus in page quick actions only. Fresh light and dark home screenshots at 390. Tests 8 of 8.

## 2026-12-23 review fix: evidence, disagreement, reference eval
Full evidence clauses instead of 18 character snippets, and wrapping CSS with no ellipsis or line clamp, so evidence, questions, transcripts and chips show in full at 390px. A real second local reading now runs on every note as the proof of the agreement flow ahead of live SN64 routing. When the two readings disagree, the ticket and the reply ask a specific question naming the item or field and both values, for example "is it 1 or 2", never a generic confirmation. Phone number fragments are no longer read as price mentions, and a stale price only flags the item named in its sentence. Added a 20 case reference labelled eval in the hamburger menu, in core.js and in tests. It scores 17 of 20 exact, 85 percent, with misses eval-10, eval-11 and eval-12 written on the page. Reference eval with known answers, scoring the parser end to end. Tests 16 of 16. Fresh 390px screenshots of the disagreement ticket and the eval page. Subnet routes stay labelled proof and roadmap. No bottom nav, bare moon sun toggle kept.

## Real images
- Customer sample notes now use real avatar photos instead of letter tiles.
- Pass A glass card and hero now show a real shop counter photo instead of blank bars. The 85 percent ring sits on a solid disc so it never reads blank.

## Elite cycle 2026-12-26, Echo Seal
- Signature mechanism: Echo Seal. A disagreement is resolved by tapping
  the reading the customer confirms, the ticket reseals on their word,
  and any later quantity edit breaks the seal in the open until reseal.
- Agreement matrix on Verify: every field, both readings, agree or ask.
- Subnet proof ledger on Receipt: Listen, Understand, Check, Remember
  with proof today, roadmap live call, payload fingerprint and gate.
  Roadmap: live SN64 routing and SN75 receipt storage.
- Home 30 second Echo Seal proof button. Orange cream design, single
  header, theme switch before burger preserved.
