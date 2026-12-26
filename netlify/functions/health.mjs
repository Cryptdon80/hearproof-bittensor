import { handleNetlify } from "../../api/_proof.mjs";

export default async (req) =>
  handleNetlify(req, { build: "Hear", slug: "hear", repo: "Cryptdon80/hearproof-bittensor" });

export const config = { path: "/api/health" };
