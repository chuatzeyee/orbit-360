import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import type { DefinitionProblem } from '@orbit360/contract';
import { IconComponent } from '../../../../../shared/ui';
import { BuilderStore } from '../builder.store';
import { BUILDER, problemsWords } from '../words';
import { placeOfProblem } from './problem-paths';

/**
 * What stands between the design and publication: a bar at the foot of the
 * canvas that opens into the list. Each problem is a button that goes to the
 * page, the block and the tab where it is put right.
 */
@Component({
  selector: 'app-problems-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    @let count = store.problems().length;
    <button
      type="button"
      class="bar"
      [class.bad]="count > 0"
      [attr.aria-expanded]="count > 0 ? open() : null"
      aria-controls="problems-list"
      [disabled]="count === 0"
      (click)="open.set(!open())"
    >
      <app-icon [name]="count > 0 ? 'warning' : 'check'" [size]="16" />
      <span>{{ count > 0 ? heading() : words.noProblems }}</span>
      @if (count > 0) {
        <app-icon
          class="turn"
          [name]="open() ? 'chevron-down' : 'chevron-up'"
          [size]="16"
        />
      }
    </button>
    <ul class="list" id="problems-list" role="list" [hidden]="!open() || count === 0">
      @for (problem of store.problems(); track $index) {
        <li>
          <button type="button" class="problem" (click)="goTo.emit(problem)">
            <span class="where">{{ whereOf(problem) }}</span>
            <span class="what">{{ problem.message }}</span>
          </button>
        </li>
      }
    </ul>
  `,
  styleUrl: './problems-panel.component.scss',
})
export class ProblemsPanelComponent {
  readonly goTo = output<DefinitionProblem>();

  protected readonly store = inject(BuilderStore);
  protected readonly words = BUILDER;
  protected readonly open = signal(false);
  protected readonly heading = computed(() => {
    const words = problemsWords(this.store.problems().length);
    return words.charAt(0).toUpperCase() + words.slice(1) + ' to put right';
  });

  protected whereOf(problem: DefinitionProblem): string {
    const design = this.store.design();
    const place = design ? placeOfProblem(problem.path, design) : null;
    if (!place || place.page === null) {
      return place?.panel === 'THEME'
        ? 'Theme'
        : place?.panel === 'NAME'
          ? 'Name'
          : 'Design';
    }
    return `Page ${place.page + 1}`;
  }
}
