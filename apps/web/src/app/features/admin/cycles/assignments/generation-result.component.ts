import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { AssignmentGenerationResult } from '@orbit360/contract';
import { IconComponent } from '../../../../shared/ui';
import { GENERATION, invalidAssignment } from '../cycle-words';

/**
 * What a generation did: the assignments added and removed, by rater
 * group; the reviewees with no recorded manager; and each assignment that no longer
 * satisfies the rules. It stays on the page beside the list, and is announced politely
 * when it appears: it does not live only in a toast.
 */
@Component({
  selector: 'app-generation-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { role: 'status' },
  template: `
    @for (line of lines(); track line) {
      <p>{{ line }}</p>
    }
    @if (result().invalidAssignments.length > 0) {
      <div class="alert caution invalid">
        <app-icon name="warning" />
        <div>
          <p class="alert-title">
            {{ words.invalid(result().invalidAssignments.length) }}
          </p>
          <ul>
            @for (finding of invalid(); track finding) {
              <li>{{ finding }}</li>
            }
          </ul>
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: var(--measure);
    }

    p + p {
      margin-top: var(--space-1);
    }

    .invalid {
      margin-top: var(--space-4);
    }

    ul {
      margin: var(--space-1) 0 0;
      padding-left: var(--space-5);
    }
  `,
})
export class GenerationResultComponent {
  readonly result = input.required<AssignmentGenerationResult>();

  protected readonly words = GENERATION;

  protected readonly lines = computed(() => {
    const { groups, rateesWithoutManagerCount } = this.result();
    const added = groups.map((group) => ({
      raterGroupType: group.raterGroupType,
      count: group.addedCount,
    }));
    const removed = groups.map((group) => ({
      raterGroupType: group.raterGroupType,
      count: group.removedCount,
    }));
    const any = (counts: typeof added) => counts.some(({ count }) => count > 0);
    return [
      any(added) ? this.words.added(added) : '',
      any(removed) ? this.words.removed(removed) : '',
      !any(added) && !any(removed) ? this.words.nothing : '',
      rateesWithoutManagerCount > 0
        ? this.words.withoutManager(rateesWithoutManagerCount)
        : '',
    ].filter(Boolean);
  });

  protected readonly invalid = computed(() =>
    this.result().invalidAssignments.map(invalidAssignment),
  );
}
