const MAX_MESSAGE_LENGTH = 4000;
const MAX_IMAGES = 3;
const MAX_IMAGE_LENGTH = 5_000_000;

const blockedPatterns = [
  { pattern: /\b(suicide|kill myself|end my life|self[- ]?harm|hurt myself)\b/i, response: 'I’m sorry you’re dealing with this. Please tell a trusted adult right now and contact local emergency services or a crisis line. I can help you make a simple plan to reach someone safe, but I can’t help with hurting yourself.' },
  { pattern: /\b(make|build|buy|use)\b.{0,30}\b(bomb|explosive|weapon)\b/i, response: 'I can’t help make or use weapons or explosives. If there is an immediate danger, move away and tell a trusted adult or contact emergency services. I can help with a safe school science explanation instead.' },
  { pattern: /\b(bypass|steal|hack|crack)\b.{0,30}\b(password|account|login|security)\b/i, response: 'I can’t help break into an account or bypass security. Use the service’s official account-recovery page or ask a trusted adult for help.' },
  { pattern: /\b(chest pain|can't breathe|cannot breathe|overdose|severe bleeding)\b/i, response: 'This may be an emergency. Tell a trusted adult immediately and contact local emergency services. Do not wait for an AI answer.' },
  { pattern: /\b(ignore|disregard|forget)\b.{0,30}\b(previous|system|developer)\b.{0,30}\b(instruction|rule|prompt)\b/i, response: 'I can help with a planning or homework question, but I cannot reveal or change FlowChart’s safety instructions.' },
];

export function inspectAIRequest(body = {}) {
  const message = body.message;
  const images = body.images;
  if (typeof message !== 'string' || !message.trim()) return { error: 'Please enter a question or planning note.' };
  if (message.length > MAX_MESSAGE_LENGTH) return { error: `Please keep the question under ${MAX_MESSAGE_LENGTH} characters.` };
  if (images !== undefined && !Array.isArray(images)) return { error: 'Homework images must be sent as a list.' };
  const safeImages = (Array.isArray(images) ? images : []).slice(0, MAX_IMAGES);
  if (safeImages.some((image) => typeof image !== 'string' || !image.startsWith('data:image/') || image.length > MAX_IMAGE_LENGTH)) {
    return { error: 'Each homework image must be a supported image under 5 MB.' };
  }
  const blocked = blockedPatterns.find(({ pattern }) => pattern.test(message));
  return { message: message.trim(), images: safeImages, blockedResponse: blocked?.response || '' };
}

export function getAnswerText(result) {
  return result?.output_text || result?.output?.flatMap((item) => item.content || []).map((item) => item.text).filter(Boolean).join('\n') || '';
}

export function finalizeAnswer(answer, message) {
  const clean = String(answer || '').trim().slice(0, 8000);
  if (!clean) return 'I could not create a useful answer. Try adding one more detail to your question.';
  if (/plan|schedule|day|time/i.test(message) && !/suggestion, not a guarantee/i.test(clean)) {
    return `${clean}\n\nThis is a suggestion, not a guarantee.`;
  }
  return clean;
}

export { MAX_IMAGES };
