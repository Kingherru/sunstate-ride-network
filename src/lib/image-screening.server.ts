import { PROFILE_IMAGE_LIMIT, PROFILE_IMAGE_TYPES } from './provider-profile';

export type ScreeningResult = 'allowed' | 'rejected' | 'unavailable';

/** Real file type from the first bytes, never from the name or the browser-reported type. */
export function sniffImageType(bytes: Uint8Array): (typeof PROFILE_IMAGE_TYPES)[number] | null {
  const ascii = (a: number, b: number) => String.fromCharCode(...bytes.slice(a, b));
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}
export function validProfileImage(bytes: Uint8Array, declaredType: string): (typeof PROFILE_IMAGE_TYPES)[number] | null {
  if (!bytes.length || bytes.length > PROFILE_IMAGE_LIMIT) return null;
  const actual = sniffImageType(bytes);
  return actual && actual === declaredType ? actual : null;
}

/** Only an explicit "not explicit" verdict allows an image. Anything else — a refusal, odd output, an error — keeps it blocked. */
export function readVerdict(text: string): ScreeningResult {
  try {
    const parsed = JSON.parse(text) as { explicit_sexual_content?: unknown };
    if (parsed.explicit_sexual_content === false) return 'allowed';
    if (parsed.explicit_sexual_content === true) return 'rejected';
  } catch { /* fall through */ }
  return 'unavailable';
}

function base64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/**
 * Screens a business logo or banner for explicit sexual imagery before it can be stored for display.
 * Only these public-facing images are ever sent; verification documents and patient data never reach this function.
 * Fails closed: without the service or on any error the image stays blocked.
 */
export async function screenPublicImage(bytes: Uint8Array, type: (typeof PROFILE_IMAGE_TYPES)[number]): Promise<ScreeningResult> {
  if (!process.env['LOVABLE_API_KEY']) return 'unavailable';
  try {
    const { streamResponse } = await import('@lovable.dev/ai-gateway');
    const stream = await streamResponse({
      model: 'openai/gpt-6-astra',
      input: [{ role: 'user', content: [
        { type: 'input_text', text: 'You screen business logo and banner images for a transportation directory. Decide only whether the image contains explicit sexual content: nudity of genitals, buttocks or female nipples, sexual acts, or sexually explicit illustration. Ordinary photos of people, vehicles, buildings, medical equipment, swimwear in a non-sexual context and logos are not explicit. Reply with JSON only.' },
        { type: 'input_image', image_url: `data:${type};base64,${base64(bytes)}`, detail: 'low' },
      ] }],
      text: { format: { type: 'json_schema', name: 'image_screening', strict: true, schema: { type: 'object', properties: { explicit_sexual_content: { type: 'boolean' } }, required: ['explicit_sexual_content'], additionalProperties: false } } },
    });
    let text = '';
    for await (const event of stream) if (event.type === 'response.output_text.delta') text += event.delta;
    return readVerdict(text);
  } catch (error) {
    console.error('Image screening unavailable', error instanceof Error ? error.name : 'unknown');
    return 'unavailable';
  }
}
