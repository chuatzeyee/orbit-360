import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type AddCycleRateesResult,
  type UserId,
  isId,
} from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import { DialogComponent } from '../../../../shared/ui';
import {
  type PersonSearch,
  PersonPickerComponent,
  type PickablePerson,
} from '../../../../shared/ui/people/person-picker.component';
import { type Notice, explain, leavesCycleStale } from '../cycle-messages';
import { NoticeComponent } from '../cycle-states.component';
import { RATEES } from '../cycle-words';
import { CycleStore } from '../cycle.store';
import { CyclesApi } from '../cycles.api';
import { PeopleApi } from '../../users/people.api';

/**
 * "Add reviewees": a search of the people directory, narrowed
 * to active people, from which several are chosen and added at once. All are added or
 * none is: where the server says that some can no longer be chosen, they are named and
 * taken out, and the rest stay chosen to be sent again. A refusal which means the cycle
 * is no longer a draft closes the dialog and is the page's to say.
 */
@Component({
  selector: 'app-add-ratees-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, NoticeComponent, PersonPickerComponent],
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
        <app-person-picker
          [label]="words.search"
          [search]="search"
          [multiple]="true"
          [(selected)]="chosen"
          [error]="error()"
        />
      }
    </app-dialog>
  `,
  styles: `
    .notice {
      margin-bottom: var(--space-4);
    }
  `,
})
export class AddRateesDialogComponent {
  readonly open = model(false);
  /** What adding did, once it has been done. */
  readonly added = output<AddCycleRateesResult>();
  /** A refusal that closed the dialog, in the page's words. */
  readonly refused = output<Notice>();

  private readonly api = inject(CyclesApi);
  private readonly directory = inject(PeopleApi);
  private readonly store = inject(CycleStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly words = RATEES;
  protected readonly chosen = signal<readonly PickablePerson[]>([]);
  protected readonly notice = signal<Notice | null>(null);
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  /** Active people only: a deactivated person is never offered. */
  protected readonly search: PersonSearch = (text) =>
    this.directory.list({ search: text, status: 'ACTIVE' });

  constructor() {
    // Each opening starts afresh.
    effect(() => {
      if (this.open()) {
        untracked(() => {
          this.chosen.set([]);
          this.notice.set(null);
          this.error.set('');
        });
      }
    });
  }

  protected add(): void {
    const cycle = this.store.cycle();
    const userIds = this.chosen()
      .map((person) => person.id)
      .filter((id): id is UserId => isId<UserId>(id));
    if (!cycle || this.busy()) {
      return;
    }
    this.notice.set(null);
    this.error.set(userIds.length === 0 ? this.words.nobodyChosen : '');
    if (userIds.length === 0) {
      return;
    }
    this.busy.set(true);
    this.api
      .addRatees(cycle.id, { userIds })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.open.set(false);
          this.added.emit(result);
        },
        error: (failure: unknown) => this.failed(failure),
      });
  }

  private failed(failure: unknown): void {
    const chosen = this.chosen();
    const notice = explain(failure, this.words.addFailed, {
      nameOf: (id) => chosen.find((person) => person.id === id)?.displayName,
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
    const gone = this.unavailable(failure);
    if (gone.length > 0 && notice) {
      this.chosen.set(chosen.filter((person) => !gone.includes(person.id)));
      this.notice.set({ ...notice, next: this.words.takenOut });
      return;
    }
    this.notice.set(notice);
  }

  /** The people the server says do not exist or are deactivated. */
  private unavailable(failure: unknown): readonly string[] {
    const details =
      failure instanceof ApiFailure
        ? failure.detailsFor('CYCLE_PERSON_NOT_AVAILABLE')
        : undefined;
    return [
      ...(details?.notFoundUserIds ?? []),
      ...(details?.deactivatedUserIds ?? []),
    ];
  }
}
