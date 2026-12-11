import { OnboardingService } from '../../../../core/onboarding/onboarding.service';
import { TourComponent } from '../../../onboarding/tour/tour.component';
import { SURVEY_EDITOR_TOUR } from '../../../onboarding/tour/tours';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  BreadcrumbsComponent,
  BusyDirective,
  type Crumb,
  ErrorSummaryComponent,
  type FieldError,
  IconComponent,
  PAGE_HEADER,
  StatusComponent,
  type Step,
  StepperComponent,
} from '../../../../shared/ui';
import {
  type EditableStep,
  type Problem,
  STEP_NAME,
  SURVEY_KEY,
  WIZARD_STEPS,
  type WizardStep,
  whereOfPath,
} from '../draft/draft-rules';
import { LoadStateComponent } from '../interim/load-state.component';
import { SaveStatusComponent } from '../interim/save-status.component';
import { DRAFT_IN_PROGRESS, SURVEY_STATUS } from '../interim/survey-labels';
import { placeFor } from '../step.guard';
import { NEW_SURVEY, SurveyDraftStore } from '../survey-draft.store';

/**
 * The frame of one survey. It opens the survey the
 * address names and shows exactly one of four things: that it is being read, that it
 * is not there, that it could not be read, or the survey. Until the survey is there,
 * no step, no field and nothing that saves is drawn.
 *
 * Round a step of the wizard it draws the way back, the survey's title and state, the
 * one list of steps with the save status under it, and the foot, whose buttons name
 * where they go. The preview and the read-only page are pages of their own, drawn
 * through the same outlet so that the one store serves them all.
 */
@Component({
  selector: 'app-survey-workspace',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    RouterOutlet,
    PAGE_HEADER,
    BreadcrumbsComponent,
    BusyDirective,
    ErrorSummaryComponent,
    IconComponent,
    StatusComponent,
    StepperComponent,
    LoadStateComponent,
    SaveStatusComponent,
    TourComponent,
  ],
  styleUrl: './survey-workspace.component.scss',
  template: `
    @if (settled()) {
      <div [class.frame]="!!step()">
        @if (step(); as step) {
          <header class="top">
            <app-breadcrumbs [crumbs]="crumbs()" />
            <div class="head">
              <div class="who">
                <div class="standing">
                  <span class="tile lg t-iris"><app-icon name="survey" [size]="24" /></span>
                  @if (store.server(); as survey) {
                    <app-status [large]="true" [kind]="status[survey.status].kind" [shape]="status[survey.status].shape">{{
                      status[survey.status].word
                    }}</app-status>
                    @if (survey.status === 'PUBLISHED' && survey.hasDraft) {
                      <span class="pill lg t-amber draft-note"><app-icon name="edit" [size]="14" />{{ draftInProgress }}</span>
                    }
                    @if (survey.latestVersion; as version) {
                      <span class="pill lg outline"><app-icon name="released" [size]="14" />Version {{ version.versionNumber }} published</span>
                    }
                  } @else {
                    <span class="pill lg outline not-yet"><app-icon name="not-started" [size]="14" />Not created yet</span>
                  }
                  <app-tour class="tour" name="survey-editor" [marks]="tour" />
                </div>
                <p class="headline survey-title">{{ title() }}</p>
                <p class="meta">
                  <span><app-icon name="sections" [size]="16" />{{ sizeOf().sections }}</span>
                  <span><app-icon name="questions" [size]="16" />{{ sizeOf().questions }}</span>
                </p>
              </div>
              @if (step !== 'review') {
                <div class="acts">
                  <a
                    class="btn secondary"
                    data-tour="survey-preview"
                    [routerLink]="['/admin/surveys', surveyId(), 'preview']"
                    [queryParams]="{ from: step }"
                    ><app-icon name="preview" [size]="18" />Preview survey</a
                  >
                </div>
              }
            </div>
          </header>
          <div class="nav" data-tour="survey-steps">
            <app-stepper
              label="Steps"
              layout="strip"
              [steps]="steps()"
              [current]="step"
              (stepChange)="choose($event)"
            />
          </div>
          @if (editingVersion(); as version) {
            <div class="callout version-banner">
              <app-icon name="sections" />
              <div>
                <p class="callout-title">New draft of version {{ version }}</p>
              </div>
            </div>
          }
        }
        <router-outlet />
        @if (step(); as step) {
          <div class="wizard-foot">
            @if (notice(); as notice) {
              <div class="alert" role="alert">
                <app-icon name="warning" />
                <div>
                  <p class="alert-title">{{ notice.title }}</p>
                  <p>{{ notice.next }}</p>
                  @if (elsewhere().length + serverFound().length > 0) {
                    <ul>
                      @for (other of elsewhere(); track other.step) {
                        <li>
                          <button type="button" class="link" (click)="goTo(other.step)">
                            {{ other.words }}
                          </button>
                        </li>
                      }
                      @for (line of serverFound(); track $index) {
                        <li>{{ line }}</li>
                      }
                    </ul>
                  }
                </div>
              </div>
            }
            <app-error-summary [heading]="summaryHeading()" [errors]="summary()" />
            <div class="bar">
              <app-save-status
                class="status"
                [state]="store.saveState()"
                [savedAt]="store.savedAt()"
                (tryAgain)="save()"
              />
              <div class="actions" [class.solo]="!next()">
                @if (previous(); as previous) {
                  <a class="btn ghost back" [routerLink]="['/admin/surveys', surveyId(), previous]"
                    ><app-icon name="back" [size]="18" /><span class="words">Back to {{ name(previous) }}</span></a
                  >
                }
                @if (next(); as next) {
                  <button type="button" class="btn secondary" data-tour="survey-save" [appBusy]="busy()" (click)="save()">
                    <app-icon name="save" [size]="18" /><span class="words">Save draft</span>
                  </button>
                  <button type="button" class="btn go" data-tour="survey-next" [appBusy]="busy()" (click)="goTo(next)">
                    Continue to {{ name(next) }}<app-icon name="next" [size]="18" />
                  </button>
                }
              </div>
            </div>
          </div>
        }
      </div>
    } @else {
      <app-page-header
        heading="Survey"
        icon="survey"
        tone="iris"
        [loading]="store.loadState().kind !== 'NOT_FOUND' && store.loadState().kind !== 'FAILED'"
      >
        @if (store.loadState().kind !== 'NOT_FOUND') {
          <a appPageLocator class="link back-link" routerLink="/admin/surveys"
            ><app-icon name="back" [size]="16" />Back to surveys</a
          >
        }
      </app-page-header>
      <app-load-state
        class="state-page"
        [state]="store.loadState()"
        loading="Loading survey"
        (tryAgain)="store.reload()"
      />
    }
  `,
})
export class SurveyWorkspaceComponent {
  protected readonly tour = SURVEY_EDITOR_TOUR;

  /** What the address names: an identifier, or `new`. */
  readonly surveyId = input.required<string>();

  protected readonly store = inject(SurveyDraftStore);
  private readonly onboarding = inject(OnboardingService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly status = SURVEY_STATUS;
  protected readonly draftInProgress = DRAFT_IN_PROGRESS;

  /** The page of the survey the address asks for: a step, `overview`, `preview`, or none. */
  private readonly child = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.childPath()),
    ),
    { initialValue: this.childPath() },
  );
  /** The page the survey, once read, was found to allow; nothing is drawn on any other. */
  private readonly settledOn = signal<string | null>(null);
  protected readonly settled = computed(
    () =>
      this.store.loadState().kind === 'READY' &&
      this.settledOn() === this.child(),
  );

  protected readonly step = computed<WizardStep | null>(
    () => WIZARD_STEPS.find((step) => step === this.child()) ?? null,
  );
  protected readonly previous = computed(() => this.neighbour(-1));
  protected readonly next = computed(() => this.neighbour(1));

  protected readonly title = computed(
    () =>
      this.store.draft().title.trim() ||
      (this.store.server() ? 'Untitled survey' : 'New survey'),
  );

  /** Come from the set-up's survey step: the way back to it leads the breadcrumbs. */
  private readonly fromSetup = computed(
    () => !this.onboarding.quiet() && this.onboarding.memory().at === 'survey',
  );
  protected readonly crumbs = computed<readonly Crumb[]>(() => [
    ...(this.fromSetup()
      ? [{ label: 'Set up', link: '/admin/setup', icon: 'flag' } as const]
      : []),
    { label: 'Surveys', link: '/admin/surveys', icon: 'survey' },
    { label: this.title() },
  ]);

  /** What the survey holds, counted on the working copy as it is typed. */
  protected readonly sizeOf = computed(() => {
    const sections = this.store.draft().sections;
    const questions = sections.reduce((sum, section) => sum + section.questions.length, 0);
    const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
    return { sections: counted(sections.length, 'section'), questions: counted(questions, 'question') };
  });

  /** The published version a new draft began from: the banner names it. */
  protected readonly editingVersion = computed(() => {
    const survey = this.store.server();
    return survey?.status === 'PUBLISHED' && survey.hasDraft ? (survey.latestVersion?.versionNumber ?? null) : null;
  });

  /** A step that has something wrong is marked so only once the person has tried to move on. */
  protected readonly steps = computed<readonly Step[]>(() => {
    const states = this.store.stepStates();
    return WIZARD_STEPS.map((step) => {
      const { state, note } = states[step];
      const quiet =
        state === 'error' && step !== 'review' && !this.store.shows(step);
      return {
        id: step,
        name: STEP_NAME[step],
        state: quiet ? 'todo' : state,
        note,
      };
    });
  });

  protected readonly busy = computed(() => {
    const state = this.store.saveState();
    return state === 'SAVING' || state === 'PUBLISHING';
  });

  /** A save that did not go through. A message that belongs beside a field of this step is shown there. */
  protected readonly notice = computed(() => {
    const failure = this.store.failure();
    if (!failure || failure.action !== 'SAVE') {
      return null;
    }
    const besideItsField =
      failure.message.field === 'title' && this.step() === 'details';
    return besideItsField ? null : failure.message;
  });

  /** After a save the wizard's own rules stopped: the other steps that have something to put right. */
  protected readonly elsewhere = computed(() => {
    if (this.store.failure()?.error !== null) {
      return [];
    }
    const states = this.store.stepStates();
    const blocked = new Set(
      this.store
        .problems()
        .filter((problem) => problem.blocksSave)
        .map((problem) => problem.step),
    );
    return [...blocked]
      .filter((step) => step !== this.step())
      .map((step) => ({
        step,
        words: `${STEP_NAME[step]}: ${states[step].note}`,
      }));
  });

  /** What the server found wrong with a save, as it worded it, each with its place. */
  protected readonly serverFound = computed(() => {
    const error = this.store.failure()?.error;
    const fields =
      error instanceof ApiFailure
        ? (error.detailsFor('VALIDATION_FAILED')?.fields ?? [])
        : [];
    return fields.map(
      ({ path, message }) => `${whereOfPath(path)}: ${message}`,
    );
  });

  /** What is wrong on this step, listed when a move or a save was refused; not kept up as the person types. */
  protected readonly summary = signal<readonly FieldError[]>([]);
  /** The step that was asked for and did not open. */
  private readonly keptFrom = signal<WizardStep | null>(null);
  protected readonly summaryHeading = computed(() => {
    const count = this.summary().length;
    const problems = `${count} ${count === 1 ? 'problem' : 'problems'}`;
    const kept = this.keptFrom();
    const opens = kept ? ` to open ${STEP_NAME[kept]}` : '';
    return `Fix ${problems} on this step${opens}.`;
  });

  constructor() {
    effect(() => {
      const surveyId = this.surveyId();
      untracked(() => this.store.open(surveyId));
    });
    effect(() => {
      const ready = this.store.loadState().kind === 'READY';
      const child = this.child();
      untracked(() => this.settle(ready, child));
    });
    inject(DestroyRef).onDestroy(() => this.store.close());
  }

  protected name(step: WizardStep): string {
    return STEP_NAME[step].toLowerCase();
  }

  /** A press in the list of steps, which names the step by its identifier. */
  protected choose(id: string): void {
    const step = WIZARD_STEPS.find((known) => known === id);
    if (step) {
      void this.goTo(step);
    }
  }

  /** A move by the foot's button or the list of steps. */
  protected async goTo(target: WizardStep): Promise<void> {
    const from = this.step();
    if (!from || target === from || this.busy()) {
      return;
    }
    const end = await this.store.moveTo(from, target);
    await this.show(end);
    if (end !== target && end !== 'review') {
      // Taken to a step other than the one asked for, the person is told which did not open.
      this.summarise(end, true, end === from ? null : target);
    }
  }

  protected async save(): Promise<void> {
    const step = this.step();
    if (!step || this.busy()) {
      return;
    }
    const saved = await this.store.save();
    await this.show(step);
    if (!saved && this.store.failure()?.error === null && step !== 'review') {
      this.summarise(step, false, null);
    }
  }

  private childPath(): string {
    return this.route.snapshot.firstChild?.routeConfig?.path ?? '';
  }

  private neighbour(by: -1 | 1): WizardStep | null {
    const step = this.step();
    return step
      ? (WIZARD_STEPS[WIZARD_STEPS.indexOf(step) + by] ?? null)
      : null;
  }

  /**
   * Once the survey is read, the address is held to the rule of the step guard, which
   * could decide nothing before: a step of a survey with no draft leads to its
   * read-only page, and a step whose earlier steps are not valid leads to the first of
   * those. Nothing is drawn until the address is one the
   * survey allows.
   */
  private settle(ready: boolean, child: string): void {
    this.summary.set([]);
    this.keptFrom.set(null);
    if (!ready) {
      this.settledOn.set(null);
      return;
    }
    const place = placeFor(child, this.store);
    if (place === child) {
      this.settledOn.set(child);
    } else {
      void this.router.navigate([place], {
        relativeTo: this.route,
        replaceUrl: true,
        queryParamsHandling: 'preserve',
      });
    }
  }

  /**
   * Shows a step at the survey's own address. The first save of a new survey has given
   * it an identifier: the address then takes it in place of `new`, the workspace and
   * its store stay, and nothing entered is lost.
   */
  private async show(step: WizardStep): Promise<void> {
    const surveyId = this.store.server()?.id ?? NEW_SURVEY;
    const created = surveyId !== this.surveyId();
    if (created || step !== this.step()) {
      await this.router.navigate(['/admin/surveys', surveyId, step], {
        replaceUrl: created,
      });
    }
  }

  /**
   * Lists what keeps the person on a step, once that step is drawn, each line leading
   * to its item. A move on needs the step complete; a save needs it only valid.
   */
  private summarise(
    step: EditableStep,
    movingOn: boolean,
    keptFrom: WizardStep | null,
  ): void {
    afterNextRender(
      () => {
        const problems = this.store
          .problems()
          .filter(
            (problem) =>
              problem.step === step && (movingOn || problem.blocksSave),
          );
        this.keptFrom.set(problems.length > 0 ? keptFrom : null);
        this.summary.set(this.linesFor(problems));
      },
      { injector: this.injector },
    );
  }

  /** One line for each control that can be led to; what shares a control shares its line. */
  private linesFor(problems: readonly Problem[]): readonly FieldError[] {
    const lines = new Map<string, string[]>();
    problems.forEach((problem, index) => {
      const fieldId = this.targetOf(problem) || `nowhere-${index}`;
      const said =
        problem.key === SURVEY_KEY
          ? problem.message
          : `${problem.where}: ${problem.message}`;
      lines.set(fieldId, [...(lines.get(fieldId) ?? []), said]);
    });
    return [...lines].map(([fieldId, said]) => ({
      fieldId,
      message: said.join(' '),
    }));
  }

  /**
   * The control a problem leads to. A step marks the field of an item with `data-at`,
   * as the item's key and the field's name, and gives the button that stands for an
   * item the identifier `item-` and its key. Where the field is not on screen the line
   * leads to its question, and failing that to its section.
   */
  private targetOf(problem: Problem): string {
    const marked = this.host.querySelector<HTMLElement>(
      `[data-at="${problem.key}:${problem.field}"]`,
    );
    const control =
      marked?.querySelector<HTMLElement>('input, textarea, select') ?? marked;
    const candidates = [
      control?.id,
      `item-${problem.key}`,
      `item-${problem.questionKey}`,
      `item-${problem.sectionKey}`,
    ];
    return (
      candidates.find(
        (id) => !!id && this.host.querySelector(`[id="${id}"]`) !== null,
      ) ?? ''
    );
  }
}
