import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CYCLE_PURPOSE_VALUES,
  MAX_PAGE_SIZE,
  isCyclePurpose,
  type CycleAssignmentSummary,
  type CycleDetail,
  type CycleRateeSummary,
  type CycleReadiness,
  type DataProtectionBlocker,
  type Page,
} from '@orbit360/contract';
import {
  assistMessages,
  assistSetupCheck,
} from '@orbit360/engine';
import { firstValueFrom, type Observable } from 'rxjs';
import { SiteSettingsStore } from '../../../../core/site/site-settings.store';
import { CoachAdminApi } from '../../../../core/coach/coach-admin.api';
import { HERE } from '../../../../core/tenant/here';
import {
  IconComponent,
  daysBetween,
  formatDateOnly,
} from '../../../../shared/ui';
import { DataProtectionApi } from '../../../data-protection/data-protection.api';
import { PURPOSE_LABEL } from '../../../data-protection/data-protection.words';
import { CyclesApi } from '../cycles.api';
import { FORM } from '../cycle-words';
import { RATER_GROUP_WORD } from '../cycle-labels';

/** How text reaches the clipboard. Replaced in tests. */
export type CopyText = (text: string) => Promise<void>;

const BLOCKER: Readonly<
  Record<DataProtectionBlocker, { label: string; path: string | null }>
> = {
  PURPOSE: { label: 'Purpose', path: null },
  OFFICER: { label: 'Officer', path: '/admin/site-settings' },
  AGREEMENT: { label: 'Agreement', path: '/data-protection' },
};

/** Every row of a list the server pages, at most a few pages of a hundred. */
async function everyRow<T>(
  read: (page: number) => Observable<Page<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const found = await firstValueFrom(read(page));
    rows.push(...found.items);
    if (rows.length >= found.total || found.items.length === 0) {
      break;
    }
  }
  return rows;
}

/**
 * What an administrator is offered beside a cycle: its purpose, what the
 * server still needs before it can start, a check of its setup worked out on
 * the device from the cycle's own lists, the date a closed cycle is deleted,
 * and five messages to copy into an e-mail of their own. Orbit sends none.
 */
@Component({
  selector: 'app-cycle-assist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <section class="card pad assist" aria-label="Assist">
      <div class="bar">
        @if (cycle().purpose; as purpose) {
          <span class="fact" data-testid="purpose"
            ><span class="k">{{ form.purpose }}</span
            >{{ purposeLabel(purpose) }}</span
          >
        } @else if (cycle().status === 'DRAFT') {
          <label class="pick">
            <span class="k">{{ form.purpose }}</span>
            <select
              name="purpose"
              [disabled]="busy()"
              (change)="setPurpose($event)"
            >
              <option value="">{{ form.choosePurpose }}</option>
              @for (purpose of purposes; track purpose) {
                <option [value]="purpose">{{ purposeLabel(purpose) }}</option>
              }
            </select>
            <span class="rule">{{ form.purposeFixed }}</span>
          </label>
        }
        @if (cycle().status === 'DRAFT' && coachOffered()) {
          <label class="pick tick">
            <input
              type="checkbox"
              name="coach"
              [checked]="cycle().coach === true"
              [disabled]="busy()"
              (change)="setCoach($event)"
            />
            <span>{{ form.coach }}</span>
            <span class="rule">{{ form.purposeFixed }}</span>
          </label>
        } @else if (cycle().coach) {
          <span class="pill t-iris" data-testid="coach"
            ><app-icon name="comment" [size]="14" />{{ form.coachChip }}</span
          >
        }
        @if (cycle().deleteOn; as deleteOn) {
          <span class="fact" data-testid="delete-on"
            ><span class="k">Deleted on</span>{{ date(deleteOn) }}</span
          >
        }
        @for (blocker of blockers(); track blocker.label) {
          @if (blocker.path) {
            <a class="pill t-rose" [routerLink]="blocker.path"
              ><app-icon name="warning" [size]="14" />{{ blocker.label }}</a
            >
          } @else {
            <span class="pill t-rose"
              ><app-icon name="warning" [size]="14" />{{ blocker.label }}</span
            >
          }
        }
        <span class="grow"></span>
        @if (cycle().status === 'DRAFT') {
          <button
            type="button"
            class="btn quiet sm"
            [disabled]="busy() || cycle().rateeCount === 0"
            (click)="check()"
          >
            <app-icon name="check" [size]="16" />Check
          </button>
        }
        <button
          type="button"
          class="btn quiet sm"
          [attr.aria-expanded]="messages() !== null"
          [disabled]="busy()"
          (click)="toggleMessages()"
        >
          <app-icon name="mail" [size]="16" />Messages
        </button>
      </div>

      @if (failed()) {
        <p class="said" role="alert">
          <app-icon name="warning" [size]="16" />{{ failed() }}
        </p>
      }

      @if (findings(); as findings) {
        <ul class="findings" data-testid="setup-findings" aria-live="polite">
          @for (finding of findings; track finding.label) {
            <li>{{ finding.label }}</li>
          } @empty {
            <li class="none">Nothing found</li>
          }
        </ul>
      }

      @if (messages(); as messages) {
        <ul class="messages" data-testid="messages">
          @for (message of messages; track message.name) {
            <li>
              <details>
                <summary>{{ message.name }}</summary>
                <p class="subject">{{ message.subject }}</p>
                <p class="body">{{ message.body }}</p>
              </details>
              <button
                type="button"
                class="btn quiet sm"
                (click)="copy(message)"
              >
                <app-icon name="copy" [size]="16" />{{
                  copied() === message.name ? 'Copied' : 'Copy'
                }}
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-block: var(--gap);
    }
    .assist {
      display: grid;
      gap: var(--space-4);
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3) var(--space-4);
    }
    .grow {
      flex: 1;
    }
    .k {
      margin-right: var(--space-2);
      color: var(--ink-3);
      font: var(--type-small);
    }
    .pick {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .pick select {
      min-height: 2.25rem;
      padding: 0 var(--space-3);
      border: var(--border-hair);
      border-radius: var(--radius-control);
      background: var(--paper);
      color: var(--ink);
      font: inherit;
    }
    .rule {
      color: var(--ink-3);
      font: var(--type-small);
    }
    .tick {
      min-height: 2.25rem;
      cursor: pointer;
    }
    .tick input {
      width: 18px;
      height: 18px;
      margin: 0;
      accent-color: var(--primary);
    }
    .findings,
    .messages {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .findings li {
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
    }
    .findings .none {
      color: var(--ink-3);
      background: none;
      padding-left: 0;
    }
    .messages li {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-4);
      padding: var(--space-2) 0;
      border-top: var(--border-hair);
    }
    .messages details {
      min-width: 0;
    }
    .messages summary {
      cursor: pointer;
    }
    .subject {
      margin: var(--space-3) 0 var(--space-2);
      font-weight: 650;
    }
    .body {
      margin: 0;
      color: var(--ink-2);
      overflow-wrap: anywhere;
    }
    .said {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
    }
  `,
})
export class CycleAssistComponent {
  readonly cycle = input.required<CycleDetail>();
  /** The readiness as last checked, where the cycle is a draft. */
  readonly readiness = input<CycleReadiness | null>(null);
  /** The cycle as an act here left it. */
  readonly changed = output<CycleDetail>();
  /** How text is copied; the browser's clipboard unless given. */
  readonly copier = input<CopyText>((text) =>
    navigator.clipboard.writeText(text),
  );

  private readonly api = inject(CyclesApi);
  private readonly dataProtection = inject(DataProtectionApi);
  private readonly coach = inject(CoachAdminApi);
  /** Whether the coach can be set for a draft: a super administrator's, where the organisation has switched it on. */
  protected readonly coachOffered = signal(false);
  private readonly site = inject(SiteSettingsStore);
  private readonly here = inject(HERE);

  protected readonly form = FORM;
  protected readonly purposes = CYCLE_PURPOSE_VALUES;
  protected readonly date = formatDateOnly;
  protected readonly purposeLabel = (purpose: keyof typeof PURPOSE_LABEL) =>
    PURPOSE_LABEL[purpose];

  protected readonly busy = signal(false);
  protected readonly failed = signal('');
  protected readonly findings = signal<
    readonly assistSetupCheck.SetupFinding[] | null
  >(null);
  protected readonly messages = signal<
    | readonly (assistMessages.Message & { readonly name: string })[]
    | null
  >(null);
  protected readonly copied = signal<string | null>(null);

  constructor() {
    // Anyone but a super administrator is refused the read: the box is then not drawn.
    void firstValueFrom(this.coach.settings()).then(
      ({ available, allowed, on }) =>
        this.coachOffered.set(available && allowed && on),
      () => this.coachOffered.set(false),
    );
  }

  protected readonly blockers = computed(() =>
    this.cycle().status === 'DRAFT'
      ? (this.readiness()?.blockers.missing ?? []).map(
          (missing) => BLOCKER[missing],
        )
      : [],
  );

  /** The coach for a draft cycle. A refusal puts the box back as the cycle has it. */
  protected async setCoach(event: Event): Promise<void> {
    const box = event.target as HTMLInputElement;
    await this.run(async () => {
      try {
        this.changed.emit(
          await firstValueFrom(
            this.coach.setCycleCoach(this.cycle().id, box.checked),
          ),
        );
      } catch (thrown) {
        box.checked = this.cycle().coach === true;
        throw thrown;
      }
    });
  }

  protected async setPurpose(event: Event): Promise<void> {
    const purpose = (event.target as HTMLSelectElement).value;
    if (!isCyclePurpose(purpose)) {
      return;
    }
    await this.run(async () => {
      this.changed.emit(
        await firstValueFrom(
          this.dataProtection.setPurpose(this.cycle().id, purpose),
        ),
      );
    });
  }

  /** The setup check, over the cycle's own reviewees and assignments. */
  protected async check(): Promise<void> {
    await this.run(async () => {
      const cycle = this.cycle();
      const [ratees, assignments] = await Promise.all([
        everyRow<CycleRateeSummary>((page) =>
          this.api.ratees(cycle.id, { page, pageSize: MAX_PAGE_SIZE }),
        ),
        everyRow<CycleAssignmentSummary>((page) =>
          this.api.assignments(cycle.id, { page, pageSize: MAX_PAGE_SIZE }),
        ),
      ]);
      // A group that cannot reach its minimum is the server's to say, and
      // Readiness on this page says it with its tick: it is not said twice.
      const found = assistSetupCheck.setupCheck({
          groups: cycle.raterGroups.map((group) => ({
            type: group.raterGroupType,
            isAnonymous: group.isAnonymous,
            minimum: group.minimum,
            label: RATER_GROUP_WORD[group.raterGroupType],
          })),
          reviewees: ratees.map(({ ratee, manager }) => ({
            id: ratee.id,
            name: ratee.displayName,
            managerId: manager?.id ?? null,
          })),
          assignments: assignments.map(({ rater, ratee, raterGroupType }) => ({
            reviewer: { id: rater.id, name: rater.displayName },
            reviewee: { id: ratee.id, name: ratee.displayName },
            group: raterGroupType,
          })),
          // Not held by this page: who has yet to sign in, and other cycles' reviewees.
          notSignedIn: 0,
          days: daysBetween(cycle.startDate, cycle.endDate),
          overlaps: [],
      });
      this.findings.set(found.filter(({ code }) => code !== 'CANNOT_REACH'));
    });
  }

  protected async toggleMessages(): Promise<void> {
    if (this.messages() !== null) {
      this.messages.set(null);
      return;
    }
    await this.run(async () => {
      const cycle = this.cycle();
      const held = await firstValueFrom(this.dataProtection.read());
      // Who runs the coach's model, as the cycle's own notice says it: the
      // message to reviewers then says the same sentences as the notice.
      const coach = cycle.coach
        ? await firstValueFrom(this.dataProtection.notice(cycle.id)).then(
            (notice) => notice.coach ?? null,
            () => null,
          )
        : null;
      const facts: assistMessages.MessageFacts = {
        organisation: this.site.settings()?.companyName ?? '',
        address: this.here.addressOf(this.here.place.slug, '/'),
        cycle: cycle.name,
        endDate: formatDateOnly(cycle.endDate),
        groups: cycle.raterGroups.map(
          ({ raterGroupType, isAnonymous, minimum }) => ({
            raterGroupType,
            isAnonymous,
            minimum,
          }),
        ),
        purpose: cycle.purpose ?? 'DEVELOPMENT',
        months: held.retentionMonths,
        officer: held.officer?.name ?? 'the data protection officer',
        officerContact: held.officer?.email ?? 'whose contact is in Orbit',
        coach,
      };
      this.messages.set(
        assistMessages.MESSAGE_KINDS.map((kind) => ({
          name: assistMessages.MESSAGE_NAMES[kind],
          ...assistMessages.messageFor(kind, facts),
        })),
      );
    });
  }

  protected async copy(
    message: assistMessages.Message & { readonly name: string },
  ): Promise<void> {
    try {
      await this.copier()(`${message.subject}\n\n${message.body}`);
      this.copied.set(message.name);
    } catch {
      this.failed.set('This could not be copied');
    }
  }

  private async run(act: () => Promise<void>): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.failed.set('');
    try {
      await act();
    } catch (thrown) {
      const message = (thrown as { message?: unknown } | null)?.message;
      this.failed.set(
        typeof message === 'string' && message !== ''
          ? message
          : 'That could not be done. Try again in a moment',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
