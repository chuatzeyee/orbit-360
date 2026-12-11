import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  PEOPLE_BULK_MAX,
  type UserRole,
} from '@orbit360/contract';
import { peopleList } from '@orbit360/engine';
import { firstValueFrom } from 'rxjs';
import { can } from '../../../core/backend/capabilities';
import {
  BusyDirective,
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  SegmentedComponent,
} from '../../../shared/ui';
import { PeopleApi } from '../../admin/users/people.api';
import { ROLE_WORD } from '../../admin/users/stand-ins';
import { SetupStore } from '../setup.store';
import { saidOf } from '../setup.words';
import type { WizardStep } from './wizard-step';

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A username from an address, for the backend that asks for one: its own letters, digits, stops and hyphens. */
export function usernameOf(email: string): string {
  const local = email.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return (local || 'person').slice(0, 40).padEnd(3, '0');
}

const count = (people: number): string =>
  people === 1 ? '1 person' : `${people} people`;

/**
 * The first people: one at a time by name and address, or several pasted as
 * lines. Each is added at once, so leaving the wizard loses nothing. With
 * nobody added there is nothing to carry on with and the step is passed over.
 */
@Component({
  selector: 'app-setup-people',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BusyDirective,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
    SegmentedComponent,
  ],
  template: `
    @if (several) {
      <app-segmented
        class="rise"
        label="How to add"
        [options]="ways"
        [value]="way()"
        (valueChange)="way.set($event === 'several' ? 'several' : 'one')"
      />
    }
    @if (way() === 'one') {
      <form class="one rise" novalidate (submit)="addOne($event)">
        <div class="pair">
          <app-field label="Name" [error]="errors().name ?? ''">
            <input
              appFieldControl
              name="person-name"
              autocomplete="off"
              [value]="name()"
              (input)="name.set(valueOf($event))"
            />
          </app-field>
          <app-field [label]="addressLabel" [error]="errors().email ?? ''">
            <input
              appFieldControl
              type="email"
              name="person-email"
              autocomplete="off"
              inputmode="email"
              autocapitalize="none"
              [value]="email()"
              (input)="email.set(valueOf($event))"
            />
          </app-field>
        </div>
        <div class="pair">
          <app-field label="Role">
            <select appFieldControl name="person-role" (change)="roleChosen($event)">
              @for (option of roles(); track option) {
                <option [value]="option" [selected]="option === role()">
                  {{ roleWord[option] }}
                </option>
              }
            </select>
          </app-field>
          <div class="add">
            <button type="submit" class="btn primary" [appBusy]="busy()">
              <app-icon name="person-add" [size]="18" />Add person
            </button>
          </div>
        </div>
      </form>
    } @else {
      <form class="one rise" novalidate (submit)="addSeveral($event)">
        <app-field label="One person a line" [hint]="pasteHint">
          <textarea
            appFieldControl
            name="people"
            rows="6"
            spellcheck="false"
            autocapitalize="none"
            placeholder="Ada Lim, ada@example.com"
            [value]="text()"
            (input)="typed($event)"
          ></textarea>
        </app-field>
        @for (problem of problems(); track $index) {
          <p class="said"><app-icon name="warning" [size]="16" />{{ problem }}</p>
        }
        <div>
          <button
            type="submit"
            class="btn primary"
            [disabled]="read() === 0 || problems().length > 0"
            [appBusy]="busy()"
          >
            <app-icon name="people" [size]="18" />Add {{ good() > 0 ? countOf(good()) : 'people' }}
          </button>
        </div>
      </form>
    }
    @if (said(); as said) {
      <p class="said" role="alert">
        <app-icon name="warning" [size]="16" />{{ said }}
      </p>
    }
    <div class="have rise" role="status" data-testid="setup-people-count">
      <span class="tick"><app-icon name="people" [size]="18" /></span>
      <span class="sum">
        <b>{{ have() }}</b>
        @if (added().length > 0) {
          <span class="names">{{ added().join(', ') }}</span>
        }
      </span>
    </div>
  `,
  styleUrl: './step.scss',
  styles: `
    .one {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-4);
    }
    .add {
      display: flex;
      align-items: flex-end;
    }
    .add .btn {
      width: 100%;
    }
    .sum {
      display: grid;
      gap: 2px;
      min-width: 0;
    }
    .names {
      min-width: 0;
      color: var(--ink-2);
      font: var(--type-small);
      overflow-wrap: anywhere;
    }
  `,
})
export class PeopleStepComponent implements WizardStep {
  private readonly api = inject(PeopleApi);
  private readonly store = inject(SetupStore);

  /** Pasting several is the platform's: the other backend adds one at a time. */
  protected readonly several = can('bulkPeople');
  protected readonly addressLabel = can('workspaces')
    ? 'Google address'
    : 'E-mail address';
  protected readonly pasteHint = 'Name, Google address';
  protected readonly ways = [
    { value: 'one', label: 'Add one', icon: 'person-add' },
    { value: 'several', label: 'Paste several', icon: 'people' },
  ] as const;
  protected readonly roleWord = ROLE_WORD;
  protected readonly countOf = count;

  protected readonly way = signal<'one' | 'several'>('one');
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly role = signal<UserRole>('STAFF');
  protected readonly roles = signal<readonly UserRole[]>(['STAFF']);
  protected readonly text = signal('');
  protected readonly errors = signal<{ name?: string; email?: string }>({});
  protected readonly said = signal('');
  /** The names added here, newest last. */
  protected readonly added = signal<readonly string[]>([]);
  readonly busy = signal(false);

  private readonly parsed = computed(() =>
    peopleList.parsePeopleList(this.text()),
  );
  protected readonly read = computed(() => this.parsed().people.length);
  /** The lines with nothing to correct: what the button says it will add. */
  protected readonly good = computed(() => {
    const refused = new Set(this.parsed().problems.map((problem) => problem.row));
    return this.read() - [...refused].filter((row) => row >= 0 && row < this.read()).length;
  });
  /** The first three things to correct in the pasted list. */
  protected readonly problems = computed(() =>
    this.parsed()
      .problems.slice(0, 3)
      .map((problem) => {
        const line = this.parsed().people[problem.row]?.line;
        return line ? `Line ${line}: ${problem.message}` : problem.message;
      }),
  );

  protected readonly have = computed(() => {
    const people = this.store.facts().people;
    return people === null ? '' : count(people);
  });
  readonly ready = computed(() => (this.store.facts().people ?? 0) > 1);

  constructor() {
    void firstValueFrom(this.api.overview()).then(
      (overview) => {
        this.store.note({ people: overview.totalCount });
        if (overview.creatableRoles.length > 0) {
          // Least privileged first: the first person added is most often a member of staff.
          this.roles.set([...overview.creatableRoles].reverse());
        }
      },
      () => undefined,
    );
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected roleChosen(event: Event): void {
    const chosen = (event.target as HTMLSelectElement).value;
    const role = this.roles().find((each) => each === chosen);
    if (role) {
      this.role.set(role);
    }
  }

  protected typed(event: Event): void {
    this.text.set((event.target as HTMLTextAreaElement).value);
    this.said.set('');
  }

  protected async addOne(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    const displayName = this.name().trim();
    const email = this.email().trim();
    const errors = {
      ...(displayName === '' ? { name: 'Enter a name' } : {}),
      ...(EMAIL_SHAPE.test(email) ? {} : { email: 'Enter an e-mail address' }),
    };
    this.errors.set(errors);
    this.said.set('');
    if (Object.keys(errors).length > 0) {
      return;
    }
    this.busy.set(true);
    try {
      await firstValueFrom(
        this.api.create({
          username: can('workspaces') ? '' : usernameOf(email),
          displayName,
          email,
          role: this.role(),
        }),
      );
      this.took([displayName]);
      this.name.set('');
      this.email.set('');
    } catch (error) {
      this.said.set(saidOf(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async addSeveral(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy() || this.read() === 0 || this.problems().length > 0) {
      return;
    }
    const people = peopleList
      .bulkPeopleOf(this.parsed().people)
      .slice(0, PEOPLE_BULK_MAX);
    this.busy.set(true);
    this.said.set('');
    try {
      const { added } = await firstValueFrom(this.api.addSeveral({ people }));
      this.took(added.map((person) => person.displayName));
      this.text.set('');
    } catch (error) {
      this.said.set(saidOf(error));
    } finally {
      this.busy.set(false);
    }
  }

  private took(names: readonly string[]): void {
    this.added.update((added) => [...added, ...names]);
    this.store.note({
      people: (this.store.facts().people ?? 1) + names.length,
    });
  }

  /** Everybody is added as they are entered: there is nothing left to save. */
  carryOn(): Promise<boolean> {
    return Promise.resolve(true);
  }
}
