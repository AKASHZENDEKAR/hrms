interface CachedIdempotencyEntry {
  createdAt: number;
  status: number;
  body: unknown;
}

const MAX_CACHE_SIZE = 500;
const TTL_MS = 1000 * 60 * 15; // 15 minutes
const idempotencyStore = new Map<string, CachedIdempotencyEntry>();

export function getIdempotentResponse(
  scopeKey: string,
  idempotencyKey: string | null | undefined
): CachedIdempotencyEntry | null {
  if (!idempotencyKey) return null;
  const fullKey = `${scopeKey}:${idempotencyKey}`;
  const entry = idempotencyStore.get(fullKey);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > TTL_MS) {
    idempotencyStore.delete(fullKey);
    return null;
  }
  return entry;
}

export function saveIdempotentResponse(
  scopeKey: string,
  idempotencyKey: string | null | undefined,
  status: number,
  body: unknown
): void {
  if (!idempotencyKey) return;
  if (idempotencyStore.size >= MAX_CACHE_SIZE) {
    const oldestKey = idempotencyStore.keys().next().value;
    if (oldestKey) idempotencyStore.delete(oldestKey);
  }
  idempotencyStore.set(`${scopeKey}:${idempotencyKey}`, {
    createdAt: Date.now(),
    status,
    body,
  });
}
