import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  RBL_LIMITS,
  type ReportTemplateDetail,
  type SurveyId,
  type SurveySummary,
} from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import { DialogComponent, FIELD, IconComponent } from '../../../../shared/ui';
import { ReportTemplatesApi } from '../data/report-templates.api';
import { type TemplateMessage, messageFor } from '../template-messages';

interface Shown {
  readonly name?: string;
  readonly survey?: string;
}

const TAKEN = 'Another report template has this name. Choose another.';

/**
 * Creating a template: a name and the survey it is for. Its
 * draft starts as a copy of the standard report. In v1 every template an
 * administrator creates is for one survey, so the survey is required.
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
      <p class="muted lead">
        It starts as a copy of the standard report. You can change it before you
        publish it.
      </p>
      @if (notice(); as notice) {
        <div class="alert" role="alert">
          <app-icon name="warning" />
          <div>
            <p class="alert-title">{{ notice.title }}</p>
            <p>{{ notice.next }}</p>
          </div>
        </div>
      }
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
        label="Survey"
        hint="The template can name this survey’s questions."
        [required]="true"
        [error]="shown().survey ?? ''"
      >
        <select
          appFieldControl
          name="survey"
          [value]="surveyId()"
          (change)="surveyId.set(valueOf($event))"
        >
          <option value="">{{ surveysWord() }}</option>
          @for (survey of surveys(); track survey.id) {
            <option [value]="survey.id">{{ survey.title }}</option>
          }
        </select>
      </app-field>
    </app-dialog>
  `,
  styles: `
    .lead {
      margin: 0 0 var(--space-4);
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
  protected readonly surveysWord = computed(() => {
    const surveys = this.surveys();
    if (surveys === null) return 'Loading surveys';
    return surveys.length === 0 ? 'No published survey yet' : 'Choose a survey';
  });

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
    if (problems.name || problems.survey) return;
    this.busy.set(true);
    this.notice.set(null);
    this.api
      .create({
        name: this.name().trim(),
        description: null,
        surveyId: this.surveyId() as SurveyId,
        copyFromVersionId: null,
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
    return {
      ...(name === '' ? { name: 'Give the template a name.' } : {}),
      ...(this.surveyId() === ''
        ? { survey: 'Choose the survey this template is for.' }
        : {}),
    };
  }
}
