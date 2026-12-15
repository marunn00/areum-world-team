/**
 * Areum v3 Cloudflare Worker Thin Adapter
 * All routing, SSRF protection, Circuit Breakers, and Agent Hub logic live in `./edgeCore.mjs` (SSOT).
 */

import { createAreumEdgeHandler } from "./edgeCore.mjs";

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  ALLOWED_ORIGINS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  PUBLIC_BASE_URL?: string;
  CF_WORKER_ORIGIN?: string;
  AGENT_KV?: KvNamespaceLike;
  ASSETS?: { fetch(req: Request): Promise<Response> };
}

const handleEdge = createAreumEdgeHandler({ runtime: "cloudflare-worker" });

function isEdgePath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") ||
    pathname === "/mcp" ||
    pathname.startsWith("/oauth/") ||
    pathname.startsWith("/.well-known/oauth-")
  );
}

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (env.ASSETS && !isEdgePath(pathname)) return env.ASSETS.fetch(req);
    return handleEdge(req, env as unknown as Record<string, unknown>);
  },
};

