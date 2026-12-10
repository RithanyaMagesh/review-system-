// fetch with exponential backoff on 429 / 5xx. Honors Retry-After when present.
export class HttpError extends Error {
  constructor(public status: number, public body: string, url: string) {
    super(`HTTP ${status} from ${url}: ${body.slice(0, 300)}`);
  }
}

export async function fetchWithBackoff(
  url: string,
  init: RequestInit = {},
  opts: { retries?: number; baseMs?: number; sleep?: (ms: number) => Promise<void>; fetchImpl?: typeof fetch } = {},
): Promise<Response> {
  const retries = opts.retries ?? 4;
  const baseMs = opts.baseMs ?? 500;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const f = opts.fetchImpl ?? fetch;

  for (let attempt = 0; ; attempt++) {
    const res = await f(url, init);
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= retries) {
      if (!res.ok) throw new HttpError(res.status, await res.text(), url);
      return res;
    }
    const retryAfter = Number(res.headers.get("retry-after"));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0
      ? retryAfter * 1000
      : baseMs * 2 ** attempt + Math.floor(Math.random() * baseMs);
    await sleep(wait);
  }
}
