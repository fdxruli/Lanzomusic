import assert from 'node:assert/strict';
import process from 'node:process';
import { test } from 'node:test';

// Native Node ESM, emitted JS only: no Vite, Vitest, TS loader or provider mocks.
// This test does not authorize or contact InnerTube.
delete process.env.INNERTUBE_ACCESS_AUTHORIZED;
delete process.env.INNERTUBE_PUBLIC_ENABLED;
delete process.env.INNERTUBE_EXPERIMENTAL_ENABLED;
delete process.env.INNERTUBE_OWNER_TOKEN;
const { GET } = await import('../test-results/serverless/api/youtube-search.js');
const endpoint = 'https://example.invalid/api/youtube-search?q=Elias%20Medina';

test('compiled backend loads under Node 22 and returns disabled JSON', async () => {
  assert.match(process.versions.node, /^22\./);
  const response = await GET(new Request(endpoint));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^application\/json\b/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    enabled: false, items: [], suggestions: [], nextPageToken: null,
    reason: 'PROVIDER_DISABLED'
  });
});

test('compiled backend rejects cross-site requests with controlled JSON', async () => {
  const response = await GET(new Request(endpoint, {
    headers: { 'sec-fetch-site': 'cross-site' }
  }));
  assert.equal(response.status, 403);
  assert.match(response.headers.get('content-type'), /^application\/json\b/);
  assert.deepEqual(await response.json(), { error: 'Origen no permitido.' });
});

test('private experiment fails closed even with an authorization header', async () => {
  const response = await GET(new Request(endpoint,{headers:{authorization:'Bearer invalid'}}));
  assert.equal(response.status,200);
  assert.equal((await response.json()).reason,'PROVIDER_DISABLED');
});
