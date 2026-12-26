import { handleVercel } from "./_proof.mjs";

export default function handler(req, res) {
  return handleVercel(req, res, { build: "Hear", slug: "hear", repo: "Cryptdon80/hearproof-bittensor" });
}
