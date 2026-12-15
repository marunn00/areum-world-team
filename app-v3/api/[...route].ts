/**
 * Areum v3 Vercel Edge Function Thin Adapter
 * Shares the exact same Web-Standard core (`../worker/edgeCore.mjs`) with Cloudflare Workers.
 * Set `CF_WORKER_ORIGIN` in Vercel env if offloading stateful MCP Agent Hub KV to Cloudflare Workers.
 */

import { createAreumEdgeHandler } from "../worker/edgeCore.mjs";

export const config = {
  runtime: "edge",
};

const handleEdge = createAreumEdgeHandler({ runtime: "vercel-edge" });

function readEnv(): Record<string, string | undefined> {
  const g = globalThis as unknown as { process?: { env?: Record<string, string | undefined> } };
  return g.process?.env ?? {};
}

export default function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/__edge/")) {
    url.pathname = url.pathname.slice("/api/__edge".length) || "/";
    const normalized = new Request(url.toString(), req);
    return handleEdge(normalized, readEnv());
  }
  return handleEdge(req, readEnv());
}
