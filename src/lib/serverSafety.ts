/**
 * Shared server-side safety, SSRF protection, HTML escaping, and Gemini Interactions API v2 helpers.
 */

export function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as Record<string, unknown>;

  // 1. Official @google/genai v2 convenience helper
  if (typeof obj.output_text === 'string' && obj.output_text.trim().length > 0) {
    return obj.output_text;
  }

  // 2. Official @google/genai v2 steps array
  if (Array.isArray(obj.steps)) {
    const chunks: string[] = [];
    for (const step of obj.steps) {
      if (
        step &&
        typeof step === 'object' &&
        (step as Record<string, unknown>).type === 'model_output' &&
        Array.isArray((step as Record<string, unknown>).content)
      ) {
        for (const block of (step as Record<string, unknown>).content as Array<Record<string, unknown>>) {
          if (block?.type === 'text' && typeof block.text === 'string') {
            chunks.push(block.text);
          }
        }
      }
    }
    if (chunks.length > 0) return chunks.join('');
  }

  // 3. Legacy fallback if an older response envelope returns outputs[]
  if (Array.isArray(obj.outputs)) {
    const legacy = (obj.outputs as Array<Record<string, unknown>>)
      .filter((o) => o?.type === 'text' && typeof o.text === 'string')
      .map((o) => o.text as string)
      .join('');
    if (legacy) return legacy;
  }

  return '';
}

/**
 * Returns deduplicated Gemini API keys prioritizing the server GEMINI_API_KEY
 * so a client-supplied Google Cloud TTS-only key never breaks Gemini LLM calls.
 */
export function getGeminiCandidateKeys(clientApiKey?: string): string[] {
  return Array.from(
    new Set(
      [
        process.env.GEMINI_API_KEY?.trim(),
        typeof clientApiKey === 'string' ? clientApiKey.trim() : '',
        process.env.GOOGLE_CLOUD_API_KEY?.trim()
      ].filter((k): k is string => Boolean(k))
    )
  );
}

/**
 * Validates that a user-supplied URL is a public http/https URL and blocks SSRF targets
 * (loopback, link-local cloud metadata, RFC1918 private IPs, and non-HTTP protocols).
 */
export function assertSafePublicHttpUrl(rawUrl: string): URL {
  let normalized = (rawUrl || '').trim();
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  const parsed = new URL(normalized);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./.test(host) ||
    /^fc|^fd|^fe80:/i.test(host)
  ) {
    throw new Error('Private, loopback, or internal network URLs are not permitted.');
  }

  return parsed;
}

export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHrefUrl(rawUrl: unknown): string {
  const str = String(rawUrl ?? '').trim();
  if (!str) return '#';
  try {
    const u = new URL(str);
    if (u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'mailto:') {
      return escapeHtml(u.toString());
    }
  } catch {
    // invalid URL
  }
  return '#';
}

/**
 * Safely serializes JSON for embedding inside an inline <script> tag,
 * preventing </script> breakout and reflected XSS.
 */
export function safeJsonForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Allowlists trusted BrandCommand origins for OAuth return links and postMessage targetOrigin,
 * blocking open redirects and cross-origin token exfiltration.
 */
export function sanitizeAllowedReturnOrigin(rawOrigin: unknown, fallbackOrigin = 'https://getbrandcommand.com'): string {
  const candidate = String(rawOrigin ?? '').trim();
  if (!candidate) return fallbackOrigin;
  try {
    const u = new URL(candidate);
    const host = u.hostname.toLowerCase();
    const isAllowedHttps =
      u.protocol === 'https:' &&
      (host === 'getbrandcommand.com' ||
        host === 'www.getbrandcommand.com' ||
        host === 'brandcommand.onrender.com');
    const isAllowedLocal =
      (u.protocol === 'http:' || u.protocol === 'https:') &&
      (host === 'localhost' || host === '127.0.0.1');
    if (isAllowedHttps || isAllowedLocal) {
      return u.origin;
    }
  } catch {
    // invalid origin
  }
  return fallbackOrigin;
}
