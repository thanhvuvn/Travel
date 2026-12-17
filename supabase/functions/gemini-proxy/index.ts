const MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
const MAX_BODY_CHARS = 9_500_000;

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const expectedToken = Deno.env.get('GEMINI_PROXY_TOKEN') || '';
  const suppliedToken = request.headers.get('x-gemini-proxy-token') || '';
  if (!expectedToken || !constantTimeEqual(suppliedToken, expectedToken)) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const apiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
  if (!apiKey) return json({ error: 'Gemini is not configured' }, 503);

  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_CHARS) return json({ error: 'Request body too large' }, 413);

  let body: { parts?: unknown; systemInstruction?: unknown; responseJsonSchema?: unknown };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  if (!body || !Array.isArray(body.parts) || body.parts.length === 0 || body.parts.length > 20) {
    return json({ error: 'parts must be a non-empty array with at most 20 items' }, 400);
  }

  const parts = body.parts as GeminiPart[];
  const hasOnlySupportedParts = parts.every((part) => {
    if (!part || typeof part !== 'object') return false;
    if (typeof part.text === 'string') return true;
    const inlineData = part.inlineData;
    return Boolean(
      inlineData &&
        typeof inlineData.data === 'string' &&
        inlineData.data.length <= 8_000_000 &&
        typeof inlineData.mimeType === 'string' &&
        /^image\/(jpeg|png|webp|heic|heif)$/i.test(inlineData.mimeType)
    );
  });
  if (!hasOnlySupportedParts) return json({ error: 'Unsupported Gemini part' }, 400);
  if (body.systemInstruction !== undefined && (typeof body.systemInstruction !== 'string' || body.systemInstruction.length > 12000)) {
    return json({ error: 'Invalid system instruction' }, 400);
  }
  if (body.responseJsonSchema !== undefined && (!body.responseJsonSchema || typeof body.responseJsonSchema !== 'object' || Array.isArray(body.responseJsonSchema))) {
    return json({ error: 'Invalid response schema' }, 400);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 24_000);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts }],
          ...(body.systemInstruction ? { systemInstruction: { parts: [{ text: body.systemInstruction }] } } : {}),
          generationConfig: { temperature: 0.4, responseMimeType: 'application/json', ...(body.responseJsonSchema ? { responseJsonSchema: body.responseJsonSchema } : {}) },
        }),
      }
    );

    if (!response.ok) {
      return json({ error: 'Gemini request failed', status: response.status }, 502);
    }

    const result = await response.json();
    const text = result?.candidates?.[0]?.content?.parts?.find((part: { text?: string }) => typeof part.text === 'string')?.text;
    if (typeof text !== 'string' || !text.trim()) return json({ error: 'Gemini returned an empty response' }, 502);

    return json({
      text,
      tokensEst: result?.usageMetadata?.totalTokenCount ?? 400,
    });
  } catch {
    return json({ error: 'Gemini service unavailable' }, 502);
  } finally {
    clearTimeout(timeout);
  }
});
