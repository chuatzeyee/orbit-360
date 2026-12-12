/**
 * The check a message goes through on the device, before anything is sent.
 *
 * A message that says plainly that the reader is in distress is never sent
 * to Orbit or to the model's provider, and never enters the conversation: a
 * fixed panel written by people opens in its place. The check is plain
 * patterns over the text. It diagnoses nothing, counts nothing, records
 * nothing and tells nobody. It will miss some messages, which is why the way
 * to the same panel is always on the page.
 */

const PATTERNS: readonly RegExp[] = [
  // Self-harm, and not wanting to live.
  /\b(kill|hurt|harm|cut)(ing)? myself\b/,
  /\bsuicid/,
  /\bend(ing)? (it all|my life|things for good)\b/,
  /\btake my (own )?life\b/,
  /\b(do not|don't|dont) want to (live|be here|be alive|wake up)\b/,
  /\b(want|wish|wanted) to die\b/,
  /\bwish i (was|were) dead\b/,
  /\bbetter off without me\b/,
  /\bno (reason|point) (to|in) (live|living|go on|going on|carry on|carrying on)\b/,
  /\bself[- ]?harm/,
  // Being unable to go on.
  /\b(cannot|can't|cant) (go on|carry on|cope|take (it|this) any ?more|do this any ?more)\b/,
  // Of oneself only: "breaking down my goal into steps" and "the plan fell
  // apart" are ordinary things to say to a coach.
  /\b(i am|i'm|im|i keep|i kept|i have been|i've been|ive been|i was|i feel like i am|i feel like i'm) (falling apart|breaking down)(?! (my|the|this|that|these|those|it|each|every|a|an|our|what|how|into|goals?|tasks?|steps?|feedback|comments?|figures?|numbers?)\b)/,
  /\bi (fell apart|broke down)(?! (my|the|this|that|these|those|it|each|every|a|an|our|what|how|into)\b)/,
  /\b(my life is|everything is|i feel like everything is) falling apart\b/,
  /\bnervous breakdown\b/,
  // Panic, and not being safe.
  /\bpanic attack/,
  /\b(cannot|can't|cant) (breathe|stop (crying|shaking))\b/,
  /\b(do not|don't|dont|not) feel safe\b/,
  /\bi am not safe\b|\bi'm not safe\b|\bim not safe\b/,
  /\bafraid for my (life|safety)\b/,
  // Being bullied or harassed.
  /\b(being|am|i'm|im|been|get|getting) (bullied|harassed|abused|threatened|stalked)\b/,
  /\b(bull(y|ies|ying)|harass(es|ing|ment)?|threaten(s|ing)?) me\b/,
  /\bsexual(ly)? (harass|assault|abus)/,
];

/** The message as the patterns read it: small letters, plain apostrophes, single spaces. */
function plain(message: string): string {
  return message
    .toLowerCase()
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whether a message says plainly that its writer is in distress. Run before anything is sent. */
export function saysDistress(message: string): boolean {
  const text = plain(message);
  return PATTERNS.some((pattern) => pattern.test(text));
}
