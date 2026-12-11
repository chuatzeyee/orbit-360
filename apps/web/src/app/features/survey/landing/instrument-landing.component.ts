import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LandingPage, RaterCycle } from '@orbit360/contract';
import {
  AvatarComponent,
  type HeadMeta,
  IconComponent,
  InstrumentHeadComponent,
  TickDialComponent,
  TickStripComponent,
  formatDateOnly,
} from '../../../shared/ui';
import {
  MY_FEEDBACK,
  MY_SURVEYS,
  daysLeft,
  dueLine,
  forms,
} from '../words';
import type { LandingFigures } from './landing-figures';
import { factsOf } from './landing-sentence';
import { dialGroupsOf, sentRows, toDoRows } from './instrument-landing.rows';

const DIAL_SIZE = 160;

/** The page's one action: the first thing still to do, as the shell computes it. */
export interface NextAction {
  readonly words: string;
  readonly address: string[];
  readonly started: boolean;
}

/**
 * My feedback in the Instrument look: the page
 * head with the cycle and the due date and the one action; a strip of the dial, a tick
 * per question of every form, beside three plain facts; the To do table, a row per
 * person with a tick strip; then what was submitted and the habits of useful feedback,
 * side by side. Drawn from the one answer of the route.
 */
@Component({
  selector: 'app-instrument-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    IconComponent,
    InstrumentHeadComponent,
    RouterLink,
    TickDialComponent,
    TickStripComponent,
  ],
  styleUrl: './instrument-landing.component.scss',
  templateUrl: './instrument-landing.component.html',
})
export class InstrumentLandingComponent {
  readonly page = input.required<LandingPage>();
  readonly figures = input.required<LandingFigures | null>();
  /** The one cycle every entry belongs to; null where there are several, or none. */
  readonly cycle = input.required<RaterCycle | null>();
  readonly next = input.required<NextAction | null>();

  protected readonly words = MY_SURVEYS;
  protected readonly mine = MY_FEEDBACK;
  protected readonly dialSize = DIAL_SIZE;
  protected readonly forms = forms;

  protected readonly meta = computed<readonly HeadMeta[]>(() => {
    const cycle = this.cycle();
    const due = this.due();
    return [
      ...(cycle
        ? [
            {
              text: cycle.name,
              tone: cycle.status === 'ACTIVE' ? ('live' as const) : undefined,
            },
          ]
        : []),
      ...(due ? [{ text: due }] : []),
    ];
  });

  /** "Due 4 Dec 2026, 8 days left"; the server's word once it is overdue. */
  private readonly due = computed(() => {
    const figures = this.figures();
    if (!figures?.first) {
      return '';
    }
    const facts = factsOf(figures.first);
    const date = formatDateOnly(facts.cycle.dueDate);
    if (facts.isOverdue) {
      return dueLine(date, true);
    }
    const left = daysLeft(figures.dueIn);
    return figures.dueIn === 0
      ? left
      : [dueLine(date, false), left].filter(Boolean).join(', ');
  });

  protected readonly dial = computed(() => {
    const figures = this.figures();
    if (!figures || figures.total === 0) {
      return null;
    }
    return {
      groups: dialGroupsOf(
        this.page().items.filter(
          (entry) => factsOf(entry).cycle.status === 'ACTIVE',
        ),
      ),
      big: `${figures.done} of ${figures.total}`,
      label: `${figures.done} of ${figures.total} forms submitted`,
    };
  });

  protected readonly toDo = computed(() =>
    toDoRows(
      this.page().items.filter((entry) => factsOf(entry).isToDo),
      this.cycle() === null,
    ),
  );
  protected readonly toDoCount = computed(
    () => this.page().items.filter((entry) => factsOf(entry).isToDo).length,
  );
  /** The Last saved column stands only where a row has something to say in it. */
  protected readonly showSaved = computed(() =>
    this.toDo().some((row) => row.lead?.saved),
  );
  protected readonly sent = computed(() =>
    sentRows(this.page().items.filter((entry) => !factsOf(entry).isToDo)),
  );
}
