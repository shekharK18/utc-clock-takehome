import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { once } from 'node:events';
import { handleRequest } from './server.mjs';

const name = 'utc-clock-' + randomUUID();
const socketPath = process.platform === 'win32'
  ? '\\\\.\\pipe\\' + name
  : join(tmpdir(), name + '.sock');
const server = http.createServer(handleRequest);

before(async () => {
  server.listen(socketPath);
  await once(server, 'listening');
});
after(() => new Promise(resolve => server.close(resolve)));

async function request(path, method = 'GET') {
  const req = http.request({ socketPath, path, method, agent: false });
  const ready = once(req, 'response');
  req.end();
  const [response] = await ready;
  let text = '';
  for await (const chunk of response) text += chunk;
  return { status: response.statusCode, headers: response.headers, body: JSON.parse(text) };
}

test('health endpoint reports ok', async () => {
  const response = await request('/health');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { status: 'ok' });
  assert.equal(response.headers['x-release'], process.env.RELEASE ?? 'local');
});

test('time endpoint returns the current UTC instant', async () => {
  const start = Date.now();
  const response = await request('/time');
  assert.equal(response.status, 200);
  const timestamp = Date.parse(response.body.utc);
  assert.equal(new Date(timestamp).toISOString(), response.body.utc);
  assert.ok(timestamp >= start && timestamp <= Date.now());
});

test('unknown routes and unsupported methods are distinguishable', async () => {
  assert.equal((await request('/missing')).status, 404);
  const response = await request('/time', 'POST');
  assert.equal(response.status, 405);
  assert.equal(response.headers.allow, 'GET');
});
