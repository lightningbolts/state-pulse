import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { searchStatutes, getSectionBody, searchCases, isVaquillEnabled } from '@/services/vaquillStatuteService';

const jsonResponse = (body: unknown, ok = true, status = 200) =>
  ({ ok, status, statusText: ok ? 'OK' : 'Error', json: async () => body }) as Response;

describe('vaquillStatuteService', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is off and makes no request without VAQUILL_API_KEY', async () => {
    vi.stubEnv('VAQUILL_API_KEY', '');
    expect(isVaquillEnabled()).toBe(false);
    expect(await searchStatutes('data breach notification')).toEqual([]);
    expect(await getSectionBody('act-1')).toBeNull();
    expect(await searchCases('adverse possession')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('searches statutes with a bearer header and returns results', async () => {
    vi.stubEnv('VAQUILL_API_KEY', 'test-key');
    fetchMock.mockResolvedValue(jsonResponse({ results: [{ actId: 'a1', citation: 'X', excerpt: 'text' }] }));
    const results = await searchStatutes('data breach', 3, 200);
    expect(results).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.vaquill.ai/api/v1/us/statutes/search');
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(init.body)).toEqual({ query: 'data breach', limit: 3, excerptChars: 200 });
  });

  it('fetches a section body, preferring plain over content', async () => {
    vi.stubEnv('VAQUILL_API_KEY', 'test-key');
    fetchMock.mockResolvedValue(jsonResponse({ plain: 'plain text', content: 'other' }));
    expect(await getSectionBody('act/1')).toBe('plain text');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.vaquill.ai/api/v1/us/statutes/section/act%2F1/body');
  });

  it('searches cases and returns passages', async () => {
    vi.stubEnv('VAQUILL_API_KEY', 'test-key');
    fetchMock.mockResolvedValue(
      jsonResponse({ results: [{ citation: 'C', title: 'T', passages: [{ opinionId: '9', text: 'p' }], url: 'u' }] })
    );
    const results = await searchCases('negligence');
    expect(results[0].passages[0].opinionId).toBe('9');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.vaquill.ai/api/v1/us/cases/search');
  });

  it('turns null fields into undefined and drops rows without an actId', async () => {
    vi.stubEnv('VAQUILL_API_KEY', 'test-key');
    fetchMock.mockResolvedValue(
      jsonResponse({ results: [{ actId: 'a1', title: null, citation: 'X' }, { actId: null, title: 'no id' }, null] })
    );
    const results = await searchStatutes('x');
    expect(results).toEqual([
      { actId: 'a1', citation: 'X', title: undefined, sectionTitle: undefined, excerpt: undefined, sourceUrl: undefined, htmlUrl: undefined },
    ]);
  });

  it('returns null for an empty section body and falls back to non-empty content', async () => {
    vi.stubEnv('VAQUILL_API_KEY', 'test-key');
    fetchMock.mockResolvedValueOnce(jsonResponse({ plain: '', content: null }));
    expect(await getSectionBody('a1')).toBeNull();
    fetchMock.mockResolvedValueOnce(jsonResponse({ plain: '', content: 'content text' }));
    expect(await getSectionBody('a1')).toBe('content text');
  });

  it('drops case passages with a missing id or empty text', async () => {
    vi.stubEnv('VAQUILL_API_KEY', 'test-key');
    fetchMock.mockResolvedValue(
      jsonResponse({ results: [{ citation: null, passages: [{ opinionId: 9, text: 'p' }, { opinionId: null, text: 'q' }, { opinionId: '2', text: '' }] }] })
    );
    const [result] = await searchCases('x');
    expect(result.citation).toBeUndefined();
    expect(result.passages).toEqual([{ opinionId: '9', text: 'p' }]);
  });

  it('throws on a non-OK response', async () => {
    vi.stubEnv('VAQUILL_API_KEY', 'test-key');
    fetchMock.mockResolvedValue(jsonResponse({}, false, 401));
    await expect(searchStatutes('x')).rejects.toThrow('Vaquill API error: 401');
  });
});
