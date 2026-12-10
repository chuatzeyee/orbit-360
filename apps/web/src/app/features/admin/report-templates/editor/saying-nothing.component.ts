import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  COMMENT_ANSWERS_SAYING_NOTHING,
  commentsSayingNothingOf,
  type CommentsSayingNothing,
  type DefinitionProblem,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import { IconComponent } from '../../../../shared/ui';
import { isOffered } from './offer';
import { problemsAt } from './problems';

/** What each choice does, in the words the administrator reads. */
const CHOICE_WORDS: Readonly<Record<CommentsSayingNothing, string>> = {
  KEEP: 'Keep them: shown and counted as written',
  LEAVE_OUT: 'Leave them out: not shown, counted or exported',
};

/**
 * *Comments that say nothing*: whether the template's reports
 * keep comments such as "NIL" or "-", or leave them out. One setting for the whole
 * template, shown at template level beside the blocks; keeping is the default. The product's
 * list of such answers is shown beside the choice, so the administrator sees exactly
 * what would be left out. Leaving out is offered only while its option is agreed.
 */
@Component({
  selector: 'app-saying-nothing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  templateUrl: './saying-nothing.component.html',
  styleUrls: ['./settings.scss', './saying-nothing.component.scss'],
})
export class SayingNothingComponent {
  readonly definition = input.required<ReportTemplateDefinition>();
  readonly problems = input<readonly DefinitionProblem[]>([]);
  readonly changed = output<ReportTemplateDefinition>();

  protected readonly words = CHOICE_WORDS;
  protected readonly answers = COMMENT_ANSWERS_SAYING_NOTHING;
  protected readonly choices: readonly CommentsSayingNothing[] = isOffered(
    'LEAVE_OUT_SAYING_NOTHING',
  )
    ? ['KEEP', 'LEAVE_OUT']
    : ['KEEP'];

  protected readonly chosen = computed(() =>
    commentsSayingNothingOf(this.definition()),
  );

  protected readonly error = computed(() =>
    problemsAt(this.problems(), 'commentsSayingNothing').join(' '),
  );

  /** The hint and the list, and the error while there is one, read with the choice. */
  protected readonly describedBy = computed(() =>
    [
      'said-nothing-hint',
      'said-nothing-list',
      ...(this.error() ? ['said-nothing-error'] : []),
    ].join(' '),
  );

  protected choose(value: CommentsSayingNothing): void {
    if (value !== this.chosen()) {
      this.changed.emit({
        ...this.definition(),
        commentsSayingNothing: value,
      });
    }
  }
}
