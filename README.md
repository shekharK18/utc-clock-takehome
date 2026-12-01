# UTC Clock

A small HTTP service for reading the current UTC time. The quick path takes one command and needs only Docker with Compose v2. Everything runs on your laptop. The first build downloads the public Node image.

## Start and check

From the repository root:

```sh
docker compose up --build -d --wait
```

Open [the clock](http://127.0.0.1:8080/time) to get a timestamp such as `{"utc":"2026-12-01T12:30:00.000Z"}`. Open [health](http://127.0.0.1:8080/health) to get `{"status":"ok"}`. Run `docker compose ps` to see Docker's health status. Stop and remove the container with `docker compose down`.

## What the checks prove

| Check | How to run | Success condition |
| --- | --- | --- |
| HTTP contract | The Docker build runs the tests. To rerun directly with Node 24.2+, use `node --test server.test.mjs`. | Three tests cover health, current UTC time, and the 404/405 responses. |
| Process crash | With Compose healthy and Node 24.2+ on your host, run `node checks/recovery.mjs`. | Same container ID, higher restart count, healthy probe and a valid timestamp within the polling window. |
| Rolling update under load | Follow the optional kind demo below. | Both release identifiers appear in the request counts, with zero observed errors. |

The app uses only Node's standard library. The Docker build runs the HTTP tests in one stage and copies only the server into the final image. The runtime uses the unprivileged node user. Compose publishes the port on loopback.

The recovery drill deliberately kills the Node process. Compose runs a small init process as PID 1, so killing Node ends the container. Docker restarts it under the `unless-stopped` policy. A health probe by itself reports failures and does not restart a hung Compose process.

## Optional: update under traffic with kind

Prerequisites: Docker, kind, kubectl and Node 24.2+. Use the dedicated local cluster named below. The kind node image is downloaded on first use. All kubectl commands explicitly select this cluster.

```sh
kind create cluster --name clock-demo --config kind/cluster.yaml
docker build -t utc-clock:local .
kind load docker-image utc-clock:local --name clock-demo
kubectl --context kind-clock-demo -n default apply -f kind/clock.yaml
node checks/rollout.mjs
```

The script sends repeated HTTP requests through a stable Service at localhost:18080. It changes a release identifier in the Deployment's pod template, forcing a real rolling replacement with the same application image. New connections exercise Service routing throughout the rollout. Each response must contain a valid timestamp and release header. The script prints counts by release and exits with an error if any sampled request fails or either release is missing.

Two replicas serve requests. Kubernetes can add one replacement and requires it to stay ready for three seconds before reducing the old replicas. A terminating pod keeps serving briefly during endpoint propagation, then Node handles SIGTERM by closing the listener and finishing active requests. The counts describe the traffic sampled on this laptop. The demo does not simulate losing the single kind node.

Inspect a stalled rollout with `kubectl --context kind-clock-demo -n default describe deployment clock`. Clean up the demo with `kind delete cluster --name clock-demo`.

## Short runbook

**Alert I would add:** Probe the user-facing /time route every 10 seconds and alert after three consecutive failures or invalid timestamps. This detects the failure a caller experiences, including a broken clock route while /health still answers.

1. Check `docker compose ps`, then request both routes to distinguish a stopped container from an application error.
2. Read `docker compose logs --tail=50 clock`. For a startup port conflict, free host port 8080 and retry. For repeated exits, inspect the process error before restarting.
3. After correcting the cause, run the start command again. Verify both routes and check that the restart count has stopped rising.

**With more time:** I would test a deliberately unready release and verify that the old replicas keep serving while the rollout stalls. The current drill covers a successful update.
