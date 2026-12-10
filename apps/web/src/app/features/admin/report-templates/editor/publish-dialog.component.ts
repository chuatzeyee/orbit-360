import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import type { DefinitionProblem } from '@orbit360/contract';
import { DialogComponent } from '../../../../shared/ui';
import { problemsWords } from '../words';

/**
 * Publishing: the dialog either lists
 * every problem, each a link to the place to put it right, or says which version
 * publishing creates and that a published version never changes. Unsaved
 * changes are saved first: publishing publishes the draft as stored.
 */
@Component({
  selector: 'app-publish-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent],
  template: `
    <app-dialog
      [(open)]="open"
      [heading]="heading()"
      [confirmLabel]="
        blocked()
          ? 'Go to the first problem'
          : 'Publish version ' + nextVersion()
      "
      backLabel="Keep editing"
      kind="primary"
      icon="publish"
      [tone]="blocked() ? 'rose' : 'emerald'"
      [busy]="busy()"
      (confirmed)="confirm()"
    >
      @if (blocked()) {
        <p>
          Put right each problem, then publish. Nothing is published until every
          one is put right.
        </p>
        <ul class="problems">
          @for (problem of problems(); track $index) {
            <li>
              <button type="button" class="link" (click)="goTo.emit(problem)">
                {{ problem.message }}
              </button>
            </li>
          }
        </ul>
      } @else {
        <p>
          Version {{ nextVersion() }} will hold this draft exactly as it is now.
          A published version never changes; to change it later, start a new
          draft.
        </p>
        @if (dirty()) {
          <p>Your unsaved changes are saved first.</p>
        }
      }
    </app-dialog>
  `,
  styles: `
    p {
      margin: 0 0 var(--space-3);
    }

    .problems {
      display: grid;
      gap: var(--space-2);
      margin: 0 0 var(--space-3);
      padding-left: var(--space-5);
    }

    .link {
      padding: 0;
      border: 0;
      background: none;
      color: var(--royal-deep);
      font: inherit;
      text-align: left;
      text-decoration: underline;
      cursor: pointer;
    }
  `,
})
export class PublishDialogComponent {
  readonly open = model(false);
  readonly problems = input<readonly DefinitionProblem[]>([]);
  readonly nextVersion = input.required<number>();
  readonly dirty = input(false);
  readonly busy = input(false);
  readonly confirmed = output<void>();
  readonly goTo = output<DefinitionProblem>();

  protected readonly blocked = computed(() => this.problems().length > 0);
  protected readonly heading = computed(() =>
    this.blocked()
      ? `Put right ${problemsWords(this.problems().length)} before publishing`
      : `Publish version ${this.nextVersion()}?`,
  );

  protected confirm(): void {
    const first = this.problems()[0];
    if (first) {
      this.goTo.emit(first);
      return;
    }
    this.confirmed.emit();
  }
}
