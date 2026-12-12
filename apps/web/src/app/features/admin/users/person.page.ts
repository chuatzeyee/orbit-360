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
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import type {
  DirectoryPersonRef,
  OrgLevel,
  OrgUnitRef,
  PersonDetail,
} from '@orbit360/contract';
import { SiteSettingsStore } from '../../../core/site/site-settings.store';
import { SIGN_IN_PATH, SessionService } from '../../../core/auth';
import { HERE } from '../../../core/tenant/here';
import {
  recordTitle,
  titleCompany,
} from '../../../core/layout/page-title.strategy';
import { ToastService } from '../../../shared/services/toast.service';
import {
  AvatarComponent,
  BreadcrumbsComponent,
  BusyDirective,
  EmptyStateComponent,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SkeletonComponent,
  StatusComponent,
  uniqueName,
  type Crumb,
  type IconName,
} from '../../../shared/ui';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { PeopleApi } from './people.api';
import { type Notice, explain } from './people-messages';
import {
  LIST,
  NONE,
  PERSON,
  RESET_PASSWORD,
  orgUnitWord,
} from './people-words';
import { ROLE_LOOK, toneStyle } from './people-look';
import { PersonStore } from './person.store';
import { ResetPasswordDialogComponent } from './reset-password-dialog.component';
import { ROLE_WORD, isPending, personStatusWord } from './stand-ins';
import {
  type IssuedPassword,
  TemporaryPasswordDialogComponent,
} from './temporary-password-dialog.component';

/**
 * One person, as the directory has them: their details, their reporting
 * line and the three states of their account an administrator may know. A control for
 * an action is drawn only where the server says the reader may take it
 * (`allowedActions`): the page holds no copy of the account rules. Where
 * the reader may do nothing, it says who can. A person can be deactivated
 * (for one who has not joined yet that withdraws the invitation) and
 * reactivated; no control deletes a person.
 */
@Component({
  selector: 'app-person-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    AvatarComponent,
    BreadcrumbsComponent,
    BusyDirective,
    EmptyStateComponent,
    IconComponent,
    IllustrationComponent,
    SkeletonComponent,
    StatusComponent,
    ResetPasswordDialogComponent,
    TemporaryPasswordDialogComponent,
  ],
  templateUrl: './person.page.html',
  styleUrl: './person.page.scss',
})
export class PersonPage {
  /** The person the address names. */
  readonly userId = input.required<string>();

  protected readonly store = inject(PersonStore);
  private readonly api = inject(PeopleApi);
  private readonly injector = inject(Injector);
  private readonly resetButton =
    viewChild<ElementRef<HTMLButtonElement>>('resetButton');
  private readonly session = inject(SessionService);
  private readonly here = inject(HERE);
  private readonly toasts = inject(ToastService);
  private readonly title = inject(Title);
  private readonly company = titleCompany();

  protected readonly words = PERSON;
  protected readonly none = NONE;
  /** An entry of the person's place, marked where retired. */
  protected readonly orgWord = orgUnitWord;
  /** The organisation's own words for its levels. */
  protected readonly structure = inject(SiteSettingsStore).words;

  /**
   * The levels listed for a person: those of the path they hold, from the
   * top; for a person who holds no entry, the level written beside a name
   * alone, which says "None".
   */
  protected levelsOf(person: PersonDetail): readonly OrgLevel[] {
    const words = this.structure();
    const held = words.levels.filter(
      (level) => this.heldAt(person, level.id) !== null,
    );
    const first = words.nameLevel ?? words.levels[0];
    return held.length > 0 || !first ? held : [first];
  }

  /** The entry of the person's place at one level, or `null`. */
  protected heldAt(person: PersonDetail, levelId: string): OrgUnitRef | null {
    return person.place.find((unit) => unit.levelId === levelId) ?? null;
  }
  protected readonly people = LIST.title;
  protected readonly roleWord = ROLE_WORD;
  protected readonly nameId = uniqueName('person-name');
  protected readonly detailsId = uniqueName('person-details');
  protected readonly lineId = uniqueName('person-line');
  protected readonly accountId = uniqueName('person-account');
  /** The dialog that asks before a password is reset is open. */
  protected readonly confirmingReset = signal(false);
  protected readonly resetBusy = signal(false);
  /** Why a reset was refused or failed, said beside the action. */
  protected readonly resetNotice = signal<Notice | null>(null);
  /** A temporary password just issued, while it is on show. It is here and nowhere else. */
  protected readonly issued = signal<IssuedPassword | null>(null);

  protected readonly roleChoiceId = uniqueName('person-role-choice');
  protected readonly roleBusy = signal(false);
  /** Why a change of role was refused or failed, said beside the control. */
  protected readonly roleNotice = signal<Notice | null>(null);

  /** "Deactivate" was pressed: the page asks once before it is done. */
  protected readonly asking = signal(false);
  protected readonly activeBusy = signal(false);
  /** Why deactivating or reactivating was refused or failed, said beside the action. */
  protected readonly activeNotice = signal<Notice | null>(null);

  protected readonly state = this.store.state;
  protected readonly person = this.store.person;
  /** The person's name; the page's own name where there is nobody to name. */
  protected readonly heading = computed(() => {
    const kind = this.state().kind;
    return this.person()?.displayName ?? (kind === 'LOADING' ? '' : LIST.title);
  });
  /** From the area down to the person. */
  protected readonly crumbs = computed<readonly Crumb[]>(() => [
    { label: LIST.title, link: '/admin/users', icon: 'people' },
    { label: this.person()?.displayName ?? '' },
  ]);
  protected readonly roleIcon = computed<IconName>(
    () => ROLE_LOOK[this.person()?.role ?? 'STAFF'].icon,
  );
  protected readonly roleTone = computed(() =>
    toneStyle(ROLE_LOOK[this.person()?.role ?? 'STAFF'].tone),
  );
  protected readonly status = computed(() =>
    personStatusWord(
      this.person()?.isActive ?? false,
      isPending(this.person()),
    ),
  );
  /** Added, and not signed in yet: only the platform ever says so. */
  protected readonly pending = computed(
    () => isPending(this.person()) && (this.person()?.isActive ?? false),
  );

  /**
   * Copies the address of the sign-in page for the administrator to send:
   * Orbit sends nothing itself, so without this the person never hears.
   */
  protected async copyLink(): Promise<void> {
    // The organisation's own address where the page is at one: signing in there leads into it.
    const { slug } = this.here.place;
    const link = this.here.addressOf(slug, slug === null ? SIGN_IN_PATH : '/');
    try {
      await navigator.clipboard.writeText(link);
      this.toasts.confirm(PERSON.linkCopied);
    } catch {
      this.toasts.fail(PERSON.linkNotCopied(link));
    }
  }

  /** Whether the page shows the reader's own account (identity document). */
  protected readonly own = computed(
    () => this.person()?.id === this.session.person()?.id,
  );
  protected readonly nothingAllowed = computed(() => {
    const allowed = this.person()?.allowedActions;
    return (
      !!allowed &&
      !allowed.canChangeDetails &&
      !allowed.canDeactivate &&
      !allowed.canReactivate &&
      !allowed.canResetPassword &&
      !allowed.canUnlock &&
      allowed.assignableRoles.length === 0
    );
  });
  /** There are more direct reports than the page lists: the list narrowed to them reaches every one. */
  protected readonly moreReports = computed(() => {
    const person = this.person();
    return !!person && person.directReportCount > person.directReports.length;
  });
  protected readonly failure = computed(() => {
    const state = this.state();
    return state.kind === 'FAILED'
      ? explain(state.error, PERSON.failed).notice
      : null;
  });

  constructor() {
    effect(() => {
      const userId = this.userId();
      untracked(() => this.store.load(userId));
    });
    // The page is about one record, so its title carries the record's name.
    effect(() => {
      const name = this.person()?.displayName;
      if (name) {
        this.title.setTitle(recordTitle(name, this.company()));
      }
    });
  }

  /** The dialog that asked is taken away, and focus returns to the control that opened it. */
  protected stopAsking(): void {
    this.confirmingReset.set(false);
    this.focusResetButton();
  }

  /** The administrator has passed the temporary password on: it is discarded. */
  protected passedOn(): void {
    this.issued.set(null);
    this.focusResetButton();
  }

  /**
   * The dialog was confirmed: it goes, and the reset is asked for. The
   * temporary password of the answer is shown once; a refusal or a failure shows none,
   * says why beside the action, and has the person read again.
   */
  protected resetPassword(person: PersonDetail): void {
    this.stopAsking();
    if (this.resetBusy()) {
      return;
    }
    this.resetBusy.set(true);
    this.resetNotice.set(null);
    this.api.resetPassword(person.id).subscribe({
      next: ({ person: now, temporaryPassword }) => {
        this.resetBusy.set(false);
        this.store.apply(now);
        this.issued.set({
          displayName: now.displayName,
          username: now.username,
          temporaryPassword,
        });
      },
      error: (error: unknown) => {
        this.resetBusy.set(false);
        this.resetNotice.set(resetRefused(error));
        this.store.reload();
      },
    });
  }

  /**
   * Gives the person the role chosen, one of those the server offered. The
   * answer is the person as they then stand, with the roles that may be given
   * next; a refusal says why beside the control and has the person read again.
   */
  protected changeRole(event: Event, person: PersonDetail, chosen: string): void {
    event.preventDefault();
    const role = person.allowedActions.assignableRoles.find(
      (offered) => offered === chosen,
    );
    if (!role || this.roleBusy()) {
      return;
    }
    this.roleBusy.set(true);
    this.roleNotice.set(null);
    this.api.changeRole(person.id, { role }).subscribe({
      next: (now) => {
        this.roleBusy.set(false);
        this.store.apply(now);
        this.toasts.confirm(
          PERSON.roleChanged(now.displayName, ROLE_WORD[now.role]),
        );
      },
      error: (error: unknown) => {
        this.roleBusy.set(false);
        this.roleNotice.set(explain(error, PERSON.roleNotChanged).notice);
        this.store.reload();
      },
    });
  }

  /**
   * Takes the person out of the organisation's active people: they can no
   * longer sign in here, and an invitation not yet accepted is withdrawn.
   * Nothing they answered is touched.
   */
  protected deactivate(person: PersonDetail): void {
    if (this.activeBusy()) {
      return;
    }
    const wasPending = this.pending();
    this.activeBusy.set(true);
    this.activeNotice.set(null);
    this.api.deactivate(person.id).subscribe({
      next: (now) => {
        this.activeBusy.set(false);
        this.asking.set(false);
        this.store.apply(now);
        this.toasts.confirm(
          wasPending
            ? PERSON.withdrawn(now.displayName)
            : PERSON.deactivated(now.displayName),
        );
      },
      error: (error: unknown) => this.activeRefused(error),
    });
  }

  /** Makes a deactivated person active again. Where the backend issues a password for it, it is shown once. */
  protected reactivate(person: PersonDetail): void {
    if (this.activeBusy()) {
      return;
    }
    this.activeBusy.set(true);
    this.activeNotice.set(null);
    this.api.reactivate(person.id).subscribe({
      next: ({ person: now, temporaryPassword }) => {
        this.activeBusy.set(false);
        this.store.apply(now);
        if (temporaryPassword) {
          this.issued.set({
            displayName: now.displayName,
            username: now.username,
            temporaryPassword,
          });
        } else {
          this.toasts.confirm(PERSON.reactivated(now.displayName));
        }
      },
      error: (error: unknown) => this.activeRefused(error),
    });
  }

  private activeRefused(error: unknown): void {
    this.activeBusy.set(false);
    this.asking.set(false);
    this.activeNotice.set(explain(error, PERSON.activeNotChanged).notice);
    this.store.reload();
  }

  private focusResetButton(): void {
    afterNextRender(() => this.resetButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected linkTo(person: DirectoryPersonRef | PersonDetail): string[] {
    return ['/admin/users', person.id];
  }
}

/** A refused or failed reset in the page's words. */
function resetRefused(error: unknown): Notice | null {
  if (error instanceof NoAnswer) {
    // The server may have acted, and nobody has seen the password.
    return RESET_PASSWORD.unknown;
  }
  if (error instanceof ApiFailure && error.code === 'CONFLICT') {
    // The account is deactivated: reactivating it is what issues a new password.
    return RESET_PASSWORD.deactivated;
  }
  return explain(error, RESET_PASSWORD.failed).notice;
}
