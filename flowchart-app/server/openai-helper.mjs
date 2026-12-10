import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import { AI_INSTRUCTIONS, MODEL } from './ai-instructions.mjs';

const PORT = Number(process.env.FLOWCHART_PORT || 8787);
const ENV_PATH = new URL('../.env', import.meta.url);

function readLocalEnv() {
  const values = {};
  try {
    for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)\s*$/);
      if (match) values[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  } catch {
    // The environment variables may still be available when .env is absent.
  }
  return values;
}

async function getKey() {
  const localEnv = readLocalEnv();
  const directKey = process.env.OPENAI_API_KEY || localEnv.OPENAI_API_KEY;
  if (directKey && directKey !== 'paste-your-key-here') return directKey;

  const keygenUrl = process.env.KEYGEN_URL || localEnv.KEYGEN_URL;
  const keygenToken = process.env.KEYGEN_TOKEN || localEnv.KEYGEN_TOKEN;
  if (!keygenUrl || !keygenToken) return '';
  try {
    const response = await fetch(keygenUrl, { headers: { Accept: 'application/json', Authorization: `Bearer ${keygenToken}` } });
    const raw = await response.text();
    let body = {};
    try { body = JSON.parse(raw); } catch { body = raw.trim(); }
    if (!response.ok) throw new Error(`Keygen returned HTTP ${response.status}.`);
    const key = (typeof body === 'string' ? body : body.key || body.apiKey || body.value || body.secret || body.data?.key || body.data?.apiKey || body.data?.value || '').trim();
    if (!key) throw new Error('Keygen did not return an AI key. KEYGEN_URL must point to its JSON API endpoint.');
    return key;
  } catch {
    return '';
  }
}

function localAddresses() {
  const addresses = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal) addresses.push(entry.address);
    }
  }
  return addresses;
}

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  response.end(JSON.stringify(body));
}

const server = http.createServer(async (request, response) => {
  if (request.method === 'OPTIONS') {
    response.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' });
    response.end();
    return;
  }
  if (request.method === 'GET' && request.url === '/health') {
    sendJson(response, 200, { ok: true, helper: 'FlowChart AI helper' });
    return;
  }
  if (request.method !== 'POST' || request.url !== '/ai') {
    sendJson(response, 404, { error: 'Not found' });
    return;
  }

  let raw = '';
  request.on('data', (chunk) => { raw += chunk; });
  request.on('end', async () => {
    try {
      const { message, images = [] } = JSON.parse(raw || '{}');
      if (typeof message !== 'string' || !message.trim()) {
        sendJson(response, 400, { error: 'Please enter a question or planning note.' });
        return;
      }
      const apiKey = await getKey();
      if (!apiKey || apiKey === 'paste-your-key-here') {
        sendJson(response, 503, { error: 'The AI helper needs a valid key in the local .env file, or KEYGEN_URL must point to a working JSON key endpoint.' });
        return;
      }
      const content = [{ type: 'input_text', text: message.trim() }];
      for (const image of Array.isArray(images) ? images.slice(0, 3) : []) {
        if (typeof image === 'string' && image.startsWith('data:image/')) content.push({ type: 'input_image', image_url: image });
      }
      const openAiResponse = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: MODEL, instructions: AI_INSTRUCTIONS, input: [{ role: 'user', content }] })
      });
      const result = await openAiResponse.json();
      if (!openAiResponse.ok) {
        sendJson(response, 502, { error: 'The AI could not answer right now. Check the key and the helper.' });
        return;
      }
      const answer = result.output_text || result.output?.flatMap((item) => item.content || []).map((item) => item.text).filter(Boolean).join('\n') || '';
      sendJson(response, 200, { answer: answer || 'I could not find an answer. Try asking in a different way.' });
    } catch {
      sendJson(response, 500, { error: 'I could not reach the AI. Check the key and the helper.' });
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const urls = localAddresses().map((address) => `http://${address}:${PORT}`);
  console.log(`FlowChart AI helper is ready on port ${PORT}.`);
  if (urls.length) console.log(`Phone helper address: ${urls[0]}`);
});
