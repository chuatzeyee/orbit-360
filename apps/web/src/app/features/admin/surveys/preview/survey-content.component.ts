import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  NO_PICTURES,
  type PicturesByItem,
} from '../../../../shared/ui/survey-images/pictures-by-item';
import { SurveyImagesComponent } from '../../../../shared/ui/survey-images/survey-images.component';
import type { SurveyDraft } from '../draft/draft-model';
import { QuestionViewComponent } from './question-view.component';

/**
 * A whole survey for an author to read: every section, and for
 * each question its title, its category, both wordings and its control. Nothing in it
 * edits, so it serves the Review step and the read-only page of a survey that has no
 * draft alike. Author text is drawn by interpolation only.
 */
@Component({
  selector: 'app-survey-content',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [QuestionViewComponent, SurveyImagesComponent],
  template: `
    @for (section of draft().sections; track section.key; let s = $index) {
      <section>
        <h3 class="item">{{ s + 1 }}. {{ section.name }}</h3>
        @if (section.description?.trim(); as description) {
          <p class="about muted keep-lines">{{ description }}</p>
        }
        <app-survey-images
          class="pictures"
          [images]="pictures().ofSection(section.key)"
        />
        @for (
          question of section.questions;
          track question.key;
          let q = $index
        ) {
          <div class="entry">
            <p class="about-question small">
              {{ question.title }}, Category: {{ question.category }}
            </p>
            <app-question-view
              [question]="question"
              [number]="q + 1"
              [level]="4"
              [images]="pictures().ofQuestion(question.key)"
            />
            <p class="self muted">
              @if (question.selfText?.trim(); as selfText) {
                Self-assessment: {{ selfText }}
              } @else {
                Self-assessment uses the question text.
              }
            </p>
          </div>
        } @empty {
          <p class="none muted">No questions yet</p>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    section + section {
      margin-top: var(--space-8);
    }

    .item,
    .about {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .about,
    .none,
    .pictures {
      margin-top: var(--space-1);
    }

    /* Raised, with a hairline: the controls' own sunk targets stay visible on it. */
    .entry {
      margin-top: var(--space-4);
      padding: var(--space-4) var(--space-5);
      border: var(--border-hair);
      border-radius: var(--radius-control);
      background: var(--paper-raised);
    }

    .about-question {
      margin: 0 0 var(--space-3);
      color: var(--ink-3);
    }

    .self {
      margin: var(--space-3) 0 0;
      padding-top: var(--space-3);
      border-top: var(--border-hair);
      font: var(--type-small);
    }

    @media (max-width: 720px) {
      .entry {
        padding: var(--space-4) var(--space-3);
      }
    }
  `,
})
export class SurveyContentComponent {
  readonly draft = input.required<SurveyDraft>();
  /**
   * The survey's pictures, shown where the form shows them. A view
   * that has read them passes them in; none by default.
   */
  readonly pictures = input<PicturesByItem>(NO_PICTURES);
}
