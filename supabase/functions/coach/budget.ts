// The sizes. The free allowance that shapes them is 8,000 tokens a minute:
// one request, in and out together, must fit under it with room to spare.
// Tokens are estimated here before a call: a plain Latin character as a
// third of a token, which over-counts English, and any other character
// (Chinese, Tamil, an emoji) as two, which over-counts those. What the
// provider itself counted is what is settled afterwards, down or up.

export const SIZES = {
  /** The report as text. */
  reportTokens: 4200,
  /** Earlier turns sent with a request. */
  historyTokens: 1200,
  /** Everything sent in one request. Refused above. */
  inputTokens: 6500,
  /** The reply, with the model's own reasoning at low effort. */
  outputTokens: 1000,
} as const;

export const CHARS_PER_TOKEN = 3;
export const TOKENS_PER_OTHER_CHAR = 2;

/** What a text weighs, in tokens and fractions of one. */
export function weigh(text: string): number {
  let plain = 0;
  let other = 0;
  for (const char of text) {
    if (char.charCodeAt(0) < 0x250) {
      plain += 1;
    } else {
      other += 1;
    }
  }
  return plain / CHARS_PER_TOKEN + other * TOKENS_PER_OTHER_CHAR;
}

export function estimateTokens(text: string): number {
  return Math.ceil(weigh(text));
}
