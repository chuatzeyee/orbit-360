import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import {
  CYCLE_DESCRIPTION_MAX_LENGTH,
  CYCLE_MINIMUM_DEFAULT,
  CYCLE_NAME_MAX_LENGTH,
  CYCLE_PURPOSE_VALUES,
  type OfferedSurveyVersionSummary,
} from '@orbit360/contract';
import {
  BusyDirective,
  EmptyStateComponent,
  ErrorSummaryComponent,
  FIELD,
  FieldComponent,
  type FieldError,
  IconComponent,
  PAGE_HEADER,
  SkeletonComponent,
  uniqueName,
} from '../../../../shared/ui';
import { CoachAdminApi } from '../../../../core/coach/coach-admin.api';
import { type Notice, explain } from '../cycle-messages';
import { FailedComponent, NoticeComponent } from '../cycle-states.component';
import { FORM } from '../cycle-words';
import { CycleCrumbsComponent } from '../cycle/cycle-locator.component';
import { CYCLES_PATH } from '../cycle/cycle-sections';
import { CyclesApi } from '../cycles.api';
import { SurveyVersionsApi } from '../../surveys/survey-versions.api';
import {
  type CycleFormField,
  type CycleFormValues,
  FIELD_ORDER,
  type FieldMessages,
  NEW_CYCLE,
  createRequestOf,
  minimumOf,
  problemsOf,
  refusedFields,
} from './cycle-form.model';
import { RaterGroupsFieldComponent } from './rater-groups-field.component';

/** The versions on offer, as the form has them. */
type Versions =
  | { readonly kind: 'LOADING' }
  | {
      readonly kind: 'READY';
      readonly versions: readonly OfferedSurveyVersionSummary[];
    }
  | { readonly kind: 'FAILED'; readonly failure: unknown };

/**
 * The cycle form, creating: a form page of rows with side
 * heads. Its mode follows from its address. It is drawn only once a survey version is
 * known to be on offer; with none, the page says that a survey must be published first. A refused save shows each reason beside its field and in the summary,
 * and keeps everything entered; a save refused because the session has
 * ended shows nothing and keeps everything, for the dialog stands over the page.
 */
@Component({
  selector: 'app-cycle-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    FIELD,
    BusyDirective,
    CycleCrumbsComponent,
    EmptyStateComponent,
    ErrorSummaryComponent,
    FailedComponent,
    IconComponent,
    NoticeComponent,
    RaterGroupsFieldComponent,
    SkeletonComponent,
  ],
  templateUrl: './cycle-form.page.html',
  styleUrl: './cycle-form.page.scss',
})
export class CycleFormPage {
  private readonly api = inject(CyclesApi);
  private readonly surveys = inject(SurveyVersionsApi);
  private readonly coach = inject(CoachAdminApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly words = FORM;
  protected readonly cycles = CYCLES_PATH;
  protected readonly purposes = CYCLE_PURPOSE_VALUES;
  protected readonly nameMax = CYCLE_NAME_MAX_LENGTH;
  protected readonly descriptionMax = CYCLE_DESCRIPTION_MAX_LENGTH;
  protected readonly detailsId = uniqueName('cycle-details');
  protected readonly groupsId = uniqueName('cycle-groups');
  protected readonly ruleId = uniqueName('cycle-rule');

  protected readonly versions = signal<Versions>({ kind: 'LOADING' });
  /** What has been entered. Nothing but the person changes it. */
  protected readonly values = signal<CycleFormValues>(NEW_CYCLE);
  protected readonly messages = signal<FieldMessages>({});
  protected readonly notice = signal<Notice | null>(null);
  protected readonly saving = signal(false);
  /** Whether the coach can be set for this cycle. False until the server says so. */
  protected readonly coachOffered = signal(false);

  protected readonly offered = computed(() => {
    const versions = this.versions();
    return versions.kind === 'READY' ? versions.versions : [];
  });
  /** The form is drawn only when it can be used: a version is on offer. */
  protected readonly drawn = computed(() => this.offered().length > 0);
  protected readonly versionsFailure = computed(() => {
    const versions = this.versions();
    return versions.kind === 'FAILED'
      ? explain(versions.failure, this.words.versionsFailed)
      : null;
  });
  /** The anonymity rule with the cycle's own number. */
  protected readonly rule = computed(() =>
    this.words.rule(minimumOf(this.values().minimum) ?? CYCLE_MINIMUM_DEFAULT),
  );

  /** The five fields of the first row, in the order of the form. */
  private readonly fields = viewChildren(FieldComponent);
  private readonly groups = viewChild(RaterGroupsFieldComponent);

  /** Each message as a link to its field, in the order of the form. */
  protected readonly errors = computed((): readonly FieldError[] => {
    const messages = this.messages();
    return FIELD_ORDER.flatMap((field) => {
      const message = messages[field];
      const fieldId = this.idOf(field);
      return message && fieldId ? [{ fieldId, message }] : [];
    });
  });

  constructor() {
    this.readVersions();
    // The coach is a super administrator's to set, and only where the
    // organisation has switched it on. Anyone else is refused the read, and
    // the box is then not drawn.
    this.coach
      .settings()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ available, allowed, on }) =>
          this.coachOffered.set(available && allowed && on),
        error: () => this.coachOffered.set(false),
      });
  }

  protected checkedOf(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  /** Reads the versions on offer; what was entered is kept whatever the answer. */
  protected readVersions(): void {
    if (this.versions().kind !== 'READY') {
      this.versions.set({ kind: 'LOADING' });
    }
    this.surveys
      .onOffer()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (versions) => this.versions.set({ kind: 'READY', versions }),
        error: (failure: unknown) =>
          this.versions.set({ kind: 'FAILED', failure }),
      });
  }

  protected set(field: CycleFormField, event: Event): void {
    const control = event.target as HTMLInputElement | HTMLSelectElement;
    this.put(field, control.value as never);
  }

  protected put<Field extends CycleFormField>(
    field: Field,
    value: CycleFormValues[Field],
  ): void {
    this.values.update((values) => ({ ...values, [field]: value }));
  }

  protected save(event: Event): void {
    event.preventDefault();
    if (this.saving()) {
      return;
    }
    const values = this.values();
    this.notice.set(null);
    this.messages.set(problemsOf(values));
    const request = createRequestOf(values);
    if (!request) {
      return;
    }
    this.saving.set(true);
    this.api
      .create(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cycle) => void this.router.navigate([CYCLES_PATH, cycle.id]),
        error: (failure: unknown) => this.refused(failure),
      });
  }

  private refused(failure: unknown): void {
    const fields = refusedFields(failure);
    this.saving.set(false);
    this.messages.set(fields);
    this.notice.set(
      Object.keys(fields).length > 0
        ? null
        : explain(failure, this.words.saveFailed),
    );
    if (fields.surveyVersionId) {
      // The offer has changed since the selector was filled: it is read again.
      this.readVersions();
    }
  }

  private idOf(field: CycleFormField): string | undefined {
    if (field === 'raterGroups') {
      return this.groups()?.groupsId;
    }
    if (field === 'minimum') {
      return this.groups()?.minimumId();
    }
    return this.fields()[FIELD_ORDER.indexOf(field)]?.id;
  }
}
