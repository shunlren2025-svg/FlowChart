import { AI_INSTRUCTIONS, MODEL } from '../server/ai-instructions.mjs';
import { finalizeAnswer, getAnswerText, inspectAIRequest } from '../server/ai-safety.mjs';

async function getKey() {
  const keygenUrl = process.env.KEYGEN_URL;
  const keygenToken = process.env.KEYGEN_TOKEN;
  if (!keygenUrl || !keygenToken) {
    throw new Error('Vercel needs KEYGEN_URL and KEYGEN_TOKEN to use the online AI helper.');
  }

  const response = await fetch(keygenUrl, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${keygenToken}` },
  });
  const raw = await response.text();
  let body = {};
  try { body = JSON.parse(raw); } catch { body = raw.trim(); }
  if (!response.ok) throw new Error(`The online key service returned HTTP ${response.status}.`);
  const key = (typeof body === 'string' ? body : body.key || body.apiKey || body.value || body.secret || body.data?.key || body.data?.apiKey || body.data?.value || '').trim();
  if (!key) throw new Error('The online key service did not return an AI key. KEYGEN_URL must point to its JSON API endpoint.');
  return key;
}

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Use POST to ask FlowChart a question.' });
    return;
  }

  try {
    const body = typeof request.body === 'string' ? JSON.parse(request.body) : (request.body || {});
    const request = inspectAIRequest(body);
    if (request.error) { response.status(400).json({ error: request.error }); return; }
    if (request.blockedResponse) { response.status(200).json({ answer: request.blockedResponse, safety: 'blocked' }); return; }

    const apiKey = await getKey();
    const content = [{ type: 'input_text', text: request.message }];
    for (const image of request.images) content.push({ type: 'input_image', image_url: image });
    const openAiResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: MODEL, instructions: AI_INSTRUCTIONS, input: [{ role: 'user', content }] }),
    });
    const result = await openAiResponse.json().catch(() => ({}));
    if (!openAiResponse.ok) throw new Error('The AI could not answer right now. Please try again.');
    const answer = getAnswerText(result);
    response.status(200).json({ answer: finalizeAnswer(answer, request.message) });
  } catch (error) {
    response.status(500).json({ error: error?.message || 'The online AI helper is unavailable right now.' });
  }
}
