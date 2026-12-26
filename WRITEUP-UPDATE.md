# HearProof writeup update, 26 Dec 2026

Paste ready update for the submitted Bittensor Global Hackathon Track 3 writeup. Keep the numbers exactly as written here.

## Signature mechanism: Echo Seal

Two independent passes read every voice note. Where they agree, the customer gets an order ticket. Where they disagree, the customer gets a question, not a guess. The ticket then seals: an Echo Seal fingerprint is minted over the canonical ticket, items, prices, phone, area and verdict. Edit anything after sealing and the seal breaks in the open until the ticket is resealed to a new code. The first screen shows the solid voice orb, the ticket slab and the Echo Seal disc, and the disc mirrors the live ticket state: ready, sealed, or broken by edit. Tap the disc and the Echo Seal proof runs.

## Miner anti-copy scoring

Every sealed ticket carries one Echo Seal fingerprint. Submit the same fingerprint again under a new receipt or a new miner name and the registry calls it a copied receipt: score zero, flagged in the open, with the original receipt named. Near duplicate readings above 92 percent similarity are cut to a quarter. The original sealed receipt keeps its score, and independent readings score on accuracy first with speed as a small bonus. Proof: duplicate fingerprint detection and anti-copy scoring run in the mechanism lab code and its tests today. Roadmap: SN64 miners submit readings against the same fingerprint registry, and SN75 stores the registry for audit.

## Proof numbers, truthful

2 independent passes per note. 20 reference eval cases, labelled as an example eval set, with 85 percent exact on those 20 cases. 0 tickets auto sent: a person approves every reply. Bittensor Track 3, Echo Seal tickets. Roadmap: live SN64 routing for the two readings and SN75 receipt storage for sealed receipts.

## Latest improvements

Premium 3D first screen in the preserved orange cream identity: solid voice orb with orbiting ring and live waveform, ticket slab with depth, Echo Seal disc synced to the real seal state, pointer tilt, pause off screen, static fallback for reduced motion, data saver and low power devices. Miner anti-copy scoring above. No horizontal overflow at 390px or desktop, theme switch before the burger, dark mode readable.

## Demo scenes, PC narration

Scene 1, first screen: "Voice notes in. Verified tickets out. Two readings, one seal."
Scene 2, Echo Seal proof: "One note, two readings, one disagreement. Tap the reading the customer confirms, and the ticket seals."
Scene 3, break the seal: "Edit a quantity and the seal breaks in the open. Reseal, and a new code is minted."
Scene 4, mechanism lab: "Copy a receipt and the fingerprint gives you away. Copied receipts score zero. Independent readings earn."
Scene 5, proof and roadmap: "Proof today: two pass tickets, agreement matrix, Echo Seal, anti-copy registry. Roadmap: live SN64 routing and SN75 receipt storage."
Record in PC mode, real scrolling, narration highlighted on the exact screen shown.
