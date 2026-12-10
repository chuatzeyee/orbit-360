import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiFailure } from '../../../../core/api/api-failure';
import { ToastService } from '../../../../shared/services/toast.service';
import {
  BusyDirective,
  DialogComponent,
  IconComponent,
  StatusComponent,
  UnavailableDirective,
} from '../../../../shared/ui';
import {
  type EditableStep,
  STEP_NAME,
  whereOfPath,
} from '../draft/draft-rules';
import { publishingChecksOf, summaryOf } from '../draft/review-summary';
import { DISPLAY_MODE_LABEL } from '../interim/survey-labels';
import { SurveyContentComponent } from '../preview/survey-content.component';
import { OVERVIEW, PREVIEW } from '../step.guard';
import { SurveyDraftStore } from '../survey-draft.store';

/** One thing that kept a publication from going through, and the step that puts it right. */
interface Blocker {
  readonly words: string;
  readonly step: EditableStep;
}

/**
 * Step 4 of the wizard: the counts and categories, the
 * publishing checks of the rule each with its result in words, the survey as a reviewer
 * will see it, and "Publish survey".
 *
 * Publishing is offered only here, only when what is on screen is what is stored, and
 * only after the person has confirmed in a dialog that names the version to be created
 * and says that it cannot afterwards be changed or deleted. Until then the
 * button stays in its place, unavailable, with its reason beside it. A publication
 * that does not go through says so, and the button is offered again.
 */
@Component({
  selector: 'app-review-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    BusyDirective,
    DialogComponent,
    IconComponent,
    StatusComponent,
    UnavailableDirective,
    SurveyContentComponent,
  ],
  styleUrls: ['./step.scss', './review-step.component.scss'],
  template: `
    <p class="step-count">Step 4 of 4</p>
    <h1 class="title">{{ name }}</h1>
    <p class="lede">Check the survey, then publish it.</p>
    <div class="step-body">
      <div class="top-grid">
        <section class="card holds" aria-labelledby="review-figures">
          <div class="card-h">
            <span class="tile t-iris"><app-icon name="survey" /></span>
            <div class="h"><h2 class="item" id="review-figures">Summary</h2></div>
          </div>
          <div class="card-b">
            <dl class="figures">
              <div>
                <dt><app-icon name="sections" [size]="16" />Sections</dt>
                <dd class="num">{{ summary().sectionCount }}</dd>
              </div>
              <div>
                <dt><app-icon name="questions" [size]="16" />Questions</dt>
                <dd class="num">{{ summary().questionCount }}</dd>
              </div>
              <div>
                <dt><app-icon name="required" [size]="16" />Required questions</dt>
                <dd class="num">{{ summary().requiredCount }}</dd>
              </div>
              <div class="layout">
                <dt><app-icon name="title" [size]="16" />Layout</dt>
                <dd>{{ modeLabel[summary().displayMode] }}</dd>
              </div>
            </dl>
            @if (summary().categories.length > 0) {
              <h3 class="overline cat-head">Questions by category</h3>
              <ul class="categories" role="list">
                @for (category of summary().categories; track category.name) {
                  <li>
                    <span>{{ category.name }}</span>
                    <span class="num">{{ category.count }}</span>
                  </li>
                }
              </ul>
            }
          </div>
        </section>

        <section class="card" aria-labelledby="review-checks">
          <div class="card-h">
            <span class="tile" [class.t-emerald]="!reason()" [class.t-amber]="!!reason()"
              ><app-icon [name]="reason() ? 'warning' : 'released'"
            /></span>
            <div class="h"><h2 class="item" id="review-checks">Publishing checks</h2></div>
          </div>
          <div class="card-b">
            <ul class="checks" role="list">
              @for (check of checks(); track $index) {
                <li [class.met]="check.met">
                  <app-status [shape]="check.met ? 'filled' : 'alert'">{{
                    check.words
                  }}</app-status>
                </li>
              }
            </ul>
          </div>
        </section>
      </div>

      <section class="card content" aria-labelledby="review-content">
        <div class="card-h">
          <span class="tile t-royal"><app-icon name="preview" /></span>
          <div class="h"><h2 class="item" id="review-content">As reviewers see it</h2></div>
          <a
            class="btn secondary sm"
            [routerLink]="[surveys, surveyId(), preview]"
            [queryParams]="{ from: 'review' }"
            ><app-icon name="preview" [size]="16" />Preview survey</a
          >
        </div>
        <div class="card-b">
          <app-survey-content [draft]="store.draft()" />
        </div>
      </section>

      <div class="publish card">
        <div class="publish-say">
          <span class="tile lg t-emerald"><app-icon name="publish" [size]="24" /></span>
          <div>
            <p class="item">Publish version {{ nextVersion() }}</p>
            <p class="small">Cycles can use it once published.</p>
          </div>
        </div>
        @if (refusal(); as refusal) {
          <div class="alert" role="alert">
            <app-icon name="warning" />
            <div>
              <p class="alert-title">{{ refusal.title }}</p>
              <p>{{ refusal.next }}</p>
              @if (blockers().length > 0) {
                <ul>
                  @for (blocker of blockers(); track $index) {
                    <li>
                      <a
                        class="link"
                        [routerLink]="[surveys, surveyId(), blocker.step]"
                        >{{ blocker.words }}</a
                      >
                    </li>
                  }
                </ul>
              }
            </div>
          </div>
        }
        <button
          type="button"
          class="btn go lg"
          [appUnavailable]="!!reason()"
          [appBusy]="publishing()"
          [attr.aria-describedby]="reason() ? 'publish-reason' : null"
          (click)="asking.set(true)"
        >
          <app-icon name="publish" [size]="18" />Publish survey
        </button>
        @if (reason(); as reason) {
          <p class="reason muted" id="publish-reason">{{ reason }}</p>
        }
      </div>
    </div>

    <app-dialog
      [(open)]="asking"
      [heading]="'Publish version ' + nextVersion() + '?'"
      confirmLabel="Publish survey"
      backLabel="Keep editing"
      kind="send"
      icon="publish"
      tone="emerald"
      [busy]="publishing()"
      (confirmed)="publish()"
    >
      <p>
        Version {{ nextVersion() }} cannot be changed or deleted once published.
        To change the survey later, start a new draft.
      </p>
    </app-dialog>
  `,
})
export class ReviewStepComponent {
  protected readonly store = inject(SurveyDraftStore);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  protected readonly name = STEP_NAME.review;
  protected readonly modeLabel = DISPLAY_MODE_LABEL;
  protected readonly surveys = '/admin/surveys';
  protected readonly preview = PREVIEW;

  protected readonly surveyId = computed(() => this.store.server()?.id ?? '');
  protected readonly summary = computed(() => summaryOf(this.store.draft()));
  protected readonly checks = computed(() =>
    publishingChecksOf(this.store.draft(), this.store.problems()),
  );

  /** The number the publication is expected to give: a statement of intent, the server decides it. */
  protected readonly nextVersion = computed(
    () => (this.store.server()?.latestVersion?.versionNumber ?? 0) + 1,
  );

  protected readonly asking = signal(false);
  protected readonly publishing = computed(
    () => this.store.saveState() === 'PUBLISHING',
  );

  /** Why publishing is not available, in a sentence; empty when it is. */
  protected readonly reason = computed(() => {
    if (this.checks().some((check) => !check.met)) {
      return 'Meet every check above to publish.';
    }
    return this.store.isDirty() || this.store.saveState() === 'SAVING'
      ? 'Save the draft first.'
      : '';
  });

  /** A publication that did not go through, in the interface's words. */
  protected readonly refusal = computed(() => {
    const failure = this.store.failure();
    return failure?.action === 'PUBLISH' ? failure.message : null;
  });

  /** What the server found not complete, each with the step that puts it right. */
  protected readonly blockers = computed<readonly Blocker[]>(() => {
    const error = this.store.failure()?.error;
    const details =
      error instanceof ApiFailure
        ? error.detailsFor('SURVEY_NOT_COMPLETE')
        : undefined;
    if (!details) {
      return [];
    }
    const sections = this.store.draft().sections;
    const noSection: Blocker[] = details.reasons.includes('NO_SECTION')
      ? [{ words: 'Add at least one section.', step: 'sections' }]
      : [];
    const invalid: Blocker[] = details.fields.map(({ path, message }) => ({
      words: `${whereOfPath(path)}: ${message}`,
      step: path.includes('questions')
        ? 'questions'
        : path.startsWith('sections')
          ? 'sections'
          : 'details',
    }));
    const empty: Blocker[] = details.emptySectionIds.map((id) => {
      const at = sections.findIndex((section) => section.id === id);
      const named = sections[at]?.name.trim() || `Section ${at + 1}`;
      return {
        words: `${at < 0 ? 'A section' : named} needs at least one question.`,
        step: 'questions',
      };
    });
    return [...noSection, ...invalid, ...empty];
  });

  /** The person has confirmed in the dialog. */
  protected async publish(): Promise<void> {
    const version = await this.store.publish();
    this.asking.set(false);
    if (!version) {
      return;
    }
    // Said away from where the person is looking: they are on their way to another page.
    this.toasts.confirm(`Version ${version.versionNumber} published`);
    await this.router.navigate([this.surveys, version.surveyId, OVERVIEW]);
  }
}
