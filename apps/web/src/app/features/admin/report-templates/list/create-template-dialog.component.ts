import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  RBL_LIMITS,
  STARTING_DESIGNS,
  type ReportTemplateDetail,
  type StartingDesign,
  type SurveyId,
  type SurveySummary,
} from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import { DialogComponent, FIELD, IconComponent } from '../../../../shared/ui';
import { ReportTemplatesApi } from '../data/report-templates.api';
import { STARTS } from '../builder/words';
import { type TemplateMessage, messageFor } from '../template-messages';

interface Shown {
  readonly name?: string;
}

const TAKEN = 'Another report template has this name. Choose another.';

/**
 * Creating a template: the design it starts from, a name, and what it is
 * for. A design for any survey adapts to whatever sections a survey has; a
 * design for one survey can name that survey's own sections.
 */
@Component({
  selector: 'app-create-template-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, FIELD, IconComponent],
  template: `
    <app-dialog
      [(open)]="open"
      heading="New report template"
      confirmLabel="Create template"
      backLabel="Cancel"
      icon="sections"
      tone="lavender"
      [busy]="busy()"
      (confirmed)="create()"
    >
      @if (notice(); as notice) {
        <div class="alert" role="alert">
          <app-icon name="warning" />
          <div>
            <p class="alert-title">{{ notice.title }}</p>
            <p>{{ notice.next }}</p>
          </div>
        </div>
      }
      <fieldset class="starts">
        <legend class="lbl">Start from</legend>
        @for (start of starts; track start) {
          <label class="start" [class.on]="startFrom() === start">
            <input
              type="radio"
              name="startFrom"
              class="vh"
              [value]="start"
              [checked]="startFrom() === start"
              (change)="startFrom.set(start)"
            />
            <span class="start-n">{{ startWords[start].name }}</span>
            <span class="start-a">{{ startWords[start].about }}</span>
          </label>
        }
      </fieldset>
      <app-field label="Name" [required]="true" [error]="shown().name ?? ''">
        <input
          appFieldControl
          name="name"
          autocomplete="off"
          [attr.maxlength]="nameMax"
          [value]="name()"
          (input)="name.set(valueOf($event))"
        />
      </app-field>
      <app-field
        label="For"
        hint="A template for one survey can name that survey’s sections"
      >
        <select
          appFieldControl
          name="survey"
          [value]="surveyId()"
          (change)="surveyId.set(valueOf($event))"
        >
          <option value="">Any survey</option>
          @for (survey of surveys(); track survey.id) {
            <option [value]="survey.id">{{ survey.title }}</option>
          }
        </select>
      </app-field>
    </app-dialog>
  `,
  styles: `
    .starts {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--space-2);
      margin: 0 0 var(--space-4);
      padding: 0;
      border: 0;
    }

    .lbl {
      margin-bottom: var(--space-2);
      padding: 0;
      font: var(--type-label);
      color: var(--ink);
    }

    .start {
      display: grid;
      align-content: start;
      gap: 2px;
      padding: var(--space-3);
      border: var(--border-hair);
      border-radius: var(--radius-sm);
      background: var(--paper-raised);
      cursor: pointer;
    }

    .start.on {
      border-color: var(--royal);
      box-shadow: inset 0 0 0 1px var(--royal);
      background: var(--royal-wash);
    }

    .start:focus-within {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: 2px;
    }

    .start-n {
      font: var(--type-small);
      font-weight: 600;
      color: var(--ink);
    }

    .start-a {
      font: var(--type-xs);
      color: var(--ink-3);
    }

    .alert {
      margin-bottom: var(--space-4);
    }
  `,
})
export class CreateTemplateDialogComponent {
  private readonly api = inject(ReportTemplatesApi);

  readonly open = model(false);
  readonly created = output<ReportTemplateDetail>();

  protected readonly nameMax = RBL_LIMITS.nameLength;
  protected readonly name = signal('');
  protected readonly surveyId = signal('');
  protected readonly surveys = signal<readonly SurveySummary[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal<TemplateMessage | null>(null);
  protected readonly shown = signal<Shown>({});
  protected readonly starts = STARTING_DESIGNS;
  protected readonly startWords = STARTS;
  protected readonly startFrom = signal<StartingDesign>('REEL');

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.start());
    });
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected create(): void {
    const problems = this.check();
    this.shown.set(problems);
    if (problems.name) return;
    this.busy.set(true);
    this.notice.set(null);
    this.api
      .create({
        name: this.name().trim(),
        description: null,
        surveyId: this.surveyId() === '' ? null : (this.surveyId() as SurveyId),
        copyFromVersionId: null,
        startFrom: this.startFrom(),
      })
      .subscribe({
        next: (detail) => {
          this.busy.set(false);
          this.open.set(false);
          this.created.emit(detail);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          if (
            error instanceof ApiFailure &&
            error.code === 'REPORT_TEMPLATE_NAME_TAKEN'
          ) {
            this.shown.set({ name: TAKEN });
            return;
          }
          this.notice.set(messageFor(error, 'CREATE'));
        },
      });
  }

  private start(): void {
    this.name.set('');
    this.surveyId.set('');
    this.startFrom.set('REEL');
    this.shown.set({});
    this.notice.set(null);
    this.surveys.set(null);
    this.api.publishedSurveys().subscribe({
      next: (page) => this.surveys.set(page.items),
      error: (error: unknown) => {
        this.surveys.set([]);
        this.notice.set(messageFor(error, 'CREATE'));
      },
    });
  }

  private check(): Shown {
    const name = this.name().trim();
    return name === '' ? { name: 'Give the template a name.' } : {};
  }
}
