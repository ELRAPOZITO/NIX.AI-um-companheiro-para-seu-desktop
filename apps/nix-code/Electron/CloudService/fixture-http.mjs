import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { serve } from './worker.mjs';
import { fixtureSecret, localLedger } from './fixture.mjs';

const env = { NIX_AUTH_SECRET: fixtureSecret, GEMINI_API_KEY: 'fixture-key', QUOTAS: localLedger() };
const fakeGemini = async () => new Response(
  'data: {"candidates":[{"content":{"parts":[{"text":"Oi "}]} }]}\n\n' +
  'data: {"candidates":[{"content":{"parts":[{"text":"NIX"}]},"finishReason":"STOP"}]}\n\n',
  { headers: { 'content-type': 'text/event-stream' } },
);

createServer(async (incoming, outgoing) => {
  try {
    const init = { method: incoming.method, headers: incoming.headers };
    if (incoming.method === 'POST') {
      init.body = Readable.toWeb(incoming);
      init.duplex = 'half';
    }
    const response = await serve(new Request('http://127.0.0.1' + incoming.url, init), env, fakeGemini);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch { outgoing.writeHead(500).end(); }
}).listen(Number(process.argv[2]), '127.0.0.1');
