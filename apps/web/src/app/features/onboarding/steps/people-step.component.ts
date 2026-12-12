import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  ORG_UNIT_CODE_MAX_LENGTH,
  ORG_UNIT_NAME_MAX_LENGTH,
  PEOPLE_BULK_MAX,
  type OrgLevelId,
  type OrgUnitId,
  type OrgUnitPlace,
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
  initials,
} from '../../../shared/ui';
import { SiteSettingsStore } from '../../../core/site/site-settings.store';
import { OrganisationApi } from '../../admin/organisation/organisation.api';
import { PeopleApi } from '../../admin/users/people.api';
import { pathWord } from '../../admin/users/person-org';
import { ROLE_WORD } from '../../admin/users/stand-ins';
import { NO_STAGE, onceDrawn, SETUP_STAGE } from '../motion/setup-stage';
import { SETUP_HUES } from '../setup-ring.component';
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

/** The seats the drawing has: six on the inner orbit, ten on the outer. */
const INNER = 6;
const OUTER = 10;

interface Seat {
  /** Which person of the organisation, counted from the first after the founder. */
  readonly id: number;
  /** The initials of somebody added here; empty for somebody who was there already. */
  readonly letters: string;
  readonly hue: string;
  /** Where the seat is, as shares of the drawing. */
  readonly x: number;
  readonly y: number;
}

/** Where a seat is: the inner orbit fills first, clockwise from the top, then the outer. */
function seatAt(slot: number): { readonly x: number; readonly y: number } {
  const inner = slot < INNER;
  const turn = inner
    ? (slot / INNER) * 360 - 90
    : ((slot - INNER) / OUTER) * 360 - 72;
  const reach = inner ? 34 : 48;
  const angle = (turn * Math.PI) / 180;
  return {
    x: 50 + reach * Math.cos(angle),
    y: 50 + reach * Math.sin(angle),
  };
}

/** Something that can be made where a person is placed: a new entry of a level, under an entry above. */
interface Maker {
  readonly value: string;
  /** "New Team in Sales". */
  readonly label: string;
  readonly levelId: OrgLevelId;
  readonly parentId: OrgUnitId | null;
}

/** A code from a name, for an entry made in passing: its initials, or its first letters, made unique. */
export function codeOf(name: string, taken: readonly string[]): string {
  const words = name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  const base = (
    words.length > 1 ? words.map((word) => word[0]).join('') : (words[0] ?? 'UNIT').slice(0, 4)
  )
    .toUpperCase()
    .slice(0, ORG_UNIT_CODE_MAX_LENGTH - 3);
  const used = new Set(taken.map((code) => code.toUpperCase()));
  let code = base;
  for (let n = 2; used.has(code); n += 1) {
    code = `${base}${n}`;
  }
  return code;
}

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
    <div class="vis fly keep">
      <div class="po">
        <div class="orbit" aria-hidden="true">
          <i class="line l1" data-in="arc"></i>
          <i class="line l2" data-in="arc" data-o="1"></i>
          <span class="hub" data-in="node" data-o="2">{{ letters() }}</span>
          <span #seatBox class="seats" data-in="nodes" data-o="3">
            @for (seat of seats(); track seat.id) {
              <span
                class="seat"
                [class]="'h-' + seat.hue"
                [class.who]="seat.letters !== ''"
                [attr.data-seat]="seat.id"
                [style.left.%]="seat.x"
                [style.top.%]="seat.y"
                ><i>{{ seat.letters }}</i></span
              >
            }
          </span>
        </div>
        <div class="sum" role="status" data-testid="setup-people-count" data-in="rise" data-o="2">
          <b>{{ have() }}</b>
          @if (added().length > 0) {
            <span class="names">{{ added().join(', ') }}</span>
          }
        </div>
      </div>
    </div>
    <div class="fields">
      @if (several) {
        <app-segmented
          data-in="rise"
          data-o="2"
          label="How to add"
          [options]="ways"
          [value]="way()"
          (valueChange)="way.set($event === 'several' ? 'several' : 'one')"
        />
      }
      @if (way() === 'one') {
        <form class="one" novalidate data-in="rise" data-o="3" (submit)="addOne($event)">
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
            @if (levels().length > 0) {
              <app-field [label]="structure().place()">
                <select appFieldControl name="person-unit" (change)="unitChosen($event)">
                  <option value="" [selected]="unitId() === null && making() === null">None</option>
                  @for (option of units(); track option.id) {
                    <option [value]="option.id" [selected]="option.id === unitId()">
                      {{ option.label }}
                    </option>
                  }
                  @for (maker of makers(); track maker.value) {
                    <option [value]="maker.value" [selected]="making()?.value === maker.value">
                      {{ maker.label }}
                    </option>
                  }
                </select>
              </app-field>
            }
          </div>
          @if (making(); as making) {
            <div class="make">
              <app-field [label]="making.label" [error]="errors().unit ?? ''">
                <input
                  appFieldControl
                  name="unit-name"
                  autocomplete="off"
                  [attr.maxlength]="unitNameMax"
                  [value]="unitName()"
                  (input)="unitName.set(valueOf($event))"
                  (keydown.enter)="$event.preventDefault(); makeUnit()"
                />
              </app-field>
              <button type="button" class="btn secondary" [disabled]="busy()" (click)="makeUnit()">
                <app-icon name="add" [size]="18" />Add
              </button>
            </div>
          }
          <button #adder type="submit" class="btn primary add" [appBusy]="busy()">
            <app-icon name="person-add" [size]="18" />Add person
          </button>
        </form>
      } @else {
        <form class="one" novalidate data-in="rise" data-o="3" (submit)="addSeveral($event)">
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
          <button
            #adder
            type="submit"
            class="btn primary add"
            [disabled]="read() === 0 || problems().length > 0"
            [appBusy]="busy()"
          >
            <app-icon name="people" [size]="18" />Add {{ good() > 0 ? countOf(good()) : 'people' }}
          </button>
        </form>
      }
      @if (said(); as said) {
        <p class="said" role="alert">
          <app-icon name="warning" [size]="16" />{{ said }}
        </p>
      }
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
      justify-self: start;
      min-width: min(100%, 220px);
    }
    .make {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: end;
      gap: var(--space-3);
    }
    .make .btn {
      width: auto;
    }
    /* The people of the organisation, seated round its mark. */
    .po {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--space-5);
      width: 100%;
      padding: var(--space-3) var(--space-5);
    }
    .orbit {
      --size: 116px;
      position: relative;
      width: var(--size);
      height: var(--size);
    }
    .line {
      position: absolute;
      inset: 16%;
      border: 1.5px solid var(--hue);
      border-radius: 50%;
      opacity: 0.45;
    }
    .line.l2 {
      inset: 2%;
      opacity: 0.28;
    }
    .hub {
      position: absolute;
      left: 50%;
      top: 50%;
      display: grid;
      place-items: center;
      width: 26%;
      height: 26%;
      margin: -13% 0 0 -13%;
      border-radius: 50%;
      background: var(--hue-deep);
      color: var(--paper-raised);
      font: 600 0.6875rem/1 var(--font-body);
      letter-spacing: 0.02em;
    }
    .seats {
      position: absolute;
      inset: 0;
    }
    .seat {
      position: absolute;
      width: 0;
      height: 0;
    }
    .seat i {
      position: absolute;
      left: -5px;
      top: -5px;
      display: grid;
      place-items: center;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--hue);
      box-shadow: 0 0 0 2px var(--paper-raised);
      color: var(--paper-raised);
      font: 600 0.625rem/1 var(--font-body);
      font-style: normal;
    }
    .seat.who i {
      left: -11px;
      top: -11px;
      width: 22px;
      height: 22px;
      background: var(--hue-deep);
      font-size: 0.5625rem;
    }
    .sum {
      display: grid;
      gap: 2px;
      min-width: 0;
      color: var(--ink);
    }
    .sum b {
      font: var(--type-title);
      color: var(--display);
      font-variant-numeric: lining-nums;
    }
    .names {
      min-width: 0;
      color: var(--ink-2);
      font: var(--type-small);
      overflow-wrap: anywhere;
    }
    /* On a phone the orbit stays in sight above the form: a person added is seen to take a seat. */
    @media (max-width: 900px) {
      .po {
        padding: var(--space-2) var(--space-4);
        gap: var(--space-4);
      }
      .orbit {
        --size: 88px;
      }
      .names {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        overflow: hidden;
      }
      .seat.who i {
        left: -9px;
        top: -9px;
        width: 18px;
        height: 18px;
        font-size: 0.5rem;
      }
    }
    @media (min-width: 901px) {
      .po {
        grid-template-columns: minmax(0, 1fr);
        justify-items: center;
        gap: var(--space-7);
        padding: var(--space-8) var(--space-6);
        text-align: center;
      }
      .orbit {
        --size: min(280px, 100%);
        aspect-ratio: 1;
        height: auto;
      }
      .hub {
        font-size: 1.125rem;
      }
      .seat i {
        left: -7px;
        top: -7px;
        width: 14px;
        height: 14px;
      }
      .seat.who i {
        left: -18px;
        top: -18px;
        width: 36px;
        height: 36px;
        font-size: 0.8125rem;
      }
    }
  `,
})
export class PeopleStepComponent implements WizardStep {
  private readonly api = inject(PeopleApi);
  private readonly organisation = inject(OrganisationApi);
  private readonly store = inject(SetupStore);
  private readonly site = inject(SiteSettingsStore);
  private readonly stage = inject(SETUP_STAGE, { optional: true }) ?? NO_STAGE;
  private readonly injector = inject(Injector);
  private readonly seatsEl = viewChild<ElementRef<HTMLElement>>('seatBox');
  private readonly adder = viewChild<ElementRef<HTMLElement>>('adder');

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
  /** The organisation's own words for its levels. */
  protected readonly structure = this.site.words;
  protected readonly levels = computed(
    () => this.site.settings()?.structure?.levels ?? [],
  );
  protected readonly unitNameMax = ORG_UNIT_NAME_MAX_LENGTH;
  protected readonly letters = computed(() =>
    initials(this.site.settings()?.companyName ?? ''),
  );
  /** The active entries of the organisation list, each by its path: offered where there are any. */
  private readonly allUnits = signal<readonly OrgUnitPlace[]>([]);
  protected readonly units = computed(() =>
    this.allUnits()
      .filter(({ isActive }) => isActive)
      .map((unit) => ({ id: unit.id, label: pathWord(unit, this.allUnits()) })),
  );
  protected readonly unitId = signal<OrgUnitId | null>(null);
  /** What can be made new: an entry of the top level, and one of each level below under each entry above it. */
  protected readonly makers = computed((): readonly Maker[] => {
    const levels = this.levels();
    const active = this.allUnits().filter(({ isActive }) => isActive);
    return levels.flatMap((level, at): readonly Maker[] =>
      at === 0
        ? [
            {
              value: `new:${level.id}:`,
              label: `New ${level.singular}`,
              levelId: level.id,
              parentId: null,
            },
          ]
        : active
            .filter(({ levelId }) => levelId === levels[at - 1].id)
            .map((parent) => ({
              value: `new:${level.id}:${parent.id}`,
              label: `New ${level.singular} in ${parent.name}`,
              levelId: level.id,
              parentId: parent.id,
            })),
    );
  });
  /** The new entry being named, where one was chosen. */
  protected readonly making = signal<Maker | null>(null);
  protected readonly unitName = signal('');
  protected readonly roles = signal<readonly UserRole[]>(['STAFF']);
  protected readonly text = signal('');
  protected readonly errors = signal<{
    name?: string;
    email?: string;
    unit?: string;
  }>({});
  protected readonly said = signal('');
  /** The names added here, newest last. */
  protected readonly added = signal<readonly string[]>([]);
  readonly busy = signal(false);

  /** The people drawn round the mark: everybody but the founder, the newest always among them. */
  protected readonly seats = computed((): readonly Seat[] => {
    const added = this.added();
    const others = Math.max((this.store.facts().people ?? 1) - 1, added.length);
    const all = INNER + OUTER;
    const first = Math.max(0, others - all);
    return Array.from({ length: others - first }, (_, at): Seat => {
      const id = first + at;
      const name = added[id - (others - added.length)];
      return {
        id,
        letters: name === undefined ? '' : initials(name),
        hue: SETUP_HUES[id % SETUP_HUES.length],
        ...seatAt(id % all),
      };
    });
  });

  private readonly parsed = computed(() =>
    peopleList.parsePeopleList(this.text(), {
      units: this.allUnits(),
      levelWords: this.structure().levels.map(({ singular }) => singular),
    }),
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
        this.allUnits.set(overview.units);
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

  protected unitChosen(event: Event): void {
    const chosen = (event.target as HTMLSelectElement).value;
    this.unitId.set(this.units().find(({ id }) => id === chosen)?.id ?? null);
    this.making.set(this.makers().find(({ value }) => value === chosen) ?? null);
    this.unitName.set('');
    this.errors.update(({ unit: _unit, ...rest }) => rest);
  }

  /** Makes the entry being named, and places the next person in it. True when there is nothing left to make. */
  protected async makeUnit(): Promise<boolean> {
    const making = this.making();
    if (!making) {
      return true;
    }
    const name = this.unitName().trim();
    if (name === '') {
      this.errors.update((errors) => ({ ...errors, unit: 'Enter a name' }));
      return false;
    }
    if (this.busy()) {
      return false;
    }
    this.busy.set(true);
    this.said.set('');
    try {
      const unit = await firstValueFrom(
        this.organisation.add({
          levelId: making.levelId,
          parentId: making.parentId,
          name,
          code: codeOf(
            name,
            this.allUnits().map(({ code }) => code),
          ),
        }),
      );
      this.allUnits.update((units) => [...units, unit]);
      this.unitId.set(unit.id);
      this.making.set(null);
      this.unitName.set('');
      this.errors.update(({ unit: _unit, ...rest }) => rest);
      return true;
    } catch (error) {
      this.said.set(saidOf(error));
      return false;
    } finally {
      this.busy.set(false);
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
    // An entry named and not yet made is made first: the person is placed in it.
    if (!(await this.makeUnit())) {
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
          ...(this.unitId() === null ? {} : { unitId: this.unitId() }),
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
    const from = this.adder()?.nativeElement.getBoundingClientRect() ?? null;
    const seated = new Set(this.seats().map(({ id }) => id));
    this.added.update((added) => [...added, ...names]);
    this.store.note({
      people: (this.store.facts().people ?? 1) + names.length,
    });
    // Each person added leaves the button for a seat on the orbit, and lands there.
    onceDrawn(this.injector, () => {
        const seats = Array.from(
          this.seatsEl()?.nativeElement.querySelectorAll<HTMLElement>('.seat') ?? [],
        ).filter((seat) => !seated.has(Number(seat.dataset['seat'])));
        const at = seats.map((seat) => seat.getBoundingClientRect());
        seats.forEach((seat, n) => {
          if (from) {
            this.stage.slide(
              seat,
              from.left + from.width / 2 - at[n].left,
              from.top + from.height / 2 - at[n].top,
            );
          }
          this.stage.play(seat.firstElementChild, 'seat');
        });
      });
  }

  /** Everybody is added as they are entered: there is nothing left to save. */
  carryOn(): Promise<boolean> {
    return Promise.resolve(true);
  }
}
