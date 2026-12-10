import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import {
  SURVEY_DISPLAY_MODES,
  SURVEY_LIMITS,
  type SurveyDisplayMode,
} from '@orbit360/contract';
import { FIELD, IconComponent, type IconName, uniqueName } from '../../../../shared/ui';
import { setDetails } from '../draft/draft-edits';
import { STEP_NAME, SURVEY_KEY } from '../draft/draft-rules';
import { DISPLAY_MODE_LABEL } from '../interim/survey-labels';
import { SurveyDraftStore } from '../survey-draft.store';

const figure = (value: number): string => value.toLocaleString('en-GB');

/**
 * Step 1 of the wizard: what the survey is called and how it is
 * laid out. What is typed goes into the working copy; the workspace's foot saves it
 * and moves on, and creates the survey where there is none yet.
 */
@Component({
  selector: 'app-details-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, IconComponent],
  styleUrl: './step.scss',
  template: `
    <p class="step-count">Step 1 of 4</p>
    <h1 class="title">{{ name }}</h1>
    <div class="step-body card">
      <div class="card-head">
        <span class="tile t-iris"><app-icon name="title" /></span>
        <div>
          <h2 class="item">About the survey</h2>
          <p class="small">Reviewers see these when they open the survey.</p>
        </div>
      </div>
      <div class="cols">
        <div class="texts">
          <app-field
            label="Title"
            [required]="true"
            [hint]="titleHint"
            [error]="titleError()"
            [attr.data-at]="key + ':title'"
          >
            <input
              appFieldControl
              type="text"
              autocomplete="off"
              [value]="draft().title"
              (input)="set({ title: valueOf($event) })"
            />
          </app-field>
          <app-field
            label="Description"
            [hint]="descriptionHint"
            [error]="store.messageAt(key, 'description')"
            [attr.data-at]="key + ':description'"
          >
            <textarea
              appFieldControl
              [value]="draft().description ?? ''"
              (input)="set({ description: valueOf($event) })"
            ></textarea>
          </app-field>
        </div>
        <fieldset class="choices">
          <legend>Layout</legend>
          @for (mode of modes; track mode) {
            <label class="mode" [class.on]="draft().displayMode === mode">
              <input
                type="radio"
                [name]="group"
                [value]="mode"
                [checked]="draft().displayMode === mode"
                (change)="set({ displayMode: mode })"
              />
              <span class="tile sm" [class.t-iris]="draft().displayMode === mode" [class.t-slate]="draft().displayMode !== mode">
                <app-icon [name]="modeIcon[mode]" [size]="18" />
              </span>
              <span class="words">
                <span class="mode-name">{{ modeLabel[mode] }}</span>
                <span class="small">{{ modeNote[mode] }}</span>
              </span>
            </label>
          }
        </fieldset>
      </div>
    </div>
  `,
  styles: `
    .card-head {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      margin-bottom: var(--space-6);
    }

    .card-head h2,
    .card-head p {
      margin: 0;
    }

    .cols {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
      gap: var(--space-7);
      align-items: start;
    }

    .choices {
      display: grid;
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
    }

    legend {
      margin-bottom: var(--space-2);
      padding: 0;
      font: var(--type-label);
      color: var(--ink);
    }

    .mode {
      position: relative;
      display: grid;
      grid-template-columns: auto auto minmax(0, 1fr);
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-control);
      border: 1px solid var(--rule-2);
      background: var(--paper-raised);
      cursor: pointer;
      transition: border-color var(--motion-open) var(--ease), box-shadow var(--motion-open) var(--ease);
    }

    .mode:hover {
      border-color: var(--rule-3);
    }

    .mode.on {
      border-color: var(--iris);
      box-shadow: 0 0 0 1px var(--iris), var(--shadow-1);
    }

    .mode input {
      width: 18px;
      height: 18px;
      margin: 0;
      accent-color: var(--iris-deep);
    }

    .mode:has(input:focus-visible) {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: var(--focus-offset);
    }

    .words {
      display: grid;
      gap: 2px;
    }

    .words .mode-name {
      font-weight: 600;
      color: var(--ink);
    }

    @media (max-width: 1100px) {
      .cols {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-6);
      }
    }
  `,
})
export class DetailsStepComponent {
  protected readonly store = inject(SurveyDraftStore);

  protected readonly name = STEP_NAME.details;
  protected readonly key = SURVEY_KEY;
  protected readonly modes = SURVEY_DISPLAY_MODES;
  protected readonly modeLabel = DISPLAY_MODE_LABEL;
  protected readonly modeIcon: Readonly<Record<SurveyDisplayMode, IconName>> = {
    SEQUENTIAL: 'sections',
    ALL_AT_ONCE: 'questions',
  };
  protected readonly modeNote: Readonly<Record<SurveyDisplayMode, string>> = {
    SEQUENTIAL: 'Reviewers move through the sections in order.',
    ALL_AT_ONCE: 'Reviewers scroll through every section.',
  };
  protected readonly group = uniqueName('display-mode');
  protected readonly titleHint = `Up to ${figure(SURVEY_LIMITS.titleMaxLength)} characters.`;
  protected readonly descriptionHint = `Optional. Up to ${figure(SURVEY_LIMITS.descriptionMaxLength)} characters.`;

  protected readonly draft = this.store.draft;

  /** The wizard's own rule, or the server's refusal of a title another survey has. */
  protected readonly titleError = computed(() => {
    const refused = this.store.failure()?.message;
    return (
      this.store.messageAt(SURVEY_KEY, 'title') ||
      (refused?.field === 'title' ? `${refused.title} ${refused.next}` : '')
    );
  });

  protected set(change: {
    title?: string;
    description?: string;
    displayMode?: SurveyDisplayMode;
  }): void {
    this.store.edit(setDetails(change));
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }
}
