const path = require('path');
const express = require('express');
const http = require('http');

const app = express();
const PORT = parseInt(process.env.PORT || '5001', 10);
const HOST = process.env.HOST || '0.0.0.0';
const UP_HOST = process.env.LIA_UPSTREAM_HOST || '127.0.0.1';
const UP_PORT = parseInt(process.env.LIA_UPSTREAM_PORT || '5000', 10);

app.use(express.json());

const API_PREFIX = '/mobile';

function stripPrefix(p) {
  return p.startsWith(API_PREFIX) ? p.slice(API_PREFIX.length) || '/' : p;
}

function sendUpstreamError(res, e) {
  const msg = String((e && e.message) || e);
  if (!res.headersSent) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Upstream LIA non raggiungibile (' + UP_HOST + ':' + UP_PORT + '): ' + msg }));
  } else {
    res.destroy();
  }
}

function proxyGet(req, res) {
  const u = new URL(req.originalUrl || '/', 'http://localhost');
  const options = {
    host: UP_HOST,
    port: UP_PORT,
    path: stripPrefix(u.pathname) + u.search,
    method: 'GET',
    headers: { ...req.headers, host: UP_HOST + ':' + UP_PORT }
  };
  const upstream = http.request(options, (ur) => {
    res.writeHead(ur.statusCode || 502, ur.headers);
    ur.pipe(res);
    ur.on('error', () => res.destroy());
  });
  upstream.on('error', (e) => sendUpstreamError(res, e));
  upstream.end();
}

app.get('/mobile/api/health', (req, res) => proxyGet(req, res));

app.post('/mobile/api/task', (req, res) => {
  const task = req.body && req.body.task;
  const sessionId = (req.body && req.body.sessionId) || 'default';
  const payload = JSON.stringify({ task: task, sessionId: sessionId });
  const u = new URL(req.originalUrl || '/', 'http://localhost');
  const options = {
    host: UP_HOST,
    port: UP_PORT,
    path: stripPrefix(u.pathname) + u.search,
    method: 'POST',
    headers: { ...req.headers, host: UP_HOST + ':' + UP_PORT, 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }
  };
  const upstream = http.request(options, (ur) => {
    res.writeHead(ur.statusCode || 502, ur.headers);
    ur.pipe(res);
    ur.on('error', () => res.destroy());
  });
  upstream.on('error', (e) => sendUpstreamError(res, e));
  upstream.end(payload);
});

app.get('/mobile/api/events', (req, res) => proxyGet(req, res));

app.use('/mobile', express.static(path.join(__dirname)));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, req, res, next) => {
  res.status(500).json({ error: String((err && err.message) || err) });
});

app.listen(PORT, HOST, () => {
  console.log('LIA Mobile (PWA) mini-server on http://' + HOST + ':' + PORT + '/mobile/');
});

module.exports = app;
