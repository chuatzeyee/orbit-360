import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AGREEMENT_VERSIONS,
  DATA_REQUEST_NOTE_MAX,
  DATA_REQUEST_TEXT_MAX,
  type DataProtection,
  type DataRequest,
  type DataRequestForAdmin,
  type DataRequestKind,
  type DataRequestOutcome,
} from '@orbit360/contract';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth';
import {
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  PAGE_HEADER,
  SkeletonComponent,
} from '../../shared/ui';
import { DataProtectionApi } from './data-protection.api';
import {
  DATA_PROTECTION,
  OUTCOME_ACTION,
  REQUEST_KIND,
  months,
  requestStatus,
} from './data-protection.words';
import { saveAsFile } from './save-file';

const OUTCOMES: readonly DataRequestOutcome[] = ['DONE', 'PARTLY', 'REFUSED'];

/** The words of a refusal, where it carries some. */
function sentenceOf(thrown: unknown): string {
  const message = (thrown as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message !== ''
    ? message
    : DATA_PROTECTION.failed;
}

/**
 * Data protection, for every member of an organisation: who its officer is,
 * how long closed cycles are kept, where the database is, a download of
 * what is held about the reader, and requests for access or a correction
 * with the date each is due. Administrators also see everybody's requests
 * and answer them. A super administrator of an organisation that has not
 * accepted the agreement now in force meets it here first.
 */
@Component({
  selector: 'app-data-protection-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
    SkeletonComponent,
  ],
  template: `
    <app-page-header [heading]="words.title" icon="shield" tone="lavender" />

    <div class="row">
      <div class="c span stack">
        @if (failed()) {
          <div class="alert" role="alert">
            <app-icon name="warning" />
            <div>
              <p class="alert-title">{{ words.loadFailed }}</p>
              <button type="button" class="btn secondary sm" (click)="load()">
                {{ words.tryAgain }}
              </button>
            </div>
          </div>
        } @else if (held(); as held) {
          @if (held.needsAgreement && isSuperAdmin()) {
            <form
              class="card card-b agree"
              novalidate
              data-testid="agreement"
              (submit)="accept($event)"
            >
              <label class="check">
                <input
                  type="checkbox"
                  name="in-singapore"
                  [checked]="inSingapore()"
                  (change)="inSingapore.set(checked($event))"
                />
                <span>{{ words.inSingapore }}</span>
              </label>
              <label class="check">
                <input
                  type="checkbox"
                  name="agree"
                  [checked]="agreed()"
                  (change)="agreed.set(checked($event))"
                />
                <span
                  >I accept the
                  <a routerLink="/platform/terms" target="_blank">terms</a>
                  and the
                  <a routerLink="/platform/agreement" target="_blank"
                    >data processing agreement</a
                  ></span
                >
              </label>
              <div class="acts">
                <button
                  type="submit"
                  class="btn primary"
                  [disabled]="busy() || !inSingapore() || !agreed()"
                >
                  {{ words.accept }}
                </button>
              </div>
            </form>
          }

          <dl class="card card-b facts" data-testid="facts">
            <div>
              <dt>{{ words.officer }}</dt>
              @if (held.officer; as officer) {
                <dd>
                  {{ officer.name }}
                  <a [href]="'mailto:' + officer.email">{{ officer.email }}</a>
                  @if (officer.phone) {
                    <span>{{ officer.phone }}</span>
                  }
                </dd>
              } @else {
                <dd class="quiet">
                  {{ words.noOfficer }}
                  @if (isSuperAdmin()) {
                    <a routerLink="/admin/site-settings" data-testid="name-officer">{{
                      words.nameOfficer
                    }}</a>
                  }
                </dd>
              }
            </div>
            <div>
              <dt>{{ words.keptFor }}</dt>
              <dd>{{ monthsOf(held.retentionMonths) }}</dd>
            </div>
            <div>
              <dt>{{ words.database }}</dt>
              <dd>{{ words.singapore }}</dd>
            </div>
          </dl>

          <div class="acts">
            <button
              type="button"
              class="btn secondary"
              [disabled]="busy()"
              (click)="download()"
            >
              <app-icon name="download" [size]="18" />{{ words.download }}
            </button>
            <button
              type="button"
              class="btn secondary"
              (click)="start('ACCESS')"
            >
              {{ words.access }}
            </button>
            <button
              type="button"
              class="btn secondary"
              (click)="start('CORRECTION')"
            >
              {{ words.correction }}
            </button>
          </div>

          @if (asking(); as kind) {
            <form
              class="card card-b ask"
              novalidate
              data-testid="ask"
              (submit)="send($event)"
            >
              <app-field [label]="kindWord(kind)" [error]="askError()">
                <textarea
                  appFieldControl
                  name="request"
                  rows="4"
                  [attr.maxlength]="textLimit"
                  [value]="text()"
                  (input)="text.set(valueOf($event))"
                ></textarea>
              </app-field>
              <div class="acts">
                <button type="submit" class="btn primary" [disabled]="busy()">
                  {{ words.send }}
                </button>
                <button
                  type="button"
                  class="btn ghost"
                  (click)="asking.set(null)"
                >
                  {{ words.cancel }}
                </button>
              </div>
            </form>
          }

          @if (notice(); as notice) {
            <p class="field-error" role="alert">
              <app-icon name="warning" [size]="16" />{{ notice }}
            </p>
          }

          <section aria-labelledby="my-requests">
            <h2 class="item" id="my-requests">{{ words.mine }}</h2>
            @if (mine().length === 0) {
              <p class="quiet">{{ words.none }}</p>
            } @else {
              <ul class="requests" data-testid="my-requests">
                @for (request of mine(); track request.id) {
                  <li class="card card-b">
                    <p class="line">
                      <b>{{ kindWord(request.kind) }}</b>
                      <span class="state">{{ statusOf(request) }}</span>
                    </p>
                    <p class="said">{{ request.text }}</p>
                    @if (request.outcomeNote) {
                      <p class="reply">{{ request.outcomeNote }}</p>
                    }
                  </li>
                }
              </ul>
            }
          </section>

          @if (isAdmin()) {
            <section aria-labelledby="all-requests">
              <h2 class="item" id="all-requests">{{ words.all }}</h2>
              @if (all().length === 0) {
                <p class="quiet">{{ words.none }}</p>
              } @else {
                <ul class="requests" data-testid="all-requests">
                  @for (request of all(); track request.id) {
                    <li class="card card-b">
                      <p class="line">
                        <b
                          >{{ request.person.displayName }},
                          {{ kindWord(request.kind) }}</b
                        >
                        <span class="state" [class.late]="request.overdue">{{
                          statusOf(request)
                        }}</span>
                      </p>
                      <p class="said">{{ request.text }}</p>
                      @if (request.status === 'OPEN') {
                        <app-field
                          [label]="words.note"
                          [error]="closing() === request.id ? closeError() : ''"
                        >
                          <textarea
                            appFieldControl
                            rows="2"
                            [attr.name]="'note-' + request.id"
                            [attr.maxlength]="noteLimit"
                            [value]="noteOf(request.id)"
                            (input)="setNote(request.id, valueOf($event))"
                          ></textarea>
                        </app-field>
                        <div class="acts">
                          @for (outcome of outcomes; track outcome) {
                            <button
                              type="button"
                              class="btn secondary sm"
                              [disabled]="busy()"
                              (click)="close(request, outcome)"
                            >
                              {{ outcomeWord(outcome) }}
                            </button>
                          }
                        </div>
                      } @else if (request.outcomeNote) {
                        <p class="reply">{{ request.outcomeNote }}</p>
                      }
                    </li>
                  }
                </ul>
              }
            </section>
          }
        } @else {
          <app-skeleton [card]="true" label="Loading" [lines]="5" />
        }
      </div>
    </div>
  `,
  styles: `
    .stack {
      display: grid;
      gap: var(--space-5);
      max-width: 46rem;
    }
    .facts {
      display: grid;
      gap: var(--space-4);
      margin: 0;
    }
    .facts > div {
      display: grid;
      grid-template-columns: minmax(8rem, 12rem) 1fr;
      gap: var(--space-3);
      align-items: baseline;
    }
    .facts dt {
      color: var(--ink-3);
      font: var(--type-small);
    }
    .facts dd {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
      margin: 0;
      overflow-wrap: anywhere;
    }
    .facts a,
    .check a {
      color: inherit;
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    .acts {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    .agree,
    .ask {
      display: grid;
      gap: var(--space-4);
    }
    .quiet {
      margin: 0;
      color: var(--ink-3);
    }
    // On a phone a fact is its name over its value, so a long value has the whole line.
    @media (max-width: 560px) {
      .facts > div {
        grid-template-columns: minmax(0, 1fr);
        gap: 0;
      }
      .facts dd > a {
        flex: 1 1 100%;
      }
    }
    .item {
      margin: 0 0 var(--space-3);
      font: var(--type-item);
    }
    .requests {
      display: grid;
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .requests li {
      display: grid;
      gap: var(--space-3);
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      margin: 0;
    }
    .state {
      color: var(--ink-2);
      font: var(--type-small);
    }
    .state.late {
      color: var(--coral-deep, var(--ink));
    }
    .said,
    .reply {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .reply {
      padding-left: var(--space-4);
      border-left: 2px solid var(--line, currentColor);
      color: var(--ink-2);
    }
    .field-error {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
    }
  `,
})
export class DataProtectionPage {
  private readonly api = inject(DataProtectionApi);
  private readonly session = inject(SessionService);

  protected readonly words = DATA_PROTECTION;
  protected readonly outcomes = OUTCOMES;
  protected readonly textLimit = DATA_REQUEST_TEXT_MAX;
  protected readonly noteLimit = DATA_REQUEST_NOTE_MAX;
  protected readonly monthsOf = months;
  protected readonly statusOf = requestStatus;
  protected readonly kindWord = (kind: DataRequestKind): string =>
    REQUEST_KIND[kind];
  protected readonly outcomeWord = (outcome: DataRequestOutcome): string =>
    OUTCOME_ACTION[outcome];

  protected readonly held = signal<DataProtection | null>(null);
  protected readonly failed = signal(false);
  protected readonly mine = signal<readonly DataRequest[]>([]);
  protected readonly all = signal<readonly DataRequestForAdmin[]>([]);
  protected readonly busy = signal(false);
  protected readonly notice = signal('');

  protected readonly asking = signal<DataRequestKind | null>(null);
  protected readonly text = signal('');
  protected readonly askError = signal('');

  protected readonly inSingapore = signal(false);
  protected readonly agreed = signal(false);

  private readonly notes = signal<Readonly<Record<string, string>>>({});
  protected readonly closing = signal<string | null>(null);
  protected readonly closeError = signal('');

  private readonly role = computed(() => this.session.person()?.role ?? null);
  protected readonly isSuperAdmin = computed(
    () => this.role() === 'SUPER_ADMIN',
  );
  protected readonly isAdmin = computed(
    () => this.role() === 'SUPER_ADMIN' || this.role() === 'HR_ADMIN',
  );

  constructor() {
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    void Promise.all([
      firstValueFrom(this.api.read()),
      firstValueFrom(this.api.myRequests()),
      this.isAdmin() ? firstValueFrom(this.api.requests()) : null,
    ]).then(
      ([held, mine, all]) => {
        this.held.set(held);
        this.mine.set(mine.items);
        this.all.set(all?.items ?? []);
      },
      () => this.failed.set(true),
    );
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLTextAreaElement).value;
  }

  protected noteOf(id: string): string {
    return this.notes()[id] ?? '';
  }

  protected setNote(id: string, note: string): void {
    this.notes.update((notes) => ({ ...notes, [id]: note }));
  }

  protected start(kind: DataRequestKind): void {
    this.asking.set(kind);
    this.text.set('');
    this.askError.set('');
    this.notice.set('');
  }

  /** Everything held about the reader here, saved as a file on the device. */
  protected async download(): Promise<void> {
    await this.run(async () => {
      const data = await firstValueFrom(this.api.myData());
      saveAsFile('my-data.json', JSON.stringify(data, null, 2));
    });
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    const kind = this.asking();
    const text = this.text().trim();
    if (!kind) {
      return;
    }
    if (text === '') {
      this.askError.set('Say what you are asking for');
      return;
    }
    await this.run(async () => {
      const made = await firstValueFrom(this.api.ask({ kind, text }));
      this.mine.update((mine) => [made, ...mine]);
      this.asking.set(null);
      if (this.isAdmin()) {
        this.all.set((await firstValueFrom(this.api.requests())).items);
      }
    });
  }

  protected async close(
    request: DataRequestForAdmin,
    outcome: DataRequestOutcome,
  ): Promise<void> {
    const note = this.noteOf(request.id).trim();
    this.closing.set(request.id);
    this.closeError.set('');
    if (outcome !== 'DONE' && note === '') {
      this.closeError.set('Say why, for the person who asked');
      return;
    }
    await this.run(async () => {
      const closed = await firstValueFrom(
        this.api.close(request.id, { outcome, ...(note ? { note } : {}) }),
      );
      this.all.update((all) =>
        all.map((each) => (each.id === closed.id ? closed : each)),
      );
      this.mine.set((await firstValueFrom(this.api.myRequests())).items);
    });
  }

  protected async accept(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.inSingapore() || !this.agreed()) {
      return;
    }
    await this.run(async () => {
      this.held.set(
        await firstValueFrom(
          this.api.acceptAgreement({
            inSingapore: true,
            terms: AGREEMENT_VERSIONS.terms,
            dpa: AGREEMENT_VERSIONS.dpa,
          }),
        ),
      );
    });
  }

  /** One act at a time; a refusal is said in its own words. */
  private async run(act: () => Promise<void>): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.notice.set('');
    try {
      await act();
    } catch (thrown) {
      this.notice.set(sentenceOf(thrown));
    } finally {
      this.busy.set(false);
    }
  }
}
