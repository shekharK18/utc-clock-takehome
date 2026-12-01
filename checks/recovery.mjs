// Run from the repository root after docker compose up.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const docker = (...args) => execFileSync('docker', args, {
  encoding: 'utf8', timeout: 10_000
}).trim();
const id = docker('compose', 'ps', '-q', 'clock');
assert.ok(id, 'Start the Compose service first');
function inspect() {
  return JSON.parse(docker('inspect', id))[0];
}
const initial = inspect();
assert.equal(initial.State.Health.Status, 'healthy', 'Wait for healthy, then rerun');
const remaining = 11_000 - (Date.now() - Date.parse(initial.State.StartedAt));
if (remaining > 0) await sleep(remaining);

// Compose runs init as PID 1. Kill its Node child to simulate an abrupt crash.
docker('compose', 'exec', '-T', 'clock', 'sh', '-ec', 'pkill -KILL -x node');
const deadline = Date.now() + 30_000;
while (Date.now() < deadline) {
  const current = inspect();
  if (current.RestartCount > initial.RestartCount && current.State.Health.Status === 'healthy') {
    const response = await fetch('http://127.0.0.1:8080/time', { signal: AbortSignal.timeout(2000) });
    assert.equal(response.status, 200);
    assert.ok(Number.isFinite(Date.parse((await response.json()).utc)));
    console.log(`PASS: restart count ${initial.RestartCount} -> ${current.RestartCount}, healthy, /time returned 200`);
    process.exit(0);
  }
  await sleep(500);
}
throw new Error('Recovery exceeded 30 seconds. Inspect docker compose logs clock');
