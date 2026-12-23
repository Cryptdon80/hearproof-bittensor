# Research notes, 23 December 2026

## Official event facts

Source: HackQuest official page, https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon

- Dates: 27 November 2026 to 19 January 2027. All schedules and deadlines in UTC+8.
- Submission deadline and roster lock: 19 January 2027, 11:59 PM UTC+8. That is 4:59 PM the same day in Lagos, WAT.
- Prize pool: $17,000 total.
- Track 1, Build a Subnet: $11,000. First $7,000, second $2,000, third $1,000, plus ten community prizes of $100. Top three get Bitstarter fast track consideration. Requires a live testnet subnet and NetUID.
- Track 2, Tools and Infrastructure: $3,000. First $1,500, second $1,000, plus five community prizes of $100.
- Track 3, Build with Subnets: $3,000. First $1,500, second $1,000, plus five community prizes of $100.
- Eligibility: open worldwide to builders aged 18 and over, subject to local laws and sanctions. Nigeria is not excluded by the page. Organizers, judges and host staff cannot win prizes.
- Teams: 1 to 5 members, one team and one project per participant.
- Pre existing projects: allowed only with clear disclosure in the README and submission form. Judges evaluate only new work built during the hackathon. Previously awarded projects need substantial new development.
- Submission: project overview with track, open source GitHub repo with setup instructions, working prototype, demo video or live walkthrough, short pitch or go to market summary. Track 1 also needs the testnet NetUID.
- Payout: on chain USDC within 30 days of the winner announcement, subject to KYC and sanctions verification. The recipient provides a valid wallet address. KYC and wallet steps belong to the owner, after any win.

Secondary sources agree on the prize split and add per track rubric weights. The official page lists overall criteria and points to a Judging page for per track detail, so weights below are marked secondary and must be rechecked on HackQuest before submission.

## Rubric, and how HearProof answers it

Track 3 weights from secondary listings (Dapping summary of the event): product relevance 20 percent, effective use of subnets 20 percent, creativity 15 percent, technical execution 15 percent, design and UX 10 percent, competitive advantage 10 percent, growth potential 10 percent, plus up to 10 bonus points for integrating several subnets.

- Product relevance: Nigerian shops sell through WhatsApp voice notes and lose sales to missed or late replies. HearProof turns each note into a checked ticket in seconds.
- Effective use of subnets: SN64 Chutes for inference passes, SN75 Hippius for proof receipt storage, local verifier for catalog truth. Adapters are simulated in this prototype and labelled as such. Wiring live endpoints is the top pre submission task.
- Creativity: disagreement as a feature. The product sells the question it asks, not just the answer it gives.
- Technical execution: tested pure core, evidence per line item, price conflict detection, miner scoring lab.
- Design and UX: mobile first, one tap samples, verdict first, bottom navigation, modern inline SVG icons.
- Competitive advantage: proof first and human approved, against central single model auto reply bots.
- Growth: every shop with a voice note inbox is a customer, and low resource speech quality becomes a market miners compete to improve.

Track 1 was considered and parked. The prize is bigger, but it requires a live testnet NetUID, which needs a wallet and registration race. The mechanism lab keeps that door open: the same scoring design can become a subnet where miners compete on verified low resource speech understanding.

## What past winners teach

Source: TAO Daily on the Bittensor Subnet Ideathon, https://taodaily.io/bittensor-subnet-ideathon-reveals-the-next-wave-of-tao-subnets/

- Proven, first place: verification infrastructure for AI written code, with private source protection and mutation testing. Lesson: judges reward checking work, not only generating it. HearProof applies the same instinct to orders.
- ChronoSeek, second place: semantic search inside video, vision plus audio, explicit anti spam and anti gaming design. Lesson: name the gaming attack and design against it. HearProof cuts near duplicate miner answers and burns weak rounds.
- Sotarad: radiology pre screening where evaluation design, recall first and tiered rewards, was the differentiator. Lesson: the scoring rule is the product. The lab makes the rule playable.
- Defektr and BitDefense: open competition for industrial detection and protocol security, priced for smaller players. Lesson: a clear buyer who is underserved today.
- Masa Endgame MCP hackathon winners and the Trade Compass agent winner point the same way: make subnet capability usable by a non technical person in one action. HearProof is one tap from note to ticket.

## Similar products, and the gap

1. Taostats, https://taostats.io/docs/concepts/bittensor-101/reading-taostats : subnet, validator and account explorer. Data rich, built for insiders. HearProof is not a dashboard and shows no chain data.
2. TaoMarketCap: subnet token prices, heatmaps and market tables. Trading view, not a work tool for a shop.
3. Chutes, SN64: serverless open model inference on miner GPUs. Infrastructure HearProof plans to call, not a competitor at the product layer.
4. Targon, SN4: confidential compute marketplace. Again infrastructure, and a reminder that privacy claims need attestation, so HearProof makes none yet.
5. Data Universe, SN13: fresh social data collection with authenticity and freshness checks. Proof that verified data is a paid commodity on Bittensor.
6. Gittensor, SN74: rewards merged open source pull requests. Proof that real world verified work can be scored and paid.
7. Bridge by Wekoya and Kodavox: WhatsApp AI auto reply for Nigerian businesses, voice notes included, central models, auto sending. This is the direct product competition. HearProof differs on three points: two independent passes, evidence and price checks before any reply, and a person approves every send.

## Market notes

- WhatsApp is the main channel between African small businesses and customers, and missed calls and late replies lose sales. Source: AWS Builder post on Ekaette, https://builder.aws.com/content/3B2Fu20kclhqbtPapnTM5wGWDcO/building-ekaette-an-ai-voice-agent-for-african-businesses-using-amazon-nova-sonic
- Existing Nigerian WhatsApp AI tools transcribe voice notes in English and Hausa, with Yoruba, Igbo and Pidgin voice support still limited. Source: https://bridge.wekoya.tech/guides/whatsapp-ai-customer-support-nigeria . That gap is exactly where a competitive miner market can improve quality, because low resource speech becomes paid work instead of an edge case.

## Risks before submission

- Live subnet integration is not done. Without at least one real SN64 call, the effective use of subnets score will suffer. Owner steps: account, keys, any payment method.
- Demo video and public GitHub repo are required and not done yet.
- Community prizes are decided by community voting, so a short public post near the deadline helps.
- Recheck the Judging page weights and checkpoint requirements on HackQuest. Secondary listings mention proposal and prototype checkpoints in December. If checkpoints were mandatory, late entry may need organizer confirmation.

## Super upgrade research, 2026-12-23
- Sources: https://dev.to/laiba_ashfaq_4b3f4b363ad4/voice-order-taker-3j47 , https://abrege.app/en/solution/whatsapp-business-voice-note-transcription , https://3650hq.com/ , https://zella.com.ng/
- Voice order tools that shops keep using turn notes into an editable order sheet, a CSV and a daily prep list, flag ready buyers, and pull quantities, prices, dates and addresses out of long notes.
- Gap HearProof takes: verified tickets first, then prep list, intent flags, duplicate warning and sensitivity maths, with simulated subnets labelled and a person approving every send.

## Super cycle 2, 2026-12-23
- Research: Bittensor Global Track 3 rubric from HackQuest and event summaries. Product relevance 20, effective use of subnets 20, creativity 15, technical execution 15, design and UX 10, competitive advantage 10, growth 10, with bonus points for several subnets. Sources: https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon and https://dapp.ing/hackathons/bittensor-global-hackathon-2026
- Competitor lesson: Track 2 tools are crowded with dashboards and explorers, so HearProof stays a consumer outcome. Two readings, one ticket or one question.
- Added kitchen triage queue: held first, then promised time, missing phone or place, delivery fee asks and ticket size, each row with reasons and the next action.
- Added proof chain: tickets link by local checksum, verifyProofChain fails by index if an earlier ticket body changes, copyable proof packet with queue, chain and route.
- Added multi subnet route plan: transcribe, cross check, ask once on disagreement, price check, store proof, with planning time estimates and 0 live subnet calls stated.
- Motion: new cards use the sleek 3D tilt layer with a gradient edge and reduced motion guard. Hamburger lines become an X while open, menu words with small arrows unchanged.
- Honest limits kept: SN64 and SN75 simulated, no real ASR validation, no Pidgin validation, WhatsApp not connected, sample notes are demonstration material.
- Tests 48 passing. Writeup note: lead the demo with a disagreeing note, show the triage queue, then break the proof chain on purpose and show the fail index. Do not claim live subnet use.
