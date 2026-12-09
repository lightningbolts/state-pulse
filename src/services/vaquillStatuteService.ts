/**
 * Optional statute, regulation and case law lookup via the Vaquill AI API.
 * Off by default: every function returns an empty result unless VAQUILL_API_KEY is set.
 * No network call is made at import time.
 */

const VAQUILL_BASE_URL = 'https://api.vaquill.ai';

export interface VaquillStatuteResult {
  actId: string;
  citation?: string;
  title?: string;
  sectionTitle?: string;
  excerpt?: string;
  sourceUrl?: string;
  htmlUrl?: string;
}

export interface VaquillCasePassage {
  opinionId: string;
  text: string;
}

export interface VaquillCaseResult {
  citation?: string;
  title?: string;
  passages: VaquillCasePassage[];
  url?: string;
}

export function isVaquillEnabled(): boolean {
  return Boolean(process.env.VAQUILL_API_KEY);
}

/** Returns the value if it is a non-empty string, otherwise undefined (the API may send null). */
function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function resultsOf(data: unknown): unknown[] {
  return isRecord(data) && Array.isArray(data.results) ? data.results : [];
}

function toStatuteResult(raw: unknown): VaquillStatuteResult | null {
  if (!isRecord(raw)) return null;
  const actId = str(raw.actId);
  if (!actId) return null;
  return {
    actId,
    citation: str(raw.citation),
    title: str(raw.title),
    sectionTitle: str(raw.sectionTitle),
    excerpt: str(raw.excerpt),
    sourceUrl: str(raw.sourceUrl),
    htmlUrl: str(raw.htmlUrl),
  };
}

function toCaseResult(raw: unknown): VaquillCaseResult | null {
  if (!isRecord(raw)) return null;
  const passages = Array.isArray(raw.passages)
    ? raw.passages.flatMap((p): VaquillCasePassage[] => {
        if (!isRecord(p)) return [];
        const opinionId = typeof p.opinionId === 'number' ? String(p.opinionId) : str(p.opinionId);
        const text = str(p.text);
        return opinionId && text ? [{ opinionId, text }] : [];
      })
    : [];
  return { citation: str(raw.citation), title: str(raw.title), passages, url: str(raw.url) };
}

async function vaquillRequest(path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<unknown> {
  const apiKey = process.env.VAQUILL_API_KEY;
  if (!apiKey) return null;

  const response = await fetch(`${VAQUILL_BASE_URL}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!response.ok) {
    throw new Error(`Vaquill API error: ${response.status} ${response.statusText}`);
  }
  return (await response.json()) as unknown;
}

/** Search US statutes and regulations. Returns [] when VAQUILL_API_KEY is not set. */
export async function searchStatutes(
  query: string,
  limit: number = 5,
  excerptChars: number = 400
): Promise<VaquillStatuteResult[]> {
  const data = await vaquillRequest('/api/v1/us/statutes/search', {
    method: 'POST',
    body: { query, limit, excerptChars },
  });
  return resultsOf(data).flatMap((r) => {
    const result = toStatuteResult(r);
    return result ? [result] : [];
  });
}

/** Fetch the plain text of one statute section. Returns null when disabled or empty. */
export async function getSectionBody(actId: string): Promise<string | null> {
  const data = await vaquillRequest(`/api/v1/us/statutes/section/${encodeURIComponent(actId)}/body`, {
    method: 'GET',
  });
  if (!isRecord(data)) return null;
  return str(data.plain) ?? str(data.content) ?? null;
}

/** Search US court opinions. Returns [] when VAQUILL_API_KEY is not set. */
export async function searchCases(
  query: string,
  limit: number = 5,
  passages: number = 2
): Promise<VaquillCaseResult[]> {
  const data = await vaquillRequest('/api/v1/us/cases/search', {
    method: 'POST',
    body: { query, limit, passages },
  });
  return resultsOf(data).flatMap((r) => {
    const result = toCaseResult(r);
    return result ? [result] : [];
  });
}
