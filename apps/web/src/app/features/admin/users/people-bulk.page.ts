import { orgUnitLabel } from '@orbit360/contract';
import { SiteSettingsStore } from '../../../core/site/site-settings.store';
import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  FREE_SERVICE_LIMITS,
  PEOPLE_BULK_MAX,
  type AddedPerson,
  type BulkRowProblem,
} from '@orbit360/contract';
import { peopleList } from '@orbit360/engine';
import { catchError, of } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { HERE } from '../../../core/tenant/here';
import { ToastService } from '../../../shared/services/toast.service';
import {
  BreadcrumbsComponent,
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  PAGE_HEADER,
} from '../../../shared/ui';
import { explain } from './people-messages';
import { BULK, LIST } from './people-words';
import { PeopleApi } from './people.api';
import { ROLE_WORD } from './stand-ins';

/** Puts a text on the clipboard. Replaced in tests. */
export const CLIPBOARD_WRITER = new InjectionToken<
  (text: string) => Promise<void>
>('clipboard writer', {
  providedIn: 'root',
  factory: () => (text) => globalThis.navigator.clipboard.writeText(text),
});

/** One row of the table of what was read, with everything said against it. */
interface ReadRow {
  readonly person: peopleList.ReadPerson;
  readonly problems: readonly string[];
}

/**
 * Adding several people at once. A super administrator or an HR
 * administrator pastes a list, one person a line; the page shows what it
 * read as a table, with each problem beside its row, and how many people the
 * organisation has of those the free service allows. Nothing is sent until
 * the list reads clean, and then it is one call that adds everyone or
 * nobody: what the database says against a row is shown beside that row.
 *
 * Afterwards each person has a line to pass on: the organisation's address
 * and the Google account to sign in with. Orbit sends no e-mail, so the
 * administrator passes it on themselves.
 */
@Component({
  selector: 'app-people-bulk-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    BreadcrumbsComponent,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
  ],
  template: `
    <app-breadcrumbs class="crumbs" [crumbs]="crumbs" />
    <app-page-header
      [heading]="words.title"
      icon="person-add"
      tone="orchid"
    />

    @if (added(); as added) {
      <section class="row" aria-labelledby="bulk-added">
        <div class="c span card sheet">
          <h2 class="side" id="bulk-added">{{ words.addedHeading(added.length) }}</h2>
          <ul class="added">
            @for (person of added; track person.id) {
              <li>
                <span class="who">
                  <b>{{ person.displayName }}</b>
                  <span>{{ person.email }}</span>
                </span>
                <button
                  type="button"
                  class="btn secondary sm"
                  [attr.aria-label]="words.copyFor(person.displayName)"
                  (click)="copy([person])"
                >
                  <app-icon name="copy" [size]="16" />{{ words.copy }}
                </button>
              </li>
            }
          </ul>
          <div class="actions">
            <button type="button" class="btn primary" (click)="copy(added)">
              <app-icon name="copy" [size]="18" />{{ words.copyAll }}
            </button>
            <a class="btn secondary" routerLink="/admin/users">{{
              words.toPeople
            }}</a>
            <button type="button" class="btn ghost" (click)="again()">
              {{ words.more }}
            </button>
          </div>
        </div>
      </section>
    } @else {
      <section class="row" aria-labelledby="bulk-paste">
        <form class="c span card sheet" novalidate (submit)="add($event)">
          <h2 class="vh" id="bulk-paste">{{ words.paste }}</h2>
          <app-field [label]="words.paste" [hint]="pasteHint()">
            <textarea
              appFieldControl
              name="people"
              rows="8"
              spellcheck="false"
              autocapitalize="none"
              [value]="text()"
              (input)="typed($event)"
            ></textarea>
          </app-field>
          <p class="muted">{{ words.example }}</p>

          @if (rows().length > 0) {
            <div class="scroll">
              <table class="read">
                <caption>
                  {{ words.read(rows().length, faulty()) }}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{{ words.line }}</th>
                    <th scope="col">{{ words.name }}</th>
                    <th scope="col">{{ words.email }}</th>
                    <th scope="col">{{ words.role }}</th>
                    <th scope="col">{{ words.manager }}</th>
                    <th scope="col">{{ words.jobTitle }}</th>
                    @if (!structure().flat) {
                      <th scope="col">{{ structure().place() }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of rows(); track row.person.line) {
                    <tr [class.wrong]="row.problems.length > 0">
                      <td>{{ row.person.line }}</td>
                      <td>{{ row.person.displayName }}</td>
                      <td>{{ row.person.email }}</td>
                      <td>{{ roleWord[row.person.role] }}</td>
                      <td>{{ row.person.managerEmail ?? '' }}</td>
                      <td>{{ row.person.jobTitle ?? '' }}</td>
                      @if (!structure().flat) {
                        <td>{{ unitWord(row.person) }}</td>
                      }
                    </tr>
                    @if (row.problems.length > 0) {
                      <tr class="said">
                        <td></td>
                        <td [attr.colspan]="structure().flat ? 5 : 6">
                          @for (problem of row.problems; track problem) {
                            <p>
                              <app-icon name="warning" [size]="16" />{{
                                problem
                              }}
                            </p>
                          }
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          }

          @if (overall(); as overall) {
            <p class="alert" role="alert">
              <app-icon name="warning" /><span>{{ overall }}</span>
            </p>
          }
          @if (notice(); as notice) {
            <div class="alert" role="alert">
              <app-icon name="warning" />
              <div>
                <p class="alert-title">{{ notice.title }}</p>
                <p>{{ notice.next }}</p>
              </div>
            </div>
          }
          @if (room(); as room) {
            <p class="muted" role="status">{{ room }}</p>
          }
          <div class="actions">
            <button
              type="submit"
              class="btn primary"
              [disabled]="busy() || !ready()"
              [attr.aria-busy]="busy() ? 'true' : null"
            >
              {{ words.add(adding()) }}
            </button>
            <a class="btn ghost" routerLink="/admin/users">{{ words.cancel }}</a>
          </div>
        </form>
      </section>
    }
  `,
  styles: `
    .sheet {
      display: grid;
      gap: var(--space-5);
      padding: var(--space-6);
    }
    .side {
      margin: 0;
      font: var(--type-side);
    }
    .muted {
      margin: 0;
      color: var(--ink-2);
      font: var(--type-small);
    }
    /* The shared text area sizes itself by its content: no width of its own here. */
    textarea {
      min-height: 10rem;
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: 0.875rem;
      resize: vertical;
    }
    .scroll {
      overflow-x: auto;
    }
    .read {
      width: 100%;
      border-collapse: collapse;
      font: var(--type-small);
    }
    .read caption {
      padding-bottom: var(--space-2);
      text-align: start;
      font-weight: 600;
      color: var(--ink);
    }
    .read th,
    .read td {
      padding: var(--space-2) var(--space-3) var(--space-2) 0;
      border-top: var(--border-hair);
      text-align: start;
      vertical-align: top;
      overflow-wrap: anywhere;
    }
    .read th {
      color: var(--ink-3);
      font-weight: 600;
    }
    .read .wrong td {
      color: var(--ink);
      font-weight: 560;
    }
    .read .said td {
      border-top: 0;
      padding-top: 0;
      color: var(--rose-deep);
    }
    .read .said p {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      margin: 0 0 var(--space-1);
    }
    .read .said app-icon {
      flex: none;
      margin-top: 2px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }
    .added {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .added li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      padding: var(--space-3) var(--space-4);
      border: var(--border-hair);
      border-radius: var(--radius-control);
    }
    .who {
      display: grid;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .who span {
      color: var(--ink-3);
      font: var(--type-small);
    }
    .btn {
      min-height: 44px;
    }
  `,
})
export class PeopleBulkPage {
  private readonly api = inject(PeopleApi);
  private readonly toasts = inject(ToastService);
  private readonly write = inject(CLIPBOARD_WRITER);
  private readonly here = inject(HERE);

  protected readonly words = BULK;
  protected readonly roleWord = ROLE_WORD;
  protected readonly crumbs = [
    { label: LIST.title, link: '/admin/users' },
    { label: BULK.title },
  ];

  protected readonly text = signal('');
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ title: string; next: string } | null>(
    null,
  );
  /** What the database said against rows of the list last sent, by row. */
  private readonly refused = signal<readonly BulkRowProblem[]>([]);
  protected readonly added = signal<readonly AddedPerson[] | null>(null);

  /** The organisation's own words for its levels. */
  protected readonly structure = inject(SiteSettingsStore).words;
  /** What a line may hold: an entry of the organisation list too, where the organisation has levels. */
  protected readonly pasteHint = computed(() =>
    this.structure().flat
      ? BULK.pasteHint
      : BULK.pasteHintWith(
          this.structure().levels.length > 2 ? null : this.structure().any(),
        ),
  );

  private readonly parsed = computed(() =>
    peopleList.parsePeopleList(this.text(), {
      units: this.have()?.units ?? [],
      levelWords: this.structure().levels.map(({ singular }) => singular),
    }),
  );

  /** The entry a line names, as the list writes it. */
  protected unitWord(person: peopleList.ReadPerson): string {
    const unit = this.have()?.units.find(({ id }) => id === person.unitId);
    return unit ? orgUnitLabel(unit) : '';
  }

  /** How many people the organisation has now; null where that could not be read. */
  private readonly have = toSignal(
    this.api.overview().pipe(catchError(() => of(null))),
    { initialValue: null },
  );

  protected readonly rows = computed((): readonly ReadRow[] => {
    const { people, problems } = this.parsed();
    const said = [
      ...problems.filter(({ path }) => path !== ''),
      ...this.refused(),
    ];
    return people.map((person, row) => ({
      person,
      problems: said
        .filter((problem) => problem.row === row)
        .map(({ message }) => message),
    }));
  });

  /** What is wrong with the list as a whole: it is too long. */
  protected readonly overall = computed(
    () => this.parsed().problems.find(({ path }) => path === '')?.message ?? '',
  );

  protected readonly ready = computed(
    () =>
      this.rows().length > 0 &&
      this.parsed().problems.length === 0 &&
      this.refused().length === 0,
  );

  /** The rows that have something to correct. */
  protected readonly faulty = computed(
    () => this.rows().filter((row) => row.problems.length > 0).length,
  );
  /** How many people pressing the button would add: the whole list, or nobody while any row is at fault. */
  protected readonly adding = computed(() =>
    this.ready() ? this.rows().length : 0,
  );

  /** How many people the organisation has of those the free service allows, once known. */
  protected readonly room = computed(() => {
    const have = this.have()?.totalCount;
    return have === undefined
      ? ''
      : BULK.room(have, FREE_SERVICE_LIMITS.people, this.adding());
  });

  protected typed(event: Event): void {
    this.text.set((event.target as HTMLTextAreaElement).value);
    // What was said of the list last sent no longer describes this one.
    this.refused.set([]);
    this.notice.set(null);
  }

  protected add(event: Event): void {
    event.preventDefault();
    if (this.busy() || !this.ready()) {
      return;
    }
    const people = peopleList
      .bulkPeopleOf(this.parsed().people)
      .slice(0, PEOPLE_BULK_MAX);
    this.busy.set(true);
    this.notice.set(null);
    this.api.addSeveral({ people }).subscribe({
      next: ({ added }) => {
        this.busy.set(false);
        this.added.set(added);
        this.toasts.confirm(BULK.addedHeading(added.length));
      },
      error: (error: unknown) => {
        this.busy.set(false);
        const rows = rowsOf(error);
        if (rows.length > 0) {
          this.refused.set(rows);
          return;
        }
        this.notice.set(
          explain(error, BULK.failed).notice ?? {
            title: BULK.failed,
            next: BULK.failedNext,
          },
        );
      },
    });
  }

  /** Back to an empty list, to add more. */
  protected again(): void {
    this.added.set(null);
    this.text.set('');
  }

  /** The line to pass on to each person, on the clipboard. */
  protected copy(people: readonly AddedPerson[]): void {
    const address = this.here.addressOf(this.here.place.slug, '/');
    const lines = people.map((person) =>
      BULK.signInLine(person.displayName, address, person.email ?? ''),
    );
    void this.write(lines.join('\n')).then(
      () => this.toasts.confirm(BULK.copied(people.length)),
      () => this.toasts.fail(BULK.notCopied),
    );
  }
}

/** The rows the database refused, where the refusal names any. */
function rowsOf(error: unknown): BulkRowProblem[] {
  if (!(error instanceof ApiFailure) || error.code !== 'VALIDATION_FAILED') {
    return [];
  }
  const rows = (error.details as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows)
    ? rows.filter(
        (row): row is BulkRowProblem =>
          typeof row?.row === 'number' && typeof row?.message === 'string',
      )
    : [];
}
