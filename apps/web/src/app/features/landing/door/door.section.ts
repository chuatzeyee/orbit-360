import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type TemplateRef,
  ViewEncapsulation,
  input,
} from '@angular/core';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { LandingRingComponent } from '../ring/landing-ring.component';

/** What the short sheet says round the ways in. */
export interface Door {
  /** The page's one heading: what Orbit is. */
  readonly heading: string;
  /** The link to the whole account of the product at Orbit's own address, or none. */
  readonly about: { readonly href: string; readonly words: string } | null;
  /** The configured support contact, or none. */
  readonly contact: string | null;
  /** The product's sentence on combined answers. */
  readonly note: string;
}

/**
 * The short front door, at an organisation's address and where Orbit sent
 * the tab on to sign in once more: one page of the landing, on its ink
 * field and in its face. What Orbit is and the link to the whole account of
 * it stand at the top; the ways in stand beside them, whole.
 */
@Component({
  selector: 'app-lp-door',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NgTemplateOutlet, NeueWordsComponent, LandingRingComponent],
  host: {
    class: 'lp-s lp-door',
    role: 'region',
    'aria-labelledby': 'sign-in-title',
    'data-field': 'ink',
  },
  template: `
    <div class="lp-field"><i></i></div>
    <div class="lp-wrap">
      <div class="lp-door__text">
        <h1
          class="lp-title lp-door__title"
          id="sign-in-title"
          tabindex="-1"
          data-in="words"
          data-o="0"
        >
          <app-neue-words [text]="door().heading" />
        </h1>
        @if (door().about; as about) {
          <p class="lp-door__about" data-in="fade" data-o="7">
            <a [href]="about.href">{{ about.words }}</a>
          </p>
        }
        <app-lp-ring class="lp-door__ring" />
      </div>
      <div class="lp-door__side" data-in="rise" data-o="8">
        <div
          class="lp-door__ways"
          [class.lp-on-field]="!sheet()"
          [class.lp-ways--sheet]="sheet()"
        >
          <ng-container *ngTemplateOutlet="ways()" />
        </div>
        @if (door().contact; as contact) {
          <p class="lp-small help">For help, contact {{ contact }}.</p>
        }
        <p class="lp-small lp-door__note">{{ door().note }}</p>
      </div>
    </div>
  `,
  styleUrl: './door.section.scss',
})
export class DoorSection {
  readonly door = input.required<Door>();
  readonly ways = input.required<TemplateRef<unknown>>();
  /** The ways in are a long form: set on a sheet of their own. */
  readonly sheet = input(false);
}
