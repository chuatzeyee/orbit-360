import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { QuestionProgress } from '@orbit360/contract';
import { IconComponent } from '../../../shared/ui';
import { MY_SURVEYS_ADDRESS } from '../addresses';
import { BACK_TO_MY_SURVEYS } from '../words';
import { answeredShare } from './progress';

/**
 * The session bar of a form in focus mode: a
 * sticky glass bar with the way back to My feedback, the form's overline and title (the
 * page's main heading), the people it is for, the visibility chip and the save state,
 * and a 3-pixel line of the answers given. The people, the chip and the save
 * state are projected (`bar-people`, `bar-chip`, `bar-save`), so that each form keeps
 * its own. The line is a progressbar that says its figure in words: every question
 * answered, required or optional, out of all of them.
 */
@Component({
  selector: 'app-session-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, RouterLink],
  host: { '[class.crowded]': 'crowded()' },
  styleUrl: './session-bar.component.scss',
  template: `
    <div class="bar-in">
      <a class="icon-btn bordered back" [routerLink]="mySurveys" [title]="back">
        <app-icon name="back" /><span class="vh">{{ back }}</span>
      </a>
      <div class="bar-t">
        @if (overline()) {
          <p class="overline">{{ overline() }}</p>
        }
        <h1 class="bar-h">{{ heading() }}</h1>
      </div>
      <div class="bar-people"><ng-content select="[bar-people]" /></div>
      <div class="bar-chip"><ng-content select="[bar-chip]" /></div>
      <div class="bar-save"><ng-content select="[bar-save]" /></div>
    </div>
    @if (progress(); as p) {
      @if (p.questionCount > 0) {
        <div
          class="bar-line"
          role="progressbar"
          aria-valuemin="0"
          [attr.aria-valuemax]="p.questionCount"
          [attr.aria-valuenow]="p.answeredCount"
          [attr.aria-valuetext]="
            p.answeredCount + ' of ' + p.questionCount + ' questions answered'
          "
          aria-label="Questions answered"
        >
          <i [style.width.%]="share()"></i>
        </div>
      }
    }
  `,
})
export class SessionBarComponent {
  /** The form's title: the page's one main heading. */
  readonly heading = input.required<string>();
  /** Above the title: "Review session, Year-end 360 review 2026". */
  readonly overline = input('');
  /** Several people share the bar: on a phone they take the title's room. */
  readonly crowded = input(false);
  /** Questions answered out of every question, required or optional, across the form. */
  readonly progress = input<QuestionProgress | null>(null);

  protected readonly mySurveys = MY_SURVEYS_ADDRESS;
  protected readonly back = BACK_TO_MY_SURVEYS;

  protected readonly share = computed(() => {
    const p = this.progress();
    return p ? answeredShare(p) : 0;
  });
}
