import { Injectable, signal } from '@angular/core';

/** What the comment check knows beside the text, from the form that is open. */
export interface CommentCheckFacts {
  /** The people this form is about. */
  readonly revieweeNames: readonly string[];
  readonly anonymous: boolean;
  readonly questionnaireWords: readonly string[];
}

/**
 * The open form's facts for the comment check; `null` where no form has set
 * them, and no comment is then checked. Held in memory only.
 */
@Injectable({ providedIn: 'root' })
export class CommentCheckContext {
  readonly held = signal<CommentCheckFacts | null>(null);
  /** The signed-in person's name, as the shell knows it. */
  readonly reviewerName = signal('');
}
