import { isTransient } from './alio.ts';

// Spread attempts across a few minutes rather than hammering an unavailable gateway.
const BACKOFF_MS = [5_000, 15_000, 45_000, 90_000] as const;
const MAX_RETRY_AFTER_MS = 120_000;
const TRIES = BACKOFF_MS.length + 1;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Options = {
  fetcher?: typeof fetch;
  wait?: (ms: number) => Promise<void>;
  warn?: (reason: string, attempt: number, tries: number, delay: number) => void;
  now?: () => number;
};

function describe(error: unknown): string {
  const parts: string[] = [];
  for (let cur: any = error, depth = 0; cur && depth < 4; cur = cur.cause, depth++) {
    parts.push([cur.code, cur.message ?? String(cur)].filter(Boolean).join(' '));
  }
  return parts.join(' <- ');
}

function retryAfter(value: string | null, now: number): number {
  if (!value) return 0;
  const seconds = /^\d+$/.test(value) ? Number(value) * 1000 : NaN;
  const ms = Number.isFinite(seconds) ? seconds : Date.parse(value) - now;
  return Number.isFinite(ms) ? Math.max(0, ms) : 0;
}

/** Retry transport/body-read failures and HTTP 429/5xx; don't retry permanent HTTP errors.
 * Keep failures visible: this helper never fabricates a successful response or writes files.
 */
export async function fetchAlioResponse(url: URL, {
  fetcher = fetch, wait = sleep, warn = () => {}, now = Date.now,
}: Options = {}): Promise<{ status: number; ok: boolean; text: string }> {
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    let response: Response | undefined;
    let reason: string;
    let terminal = false;
    let delay: number = BACKOFF_MS[attempt - 1] ?? 0;
    try {
      response = await fetcher(url, { signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json' } });
      const transient = isTransient(response.status);
      const serverDelay = retryAfter(response.headers.get('retry-after'), now());
      terminal = !transient || attempt === TRIES || serverDelay > MAX_RETRY_AFTER_MS;
      if (terminal) {
        return { status: response.status, ok: response.ok, text: await response.text() };
      }
      // Honor the gateway's requested delay, but don't wait indefinitely.
      delay = Math.max(delay, serverDelay);
      reason = `HTTP ${response.status}`;
      await response.body?.cancel().catch(() => undefined);
    } catch (error) {
      if (response && !response.ok && terminal) {
        throw new Error(`HTTP ${response.status}: ${describe(error)}`);
      }
      if (attempt === TRIES) throw new Error(`network error after ${attempt} tries: ${describe(error)}`);
      reason = describe(error);
    }
    warn(reason, attempt, TRIES, delay);
    await wait(delay);
  }
  throw new Error('ALIO retry limit reached');
}
