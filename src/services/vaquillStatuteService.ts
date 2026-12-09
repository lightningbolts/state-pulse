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

async function vaquillRequest<T>(path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<T | null> {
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
  return (await response.json()) as T;
}

/** Search US statutes and regulations. Returns [] when VAQUILL_API_KEY is not set. */
export async function searchStatutes(
  query: string,
  limit: number = 5,
  excerptChars: number = 400
): Promise<VaquillStatuteResult[]> {
  const data = await vaquillRequest<{ results?: VaquillStatuteResult[] }>('/api/v1/us/statutes/search', {
    method: 'POST',
    body: { query, limit, excerptChars },
  });
  return Array.isArray(data?.results) ? data.results : [];
}

/** Fetch the plain text of one statute section. Returns null when disabled or empty. */
export async function getSectionBody(actId: string): Promise<string | null> {
  const data = await vaquillRequest<{ plain?: string; content?: string }>(
    `/api/v1/us/statutes/section/${encodeURIComponent(actId)}/body`,
    { method: 'GET' }
  );
  return data?.plain ?? data?.content ?? null;
}

/** Search US court opinions. Returns [] when VAQUILL_API_KEY is not set. */
export async function searchCases(
  query: string,
  limit: number = 5,
  passages: number = 2
): Promise<VaquillCaseResult[]> {
  const data = await vaquillRequest<{ results?: VaquillCaseResult[] }>('/api/v1/us/cases/search', {
    method: 'POST',
    body: { query, limit, passages },
  });
  return Array.isArray(data?.results) ? data.results : [];
}
