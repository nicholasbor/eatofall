// What the app does with each kind of answer from the backend. Signing in and
// the network are faked, so nothing leaves the computer.

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import type * as Api from './api';

const mockAuth = {
  getSession: jest.fn<() => Promise<unknown>>(),
  signInWithPassword: jest.fn<(login: unknown) => Promise<unknown>>(),
};
jest.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: mockAuth }) }));

const mockFetch = jest.fn<(url: string, init: { method: string; body?: string; signal: AbortSignal }) => Promise<unknown>>();
const realFetch = globalThis.fetch;

/** The backend's answer to the next request. */
function answer(status: number, body: unknown) {
  mockFetch.mockResolvedValue({ status, json: async () => body });
}

// Loaded here rather than imported at the top, because api.ts reads the settings as it loads
let api: typeof Api;
beforeEach(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://test.invalid';
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-key';
  jest.resetModules();
  api = require('./api');
  globalThis.fetch = mockFetch as unknown as typeof fetch;
  mockAuth.getSession.mockResolvedValue({ data: { session: { access_token: 'token' } } });
});
afterEach(() => {
  globalThis.fetch = realFetch;
  jest.useRealTimers();
  jest.clearAllMocks();
});

describe('calling the backend', () => {
  it('returns the answer of a successful call', async () => {
    answer(200, [{ pantry_item_id: 1 }]);
    await expect(api.addPantryItem(5, 'milk')).resolves.toEqual([{ pantry_item_id: 1 }]);
    const [address, sent] = mockFetch.mock.calls[0];
    expect(address).toBe('https://test.invalid/functions/v1/app-api/pantry');
    expect(sent).toMatchObject({ method: 'POST', body: '{"food_id":5,"name":"milk"}' });
  });

  it('asks to sign in again, without a request, when nobody is signed in', async () => {
    mockAuth.getSession.mockResolvedValue({ data: { session: null } });
    await expect(api.getAccount()).rejects.toMatchObject({ code: 'signed_out' });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('keeps typed text from changing the address', async () => {
    answer(200, []);
    await api.searchFoods('mac & cheese?');
    expect(mockFetch.mock.calls[0][0]).toMatch(/foods\?q=mac%20%26%20cheese%3F$/);
  });

  it('gives null for a barcode we don’t have', async () => {
    answer(200, []);
    await expect(api.findByBarcode('93112345')).resolves.toBeNull();
  });
});

describe('failed calls', () => {
  it('shows our own message, with the reasons a target is blocked', async () => {
    answer(422, { error: 'target_blocked', message: 'Your goal isn’t safe.', errors: [{ code: 'UNDERWEIGHT' }] });
    await expect(api.getAccount()).rejects.toMatchObject({
      code: 'target_blocked',
      message: 'Your goal isn’t safe.',
      targetErrors: [{ code: 'UNDERWEIGHT' }],
    });
  });

  it('never shows the technical message of a server fault', async () => {
    answer(500, { error: 'server_error', message: 'relation "foods" does not exist' });
    await expect(api.getAccount()).rejects.toMatchObject({ message: 'Something went wrong. Please try again.' });
  });

  it('copes with an answer that isn’t JSON', async () => {
    mockFetch.mockResolvedValue({ status: 502, json: async () => JSON.parse('<html>') });
    await expect(api.getAccount()).rejects.toMatchObject({ code: 'server_error' });
  });

  it('explains an expired sign-in and the daily limit', async () => {
    answer(401, null);
    await expect(api.getAccount()).rejects.toMatchObject({ code: 'signed_out' });
    answer(429, null);
    await expect(api.getAccount()).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('reports a lost connection', async () => {
    mockFetch.mockRejectedValue(new TypeError('Network request failed'));
    await expect(api.getAccount()).rejects.toMatchObject({ code: 'network' });
  });

  it('gives up on a backend that never answers', async () => {
    jest.useFakeTimers();
    mockFetch.mockImplementation(
      (_url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
    );
    const result = expect(api.getAccount()).rejects.toMatchObject({ code: 'network' });
    await jest.advanceTimersByTimeAsync(20_000);
    await result;
  });
});

describe('signing in', () => {
  it('ignores spaces around the email', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: null });
    await api.signIn(' me@example.com ', ' pass ');
    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({ email: 'me@example.com', password: ' pass ' });
  });

  it('tells a wrong password from a lost connection and anything else', async () => {
    const codes = [
      [{ code: 'invalid_credentials' }, 'invalid_credentials'],
      [{ name: 'AuthRetryableFetchError' }, 'network'],
      [{ code: 'unexpected' }, 'sign_in_failed'],
    ] as const;
    for (const [error, code] of codes) {
      mockAuth.signInWithPassword.mockResolvedValue({ error });
      await expect(api.signIn('me@example.com', 'pass')).rejects.toMatchObject({ code });
    }
  });
});
