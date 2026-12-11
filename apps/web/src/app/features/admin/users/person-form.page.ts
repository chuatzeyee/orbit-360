import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  type OrgUnit,
  type OrgUnitId,
  type PersonDetail,
  type UpdatePersonRequest,
  type UserId,
  type UserRole,
  isId,
} from '@orbit360/contract';
import { map } from 'rxjs';
import { can } from '../../../core/backend/capabilities';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { ToastService } from '../../../shared/services/toast.service';
import {
  BreadcrumbsComponent,
  BusyDirective,
  EmptyStateComponent,
  ErrorSummaryComponent,
  FIELD,
  type FieldError,
  FieldComponent,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SkeletonComponent,
  uniqueName,
  type Crumb,
  type IconName,
} from '../../../shared/ui';
import {
  PersonPickerComponent,
  type PersonSearch,
  type PickablePerson,
} from '../../../shared/ui/people/person-picker.component';
import { OrganisationApi } from '../organisation/organisation.api';
import { ManagerChangeDialogComponent } from './manager-change-dialog.component';
import { PeopleApi } from './people.api';
import { type Notice, type PersonField, explain } from './people-messages';
import { FORM, LIST, PERSON } from './people-words';
import {
  EMPTY_ENTRY,
  type PersonEntry,
  createRequestOf,
  entryOf,
  missingOf,
  updateRequestOf,
} from './person-form.model';
import { PersonStore } from './person.store';
import {
  type HeldPlace,
  type Place,
  choose as chooseLevel,
  placeChoices,
} from './person-org';
import { ROLE_WORD } from './stand-ins';
import {
  type IssuedPassword,
  TemporaryPasswordDialogComponent,
} from './temporary-password-dialog.component';

/** The order in which the fields stand, and in which the error summary lists them. */
const FIELD_ORDER: readonly PersonField[] = [
  'username',
  'displayName',
  'email',
  'jobTitle',
  'divisionId',
  'branchId',
  'unitId',
  'managerId',
  'role',
];

/** Nothing held: the place of a person being added. */
const NOTHING_HELD: HeldPlace = {
  division: null,
  branch: null,
  unit: null,
};

/** The text fields a person types into. */
type TextField = 'username' | 'displayName' | 'email' | 'jobTitle';

/** The text fields that both modes of the form hold, in their order. */
const TEXT_FIELDS: readonly {
  readonly field: Exclude<TextField, 'username'>;
  readonly label: string;
  readonly icon: IconName;
  readonly hint: string;
  readonly required: boolean;
  readonly type: 'text' | 'email';
}[] = [
  {
    field: 'displayName',
    icon: 'title',
    label: PERSON.displayName,
    hint: FORM.displayNameHint,
    required: true,
    type: 'text',
  },
  {
    field: 'email',
    icon: 'email',
    label: PERSON.email,
    // On the platform a person signs in with Google, and is found by this address.
    hint: can('workspaces')
      ? 'The Google address this person signs in with'
      : '',
    required: true,
    type: 'email',
  },
  {
    field: 'jobTitle',
    icon: 'job-title',
    label: PERSON.jobTitle,
    hint: '',
    required: false,
    type: 'text',
  },
];

/**
 * Adding a person, and editing a person's details and manager: one form, in the mode
 * its address gives. It holds the facts of
 * the rule and no others, the place in the organisation as three cascading choices. What is typed is kept apart from the request and is never lost
 * to a refusal; a change is shown as made only once the server has confirmed it. A new
 * person's temporary password is one signal of this page, shown once in its dialog and
 * discarded when that is closed. A change of manager is sent only after the dialog
 * that says who may then read the person's released reports.
 */
@Component({
  selector: 'app-person-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    FIELD,
    BreadcrumbsComponent,
    BusyDirective,
    EmptyStateComponent,
    ErrorSummaryComponent,
    IconComponent,
    IllustrationComponent,
    SkeletonComponent,
    ManagerChangeDialogComponent,
    PersonPickerComponent,
    TemporaryPasswordDialogComponent,
  ],
  templateUrl: './person-form.page.html',
  styleUrl: './person-form.page.scss',
})
export class PersonFormPage {
  /** Whether a person is being added or edited: the route says which. */
  readonly mode = input.required<'create' | 'edit'>();
  /** The person being edited, from the address. */
  readonly userId = input<string>();

  private readonly api = inject(PeopleApi);
  private readonly organisation = inject(OrganisationApi);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly saveButton =
    viewChild<ElementRef<HTMLButtonElement>>('saveButton');
  /** Shared with the person's page; there is none on the route that adds a person. */
  private readonly store = inject(PersonStore, { optional: true });

  private readonly usernameField = viewChild<FieldComponent>('usernameField');
  /** Whether adding a person asks for a username: not on the platform, where it is made from the address. */
  protected readonly usernameAsked = !can('workspaces');
  private readonly textFieldRefs = viewChildren<FieldComponent>('textField');
  private readonly roleField = viewChild<FieldComponent>('roleField');
  private readonly divisionField = viewChild<FieldComponent>('divisionField');
  private readonly branchField =
    viewChild<FieldComponent>('branchField');
  private readonly unitField = viewChild<FieldComponent>('unitField');
  private readonly managerPicker = viewChild(PersonPickerComponent, {
    read: ElementRef<HTMLElement>,
  });

  protected readonly words = FORM;
  protected readonly personWords = PERSON;
  protected readonly textFields = TEXT_FIELDS;
  protected readonly people = LIST.title;
  protected readonly roleWord = ROLE_WORD;
  protected readonly detailsId = uniqueName('form-details');
  protected readonly lineId = uniqueName('form-line');
  protected readonly orgId = uniqueName('form-org');
  protected readonly accountId = uniqueName('form-account');

  /** What was entered. It is kept through every refusal, and through the end of a session. */
  protected readonly entry = signal<PersonEntry>(EMPTY_ENTRY);
  protected readonly errors = signal<Partial<Record<PersonField, string>>>({});
  protected readonly notice = signal<Notice | null>(null);
  protected readonly said = signal('');
  protected readonly busy = signal(false);
  /** The dialog that asks before a change of manager is open. */
  protected readonly confirming = signal(false);
  /** Someone else changed the person while the form was open: the values now recorded are shown. */
  private readonly changedElsewhere = signal(false);
  /** The new person's temporary password, while it is on show. It is here and nowhere else. */
  protected readonly issued = signal<IssuedPassword | null>(null);
  /** The roles the reader may give; null until read, 'FAILED' where they could not be. */
  private readonly offered = signal<readonly UserRole[] | 'FAILED' | null>(
    null,
  );
  private readonly rolesError = signal<unknown>(null);
  /** The organisation list; null until read, 'FAILED' where it could not be. */
  private readonly orgUnits = signal<readonly OrgUnit[] | 'FAILED' | null>(
    null,
  );
  /** The copy of the person the form was filled from: a later read does not overwrite what was typed. */
  private readonly origin = signal<PersonDetail | null>(null);
  private created: PersonDetail | null = null;

  protected readonly creating = computed(() => this.mode() === 'create');
  protected readonly person = computed(() =>
    this.creating() ? null : (this.store?.person() ?? null),
  );
  protected readonly roles = computed(() => {
    const offered = this.offered();
    return offered === null || offered === 'FAILED' ? [] : offered;
  });

  /** The organisation list could not be read: only the recorded place is offered. */
  protected readonly orgFailed = computed(() => this.orgUnits() === 'FAILED');
  /**
   * The three choices of the place: active entries under the level chosen
   * above, and the person's own retired ones, marked.
   */
  protected readonly choices = computed(() => {
    const units = this.orgUnits();
    const person = this.person();
    return placeChoices(
      Array.isArray(units) ? units : [],
      this.entry().place,
      person ?? NOTHING_HELD,
    );
  });

  protected readonly view = computed(() => {
    if (this.creating()) {
      const offered = this.offered();
      if (offered === null) return 'LOADING';
      return offered === 'FAILED' ? 'FAILED' : 'FORM';
    }
    const state = this.store?.state();
    if (!state || state.kind === 'LOADING') return 'LOADING';
    if (state.kind !== 'CONTENT') return state.kind;
    return state.person.allowedActions.canChangeDetails
      ? 'FORM'
      : 'NOT_ALLOWED';
  });
  protected readonly title = computed(() =>
    this.creating() ? FORM.addTitle : FORM.editTitle,
  );
  protected readonly lede = computed(() => {
    if (this.creating()) {
      return FORM.addLede;
    }
    const person = this.person();
    return person ? FORM.editLede : '';
  });
  /** From the area down to the form. */
  protected readonly crumbs = computed<readonly Crumb[]>(() => {
    const person = this.person();
    return [
      { label: LIST.title, link: '/admin/users', icon: 'people' },
      ...(person
        ? [{ label: person.displayName, link: ['/admin/users', person.id] }]
        : []),
      { label: this.title() },
    ];
  });
  protected readonly back = computed(() =>
    this.creating() ? ['/admin/users'] : ['/admin/users', this.userId() ?? ''],
  );
  protected readonly loadFailure = computed(() => {
    const state = this.store?.state();
    if (this.creating()) {
      return explain(this.rolesError(), FORM.rolesFailed).notice;
    }
    return state?.kind === 'FAILED'
      ? explain(state.error, PERSON.failed).notice
      : null;
  });

  /** Each field at fault, as a link to it, in the order of the form. */
  protected readonly summary = computed<readonly FieldError[]>(() => {
    const errors = this.errors();
    return FIELD_ORDER.flatMap((field) => {
      const message = errors[field];
      // The control is looked for only once there is something to say about it: by
      // then the form is drawn, and the picker's search field has its identifier.
      const fieldId = message ? this.controlId(field) : undefined;
      return message && fieldId ? [{ fieldId, message }] : [];
    });
  });

  constructor() {
    effect(() => {
      const mode = this.mode();
      const userId = this.userId();
      untracked(() => (mode === 'create' ? this.read() : this.open(userId)));
    });
    this.readOrganisation();
    // The form opens on the person as the server sent them. A later read of the same
    // person, after someone else changed them, leaves what was typed as it is.
    effect(() => {
      const person = this.person();
      if (person && person.id !== untracked(this.origin)?.id) {
        untracked(() => {
          this.origin.set(person);
          this.entry.set(entryOf(person));
        });
      }
    });
  }

  /** The identifier of a field's control, where the field is drawn. */
  private controlId(field: PersonField): string | undefined {
    switch (field) {
      case 'username':
        return this.usernameField()?.id;
      case 'role':
        return this.roleField()?.id;
      case 'divisionId':
        return this.divisionField()?.id;
      case 'branchId':
        return this.branchField()?.id;
      case 'unitId':
        return this.unitField()?.id;
      case 'managerId':
        return this.managerPicker()?.nativeElement.querySelector('input')?.id;
      default:
        return this.textFieldRefs()[
          TEXT_FIELDS.findIndex((text) => text.field === field)
        ]?.id;
    }
  }

  /** Reads what the form needs before it can be shown; also "Try again". */
  protected read(): void {
    if (!this.creating()) {
      this.store?.reload();
      return;
    }
    this.offered.set(null);
    this.api.overview().subscribe({
      next: ({ creatableRoles }) => this.offered.set(creatableRoles),
      error: (error: unknown) => {
        this.rolesError.set(error);
        this.offered.set('FAILED');
      },
    });
  }

  /** The organisation list, for the three choices of the place. A failure leaves the recorded place to keep. */
  private readOrganisation(): void {
    this.organisation.list().subscribe({
      next: ({ items }) => this.orgUnits.set(items),
      error: () => this.orgUnits.set('FAILED'),
    });
  }

  private open(userId: string | undefined): void {
    if (userId !== undefined) {
      this.store?.open(userId);
    }
  }

  protected typed(field: TextField, event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.entry.update((entry) => ({ ...entry, [field]: value }));
  }

  /** The picker holds a list; a person has one manager at most, so the last chosen is the one. */
  protected readonly chosenManager = computed(() => {
    const manager = this.entry().manager;
    return manager ? [manager] : [];
  });

  /**
   * The manager field's search: the route, among active people only, ten at most. The person is not offered as their own manager.
   */
  protected readonly findManager: PersonSearch = (text) =>
    this.api.list({ search: text, status: 'ACTIVE', pageSize: 10 }).pipe(
      map(({ items, total }) => {
        const others = items.filter(({ id }) => id !== this.person()?.id);
        return { items: others, total: total - (items.length - others.length) };
      }),
    );

  protected choose(chosen: readonly PickablePerson[]): void {
    const picked = chosen.at(-1);
    const manager =
      picked && isId<UserId>(picked.id) ? { ...picked, id: picked.id } : null;
    this.entry.update((entry) => ({ ...entry, manager }));
  }

  /** A level of the place chosen; the levels below it are cleared. */
  protected choosePlace(level: keyof Place, value: string): void {
    const offered = [
      ...this.choices().divisions,
      ...this.choices().branches,
      ...this.choices().units,
    ];
    const id: OrgUnitId | null =
      offered.find((choice) => choice.id === value)?.id ?? null;
    this.entry.update((entry) => ({
      ...entry,
      place: chooseLevel(entry.place, level, id),
    }));
  }

  protected chooseRole(value: string): void {
    const role = this.roles().find((offered) => offered === value) ?? '';
    this.entry.update((entry) => ({ ...entry, role }));
  }

  /** "Now recorded: …" beside a field that someone else has changed since the form was filled. */
  protected recorded(field: Exclude<TextField, 'username'>): string {
    const [now, then] = [this.person(), this.origin()];
    return now && then && this.changedElsewhere() && now[field] !== then[field]
      ? FORM.nowRecorded(now[field])
      : '';
  }

  protected readonly recordedManager = computed(() => {
    const [now, then] = [this.person(), this.origin()];
    return now &&
      then &&
      this.changedElsewhere() &&
      now.manager?.id !== then.manager?.id
      ? FORM.nowRecorded(now.manager?.displayName ?? null)
      : '';
  });

  protected save(): void {
    if (this.busy()) {
      return;
    }
    const entry = this.entry();
    const missing = missingOf(entry, this.mode(), this.usernameAsked);
    this.notice.set(null);
    this.said.set('');
    this.errors.set(missing);
    if (Object.keys(missing).length > 0) {
      return;
    }
    if (this.creating()) {
      this.create(entry);
      return;
    }
    const request = this.changes();
    if (!request) {
      this.said.set(FORM.nothingChanged);
    } else if ('managerId' in request) {
      // A change of manager changes who may read the person's released reports: asked first.
      this.confirming.set(true);
    } else {
      this.send(request);
    }
  }

  /** The dialog that asked is taken away, and focus returns to the button that opened it. */
  protected stopConfirming(): void {
    this.confirming.set(false);
    afterNextRender(() => this.saveButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  /**
   * The dialog was confirmed: it goes, and the change of manager is sent with whatever
   * else differs. It goes first so that a refusal is said in the form, where it can be
   * put right, and so that nothing stands in the way of the dialog if the session has
   * ended.
   */
  protected update(): void {
    const request = this.changes();
    this.stopConfirming();
    if (request && !this.busy()) {
      this.send(request);
    }
  }

  /** The administrator has passed the temporary password on: it is discarded, and the new person is shown. */
  protected passedOn(): void {
    this.issued.set(null);
    if (this.created) {
      void this.router.navigate(['/admin/users', this.created.id]);
    }
  }

  private changes(): UpdatePersonRequest | null {
    const person = this.person();
    return person ? updateRequestOf(this.entry(), person) : null;
  }

  private create(entry: PersonEntry): void {
    this.busy.set(true);
    this.api.create(createRequestOf(entry)).subscribe({
      next: ({ person, temporaryPassword }) => {
        this.busy.set(false);
        this.created = person;
        if (!temporaryPassword) {
          // Where there are no passwords nothing was issued, so there
          // is nothing to show, and the new person's page is shown at once.
          this.toasts.confirm(FORM.added);
          void this.router.navigate(['/admin/users', person.id]);
          return;
        }
        this.issued.set({
          displayName: person.displayName,
          username: person.username,
          temporaryPassword,
        });
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.refused(error, FORM.addFailed);
        if (error instanceof NoAnswer) {
          // The server may have acted, and nobody has seen the password.
          this.notice.set(FORM.addUnknown);
        }
      },
    });
  }

  private send(request: UpdatePersonRequest): void {
    const person = this.person();
    if (!person) {
      return;
    }
    this.busy.set(true);
    this.api.update(person.id, request).subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.store?.apply(saved);
        this.toasts.confirm(FORM.saved);
        void this.router.navigate(['/admin/users', saved.id]);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.refused(error, FORM.saveFailed);
        if (error instanceof ApiFailure && rereadAfter(error)) {
          this.changedElsewhere.set(error.code === 'PERSON_CHANGED');
          this.store?.reload();
        }
      },
    });
  }

  /** A refusal in the form's words: beside each field at fault, or in the alert at its head. */
  private refused(error: unknown, general: string): void {
    const { fields, notice } = explain(error, general);
    this.errors.set(fields);
    this.notice.set(notice);
  }
}

/** The person is read again after a stale save, and after a refusal under an account rule. */
function rereadAfter({ code }: ApiFailure): boolean {
  return (
    code === 'PERSON_CHANGED' ||
    code === 'ACCOUNT_NOT_MANAGEABLE' ||
    code === 'LAST_SUPER_ADMIN'
  );
}
