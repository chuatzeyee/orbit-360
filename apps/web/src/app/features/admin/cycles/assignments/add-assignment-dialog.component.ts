import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type CycleAssignmentSummary,
  type CycleId,
  type CycleRateeSummary,
  type DirectoryPersonRef,
  MAX_PAGE_SIZE,
  type Page,
  type RaterGroupType,
  type UserId,
  isId,
  isRaterGroupType,
  orgUnitShort,
} from '@orbit360/contract';
import { EMPTY, type Observable, expand, map, reduce } from 'rxjs';
import {
  DialogComponent,
  FIELD,
  SkeletonComponent,
} from '../../../../shared/ui';
import {
  type PersonSearch,
  PersonPickerComponent,
  type PickablePerson,
} from '../../../../shared/ui/people/person-picker.component';
import { RATER_GROUP_WORD } from '../cycle-labels';
import { type Notice, explain, leavesCycleStale } from '../cycle-messages';
import { FailedComponent, NoticeComponent } from '../cycle-states.component';
import { ASSIGNMENTS } from '../cycle-words';
import { CycleStore } from '../cycle.store';
import { CyclesApi } from '../cycles.api';
import { PeopleApi } from '../../users/people.api';

type Reviewees =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'READY'; readonly people: readonly DirectoryPersonRef[] }
  | { readonly kind: 'FAILED'; readonly failure: unknown };

/**
 * "Add an assignment": the reviewee from the cycle's own list, the
 * reviewer from the people directory, narrowed to active people, and the rater group,
 * with peers first because the reporting line gives the others. Each rule the server
 * finds broken is said in the dialog in its own sentence, and what was
 * chosen stays.
 */
@Component({
  selector: 'app-add-assignment-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DialogComponent,
    FIELD,
    FailedComponent,
    NoticeComponent,
    PersonPickerComponent,
    SkeletonComponent,
  ],
  template: `
    <app-dialog
      [(open)]="open"
      [heading]="words.question"
      [confirmLabel]="words.add"
      [backLabel]="words.notNow"
      [busy]="busy()"
      (confirmed)="add()"
    >
      @if (open()) {
        <app-cycle-notice class="notice" [notice]="notice()" />
        @switch (reviewees().kind) {
          @case ('LOADING') {
            <app-skeleton [label]="words.revieweesLoading" [lines]="2" />
          }
          @case ('FAILED') {
            <app-cycle-failed
              [notice]="revieweesFailure()"
              (tryAgain)="readReviewees()"
            />
          }
          @case ('READY') {
            <app-field
              [label]="words.reviewee"
              [required]="true"
              [error]="revieweeError()"
            >
              <select #reviewee appFieldControl (change)="rateeId.set(reviewee.value)">
                <option value="" [selected]="rateeId() === ''">
                  {{ words.chooseReviewee }}
                </option>
                @for (person of people(); track person.id) {
                  <option [value]="person.id" [selected]="rateeId() === person.id">
                    {{ named(person) }}
                  </option>
                }
              </select>
            </app-field>
            <app-person-picker
              class="reviewer"
              [label]="words.searchReviewer"
              [search]="search"
              [(selected)]="reviewer"
              [error]="reviewerError()"
            />
            <app-field [label]="words.group">
              <select #group appFieldControl (change)="choose(group.value)">
                @for (option of groups(); track option) {
                  <option [value]="option" [selected]="raterGroup() === option">
                    {{ label[option] }}
                  </option>
                }
              </select>
            </app-field>
          }
        }
      }
    </app-dialog>
  `,
  styles: `
    .notice {
      margin-bottom: var(--space-4);
    }

    .reviewer {
      margin-top: var(--space-5);
    }
  `,
})
export class AddAssignmentDialogComponent {
  readonly open = model(false);
  /** The assignment that was added. */
  readonly added = output<CycleAssignmentSummary>();
  /** A refusal that closed the dialog, in the page's words. */
  readonly refused = output<Notice>();

  private readonly api = inject(CyclesApi);
  private readonly directory = inject(PeopleApi);
  private readonly store = inject(CycleStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly words = ASSIGNMENTS;
  protected readonly label = RATER_GROUP_WORD;
  protected readonly reviewees = signal<Reviewees>({ kind: 'LOADING' });
  protected readonly rateeId = signal('');
  protected readonly reviewer = signal<readonly PickablePerson[]>([]);
  protected readonly raterGroup = signal<RaterGroupType>('PEER');
  protected readonly revieweeError = signal('');
  protected readonly reviewerError = signal('');
  protected readonly notice = signal<Notice | null>(null);
  protected readonly busy = signal(false);

  protected readonly people = computed(() => {
    const reviewees = this.reviewees();
    return reviewees.kind === 'READY' ? reviewees.people : [];
  });
  /** The cycle's rater groups, peers first. */
  protected readonly groups = computed(() => {
    const inUse = (this.store.cycle()?.raterGroups ?? []).map(
      (group) => group.raterGroupType,
    );
    return [
      ...inUse.filter((group) => group === 'PEER'),
      ...inUse.filter((group) => group !== 'PEER'),
    ];
  });
  protected readonly revieweesFailure = computed(() => {
    const reviewees = this.reviewees();
    return reviewees.kind === 'FAILED'
      ? explain(reviewees.failure, this.words.revieweesFailed)
      : null;
  });

  /** A reviewee as the choice names them: the name, and the Division alone where one is recorded. */
  protected named(person: DirectoryPersonRef): string {
    return person.division
      ? `${person.displayName}, ${orgUnitShort(person.division)}`
      : person.displayName;
  }

  /** Active people only: a deactivated person is never offered. */
  protected readonly search: PersonSearch = (text) =>
    this.directory.list({ search: text, status: 'ACTIVE' });

  constructor() {
    // Each opening starts afresh, from the cycle's list of reviewees as it now stands.
    effect(() => {
      if (this.open()) {
        untracked(() => {
          this.rateeId.set('');
          this.reviewer.set([]);
          this.raterGroup.set(this.groups()[0] ?? 'PEER');
          this.revieweeError.set('');
          this.reviewerError.set('');
          this.notice.set(null);
          this.readReviewees();
        });
      }
    });
  }

  protected readReviewees(): void {
    const cycle = this.store.cycle();
    if (!cycle) {
      return;
    }
    this.reviewees.set({ kind: 'LOADING' });
    this.everyReviewee(cycle.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (people) => this.reviewees.set({ kind: 'READY', people }),
        error: (failure: unknown) =>
          this.reviewees.set({ kind: 'FAILED', failure }),
      });
  }

  /** The route has no search, so the selector is given every page. */
  private everyReviewee(
    cycleId: CycleId,
  ): Observable<readonly DirectoryPersonRef[]> {
    const page = (number: number): Observable<Page<CycleRateeSummary>> =>
      this.api.ratees(cycleId, { page: number, pageSize: MAX_PAGE_SIZE });
    return page(1).pipe(
      expand((answer) =>
        answer.page * answer.pageSize < answer.total && answer.items.length > 0
          ? page(answer.page + 1)
          : EMPTY,
      ),
      map((answer) => answer.items.map((row) => row.ratee)),
      reduce(
        (people, more) => [...people, ...more],
        [] as readonly DirectoryPersonRef[],
      ),
    );
  }

  protected choose(group: string): void {
    if (isRaterGroupType(group)) {
      this.raterGroup.set(group);
    }
  }

  protected add(): void {
    const cycle = this.store.cycle();
    const rateeId = this.rateeId();
    const raterId = this.reviewer()[0]?.id;
    const raterGroupType = this.raterGroup();
    if (!cycle || this.busy() || this.reviewees().kind !== 'READY') {
      return;
    }
    this.notice.set(null);
    this.revieweeError.set(rateeId ? '' : this.words.revieweeMissing);
    this.reviewerError.set(raterId ? '' : this.words.reviewerMissing);
    if (!isId<UserId>(rateeId) || !isId<UserId>(raterId)) {
      return;
    }
    this.busy.set(true);
    this.api
      .addAssignment(cycle.id, { raterId, rateeId, raterGroupType })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (assignment) => {
          this.busy.set(false);
          this.open.set(false);
          this.added.emit(assignment);
        },
        error: (failure: unknown) => this.failed(failure),
      });
  }

  private failed(failure: unknown): void {
    const chosen = [...this.people(), ...this.reviewer()];
    const nameOf = (id: string): string | undefined =>
      chosen.find((person) => person.id === id)?.displayName;
    const notice = explain(failure, this.words.addFailed, {
      reviewer: this.reviewer()[0]?.displayName,
      reviewee: nameOf(this.rateeId()),
      group: this.raterGroup(),
      nameOf,
    });
    this.busy.set(false);
    if (leavesCycleStale(failure)) {
      // The dialog's premise has gone: the cycle is read again and the page says why.
      this.open.set(false);
      this.store.refused(failure);
      if (notice) {
        this.refused.emit(notice);
      }
      return;
    }
    this.notice.set(notice);
  }
}
