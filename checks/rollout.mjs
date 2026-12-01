// Run against the dedicated local kind cluster from the README.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';

const exec = promisify(execFile);
const kube = (...args) => exec('kubectl', ['--context', 'kind-clock-demo', '-n', 'default', ...args], { timeout: 100_000 });
const endpoint = 'http://127.0.0.1:18080/time';
async function sample() {
  const response = await fetch(endpoint, {
    headers: { Connection: 'close' },
    signal: AbortSignal.timeout(2000)
  });
  assert.equal(response.status, 200);
  assert.ok(Number.isFinite(Date.parse((await response.json()).utc)));
  const release = response.headers.get('x-release');
  assert.ok(release, 'Missing release header');
  return release;
}

await kube('rollout', 'status', 'deployment/clock', '--timeout=90s');
const before = await sample();
const target = 'demo-' + Date.now();
const counts = new Map();
let failures = 0;
let running = true;
const traffic = (async () => {
  while (running) {
    try {
      const release = await sample();
      counts.set(release, (counts.get(release) ?? 0) + 1);
    } catch (error) {
      failures++;
      console.error('Failed request:', error.message);
    }
    await sleep(100);
  }
})();

try {
  await sleep(700);
  await kube('set', 'env', 'deployment/clock', 'RELEASE=' + target);
  await kube('rollout', 'status', 'deployment/clock', '--timeout=90s');
  await sleep(2000);
} finally {
  running = false;
  await traffic;
  console.table(Object.fromEntries(counts));
  console.log('Failed requests:', failures);
}
assert.ok(counts.has(before) && counts.has(target), 'Expected responses from both releases');
assert.equal(failures, 0, 'Observed failed requests during the rollout');
console.log('PASS: both releases served traffic with zero observed failures');
