export interface EdgeKvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface AreumEdgeEnv {
  ALLOWED_ORIGINS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  PUBLIC_BASE_URL?: string;
  CF_WORKER_ORIGIN?: string;
  KV_REST_API_URL?: string;
  KV_REST_API_TOKEN?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
  AGENT_KV?: EdgeKvNamespaceLike;
  [key: string]: unknown;
}

export interface AreumEdgeHandlerOptions {
  runtime?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  rateLimitPerMin?: number;
}

export function createAreumEdgeHandler(
  opts?: AreumEdgeHandlerOptions,
): (req: Request, env?: AreumEdgeEnv) => Promise<Response>;
