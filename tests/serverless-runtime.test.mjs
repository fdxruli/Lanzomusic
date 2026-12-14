import assert from 'node:assert/strict';
import process from 'node:process';
import { test } from 'node:test';

// Native Node ESM, emitted JS only: no Vite, Vitest, TS loader or provider mocks.
// This test does not authorize or contact InnerTube.
delete process.env.INNERTUBE_ACCESS_AUTHORIZED;
delete process.env.INNERTUBE_PUBLIC_ENABLED;
delete process.env.INNERTUBE_EXPERIMENTAL_ENABLED;
delete process.env.INNERTUBE_OWNER_TOKEN;
delete process.env.LANZO_PERSONAL_YOUTUBE_ENABLED;
const { GET, personalPreviewAllowed } = await import('../test-results/serverless/api/youtube-search.js');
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

test('personal preview search is restricted to its protected branch and host', () => {
  const env={LANZO_PERSONAL_YOUTUBE_ENABLED:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'fix/lm-playback-002',VERCEL_URL:'lanzo-music-test-fdxrulis-projects.vercel.app'};
  const request=new Request('https://'+env.VERCEL_URL+'/api/youtube-search?q=test');
  assert.equal(personalPreviewAllowed(request,env),true);
  assert.equal(personalPreviewAllowed(new Request(endpoint),env),false);
  assert.equal(personalPreviewAllowed(request,{...env,VERCEL_ENV:'production'}),false);
  assert.equal(personalPreviewAllowed(request,{...env,VERCEL_GIT_COMMIT_REF:'other'}),false);
  assert.equal(personalPreviewAllowed(request,{...env,LANZO_PERSONAL_YOUTUBE_ENABLED:'0'}),false);
});
