import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import type {
  CycleAssignmentSummary,
  CycleDetail,
  CycleRateeGroupCount,
  CycleRateeSummary,
  RaterGroupType,
} from '@orbit360/contract';
import { MAX_PAGE_SIZE, orgUnitShort } from '@orbit360/contract';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import {
  AvatarComponent,
  GroupChipComponent,
  IconComponent,
  SkeletonComponent,
  StatusComponent,
} from '../../../../shared/ui';
import {
  ASSIGNMENT_STATUS_KIND,
  ASSIGNMENT_STATUS_WORD,
  RATER_GROUP_MARK,
  RATER_GROUP_WORD,
} from '../cycle-labels';
import { counted } from '../cycle-words';
import { CyclesApi } from '../cycles.api';
import { CYCLES_PATH } from '../cycle/cycle-sections';

const GROUP_NOUN: Readonly<Record<RaterGroupType, readonly [string, string]>> =
  {
    SELF: ['self', 'self'],
    MANAGER: ['manager', 'managers'],
    PEER: ['peer', 'peers'],
    DIRECT_REPORT: ['direct report', 'direct reports'],
  };

type Raters =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'FAILED' }
  | {
      readonly kind: 'READY';
      readonly rows: readonly CycleAssignmentSummary[];
    };

/**
 * The detail of one reviewee: for each rater group the
 * cycle uses, its chip, how many are assigned against the minimum, and the reviewers with
 * the status of each, read from the route for this reviewee alone. Direct reports are
 * given as counts, never by name. A group that can never be shown says so in a callout.
 */
@Component({
  selector: 'app-reviewee-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AvatarComponent,
    GroupChipComponent,
    IconComponent,
    SkeletonComponent,
    StatusComponent,
  ],
  template: `
    @let row = ratee();
    <div class="who">
      <app-avatar [name]="row.ratee.displayName" size="lg" />
      <div>
        <p class="item">{{ row.ratee.displayName }}</p>
        @if (division(); as division) {
          <p class="small division">{{ division }}</p>
        }
        <p class="small">
          {{ row.manager ? 'Reports to ' + row.manager.displayName : 'No manager recorded' }}
        </p>
        @if (withheld().length > 0) {
          <app-status kind="below-minimum">{{ withheldLine() }}</app-status>
        }
      </div>
    </div>
    @switch (raters().kind) {
      @case ('LOADING') {
        <app-skeleton label="Loading reviewers" [lines]="4" />
      }
      @case ('FAILED') {
        <p class="callout warning" role="alert">
          <app-icon name="warning" />
          <span>Reviewers could not be loaded.</span>
          <button type="button" class="btn quiet sm" (click)="load()">
            Try again
          </button>
        </p>
      }
      @case ('READY') {
        @for (group of row.groups; track group.raterGroupType) {
          <section class="grp-block">
            <div class="grp-h">
              <app-group-chip
                [group]="mark[group.raterGroupType]"
                [withheld]="group.cannotReachMinimum"
                [text]="label[group.raterGroupType]"
              />
              <span class="small">{{ assigned(group) }}</span>
            </div>
            @if (group.raterGroupType === 'DIRECT_REPORT') {
              <p class="small">{{ reportsLine() }}</p>
            } @else {
              <ul>
                @for (one of ratersIn(group); track one.id) {
                  <li>
                    <app-avatar [name]="one.rater.displayName" size="sm" />
                    <span class="name">{{ one.rater.displayName }}</span>
                    <app-status [kind]="statusKind[one.status]">{{
                      statusWord[one.status].word
                    }}</app-status>
                  </li>
                } @empty {
                  <li class="small">Nobody assigned</li>
                }
              </ul>
            }
            @if (group.cannotReachMinimum && cycle().minimum !== null) {
              <p class="callout warning">
                <app-icon name="warning" />
                <span>{{ underLine(group) }}</span>
              </p>
            }
          </section>
        }
      }
    }
    <a class="btn quiet block" [routerLink]="assignments()"
      ><app-icon name="choice" [size]="18" />Go to assignments</a
    >
  `,
  styleUrl: './reviewee-panel.component.scss',
})
export class RevieweePanelComponent {
  readonly ratee = input.required<CycleRateeSummary>();
  readonly cycle = input.required<CycleDetail>();

  private readonly api = inject(CyclesApi);
  private readonly asks = new Subject<void>();

  protected readonly label = RATER_GROUP_WORD;
  protected readonly mark = RATER_GROUP_MARK;
  protected readonly statusKind = ASSIGNMENT_STATUS_KIND;
  protected readonly statusWord = ASSIGNMENT_STATUS_WORD;
  protected readonly raters = signal<Raters>({ kind: 'LOADING' });
  /** The Division alone, as written wherever a person is named; null where none is recorded. */
  protected readonly division = computed(() => {
    const division = this.ratee().ratee.division;
    return division ? orgUnitShort(division) : null;
  });

  protected readonly assignments = computed(() => [
    CYCLES_PATH,
    this.cycle().id,
    'assignments',
  ]);
  protected readonly withheld = computed(() =>
    this.ratee().groups.filter((group) => group.cannotReachMinimum),
  );
  protected readonly withheldLine = computed(() => {
    const words = this.withheld().map(
      (group) => this.label[group.raterGroupType],
    );
    return `${words.join(' and ')}: not shown`;
  });
  protected readonly reportsLine = computed(() => {
    const state = this.raters();
    const rows =
      state.kind === 'READY'
        ? state.rows.filter((row) => row.raterGroupType === 'DIRECT_REPORT')
        : [];
    const submitted = rows.filter((row) => row.status === 'SUBMITTED').length;
    return rows.length === 0
      ? 'Nobody assigned'
      : `${counted(rows.length, 'assigned', 'assigned')}, ${submitted} submitted. Shown to ${this.ratee().ratee.displayName} only as a group.`;
  });

  constructor() {
    this.asks
      .pipe(
        switchMap(() =>
          this.api
            .assignments(this.cycle().id, {
              rateeId: this.ratee().ratee.id,
              pageSize: MAX_PAGE_SIZE,
            })
            .pipe(
              map((page): Raters => ({ kind: 'READY', rows: page.items })),
              catchError(() => of<Raters>({ kind: 'FAILED' })),
            ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.raters.set(state));
    effect(() => {
      this.ratee();
      untracked(() => this.load());
    });
  }

  protected load(): void {
    this.raters.set({ kind: 'LOADING' });
    this.asks.next();
  }

  protected ratersIn(
    group: CycleRateeGroupCount,
  ): readonly CycleAssignmentSummary[] {
    const state = this.raters();
    return state.kind === 'READY'
      ? state.rows.filter((row) => row.raterGroupType === group.raterGroupType)
      : [];
  }

  protected assigned(group: CycleRateeGroupCount): string {
    const minimum = this.cycle().minimum;
    const anonymous = this.cycle().raterGroups.find(
      (one) => one.raterGroupType === group.raterGroupType,
    )?.isAnonymous;
    return anonymous && minimum !== null
      ? `${group.assignedCount} assigned, minimum ${minimum}`
      : `${group.assignedCount} assigned`;
  }

  protected underLine(group: CycleRateeGroupCount): string {
    const [one, many] = GROUP_NOUN[group.raterGroupType];
    const verb = group.assignedCount === 1 ? 'is' : 'are';
    return `Only ${counted(group.assignedCount, one, many)} ${verb} assigned, below the minimum. Their feedback will not be shown.`;
  }
}
