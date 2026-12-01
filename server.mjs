import http from 'node:http';

export function handleRequest(request, response) {
  const path = request.url.split('?')[0];
  const send = (status, body, headers = {}) => {
    response.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Release': process.env.RELEASE ?? 'local',
      ...headers
    });
    response.end(JSON.stringify(body) + '\n');
  };

  if (path !== '/health' && path !== '/time') {
    return send(404, { error: 'Route not found' });
  }
  if (request.method !== 'GET') {
    return send(405, { error: 'Use GET' }, { Allow: 'GET' });
  }
  if (path === '/health') {
    return send(200, { status: 'ok' });
  }
  send(200, { utc: new Date().toISOString() });
}

if (import.meta.main) {
  const server = http.createServer(handleRequest);
  server.listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => {
    console.log(`Listening on port ${server.address().port}`);
  });
  process.on('SIGTERM', () => server.close());
}
