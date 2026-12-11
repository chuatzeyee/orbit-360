import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { HERE } from '../../../core/tenant/here';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { LANDING_WORDS } from '../landing.words';

/**
 * Your organisation: its own address, and the three things done to get from
 * registering to a released report. The address is written in the form this
 * build gives an organisation (a path, or a name before the service's own),
 * with a stand-in where the organisation's own name will be.
 */
@Component({
  selector: 'app-lp-organisation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueWordsComponent],
  host: {
    class: 'lp-s lp-org',
    role: 'region',
    'aria-labelledby': 'lp-org-title',
    'data-field': 'paper',
    'data-under': 'white',
    'data-turn': 'wipe',
  },
  template: `
    <div class="lp-field"><i></i></div>
    <div class="lp-wrap">
      <div class="lp-org__text">
        <h2 class="lp-title" id="lp-org-title" data-in="words" data-o="0">
          <app-neue-words [text]="w.title" />
        </h2>
      </div>
      <p class="lp-org__address" data-in="fade" data-o="4">
        <i class="lp-org__line" aria-hidden="true" data-in="rule" data-o="4"></i>
        <span data-in="rise" data-o="6">{{ address.before }}</span
        ><b data-in="rise" data-o="8">{{ w.address }}</b
        ><span data-in="rise" data-o="9">{{ address.after }}</span>
      </p>
      <ol class="lp-org__steps">
        @for (step of w.steps; track step; let at = $index) {
          <li data-in="rise" [attr.data-o]="11 + at * 3">
            <b>{{ step }}</b>
          </li>
        }
      </ol>
    </div>
  `,
  styleUrl: './organisation.section.scss',
})
export class OrganisationSection {
  protected readonly w = LANDING_WORDS.organisation;
  private readonly form = inject(HERE).form;
  /** What stands before and after the organisation's own name in its address. */
  protected readonly address =
    this.form.kind === 'subdomain'
      ? { before: '', after: `.${this.form.baseDomain}` }
      : { before: 'o/', after: '/' };
}
