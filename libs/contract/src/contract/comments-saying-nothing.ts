/**
 * Orbit 360 wire contract: comments that say nothing (report templates).
 *
 * A report template says what its reports do with a comment that says
 * nothing, such as "NIL" or "-": keep it, shown and counted as today, or
 * leave it out, neither shown, counted nor exported. The administrator
 * chooses in the editor; the standard template keeps them.
 *
 * The list is the product's, not the template's: a template cannot add a
 * word to it, so the setting can never be used to remove a chosen comment
 * (moderation, which the product rules out). Leaving out happens after a group's
 * comments have been tested against the minimum, on every comment as
 * written, so it can never make a withheld group shown.
 *
 * This file imports nothing, so any contract file may read it.
 */

/** What a template does with comments that say nothing. `KEEP` is the standard's and the default. */
export const COMMENTS_SAYING_NOTHING_CHOICES = ['KEEP', 'LEAVE_OUT'] as const;
export type CommentsSayingNothing =
  (typeof COMMENTS_SAYING_NOTHING_CHOICES)[number];
export function isCommentsSayingNothing(
  value: unknown,
): value is CommentsSayingNothing {
  return (
    typeof value === 'string' &&
    (COMMENTS_SAYING_NOTHING_CHOICES as readonly string[]).includes(value)
  );
}

/**
 * The answers that say nothing, as the editor lists them to the
 * administrator. A comment says nothing when, normalised as
 * `normalisedComment` says, it is empty or equal to one of these, normalised
 * the same way. Nothing else matches: "nil needed" is kept. "No" and
 * "Nope" are not listed: to a question such as "Any concerns?" they are a
 * real reply.
 */
export const COMMENT_ANSWERS_SAYING_NOTHING = [
  '-',
  '--',
  'nil',
  'na',
  'n.a',
  'n/a',
  'none',
  'nothing',
  'no comment',
  'no comments',
  'not applicable',
  '.',
] as const;

/** Punctuation and spaces at either end of a comment. */
const SURROUNDING = /^[\p{P}\s]+|[\p{P}\s]+$/gu;

/**
 * A comment as it is compared with the list: compatibility forms folded
 * (NFKC, so full-width letters read as ordinary ones), lower-cased, every
 * run of spaces, tabs or line breaks made one space, and punctuation and
 * spaces at either end removed. Punctuation inside is kept: "n.a." becomes
 * "n.a", "N / A" stays "n / a".
 */
export function normalisedComment(comment: string): string {
  return comment
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .replace(SURROUNDING, '');
}

const SAYING_NOTHING: ReadonlySet<string> = new Set(
  COMMENT_ANSWERS_SAYING_NOTHING.map(normalisedComment),
);

/** Whether a comment says nothing: empty once normalised, or one of the list. */
export function saysNothing(comment: string): boolean {
  const normalised = normalisedComment(comment);
  return normalised === '' || SAYING_NOTHING.has(normalised);
}

/** A definition's setting; absent in every definition written before an earlier decision, the standard's among them, and then `KEEP`. */
export function commentsSayingNothingOf(definition: {
  readonly commentsSayingNothing?: CommentsSayingNothing;
}): CommentsSayingNothing {
  return definition.commentsSayingNothing ?? 'KEEP';
}
