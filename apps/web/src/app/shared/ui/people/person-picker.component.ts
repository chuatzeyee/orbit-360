import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { type OrgUnitRef, orgUnitShort } from '@orbit360/contract';
import {
  type Observable,
  Subject,
  catchError,
  combineLatest,
  concat,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { uniqueName } from '../choice/unique-name';
import { FIELD } from '../field/field-control.directive';
import { SkeletonComponent } from '../state/skeleton.component';

/** A person as the picker names them: the contract's `DirectoryPersonRef` is one. */
export interface PickablePerson {
  readonly id: string;
  readonly displayName: string;
  /** Searched by, never shown: only the entry the organisation writes beside a name is written beneath it. */
  readonly username: string;
  readonly unit: OrgUnitRef | null;
  readonly isActive: boolean;
}

/** What a search found: the people to show, and how many match in all. A page of a list is one. */
export interface PeopleFound<P extends PickablePerson = PickablePerson> {
  readonly items: readonly P[];
  readonly total: number;
}

/** The search the picker is given. It knows no API. */
export type PersonSearch<P extends PickablePerson = PickablePerson> = (
  text: string,
) => Observable<PeopleFound<P>>;

type Results =
  | { readonly kind: 'IDLE' }
  | { readonly kind: 'SEARCHING' }
  | { readonly kind: 'FAILED' }
  | {
      readonly kind: 'FOUND';
      readonly text: string;
      readonly found: PeopleFound;
    };

const IDLE: Results = { kind: 'IDLE' };
const PAUSE_MS = 250;
const MAX_SEARCH_LENGTH = 200;

/**
 * The person picker: a search field over a list of people, whose results
 * name each person by display name in full, with the entry beside their name alone beneath, and from which one person or several are chosen. It is a field and a group
 * of native radio buttons or checkboxes, so it is operated as they are: Tab reaches the
 * results, the arrow keys move among radio buttons, Space chooses, and Escape clears the
 * search. It adds no kind of control and holds no value of its own beyond who is
 * chosen. A deactivated person is marked in words where the search lists one.
 */
@Component({
  selector: 'app-person-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, SkeletonComponent],
  template: `
    <app-field icon="search" [label]="label()" [error]="error()">
      <input
        #box
        appFieldControl
        type="search"
        autocomplete="off"
        [attr.placeholder]="placeholder() || null"
        [attr.maxlength]="maxLength"
        (input)="typed.next(box.value)"
        (keydown.escape)="leave($event)"
      />
    </app-field>

    @if (selected().length > 0) {
      <ul class="chosen" [attr.aria-label]="words.chosen">
        @for (person of selected(); track person.id) {
          <li>
            <span>
              <span class="who">{{ person.displayName }}</span>
              <span class="small about">{{ about(person) }}</span>
            </span>
            <button
              type="button"
              class="btn quiet sm"
              (click)="remove(person)"
            >
              {{ words.remove }}<span class="vh"> {{ person.displayName }}</span>
            </button>
          </li>
        }
      </ul>
    }

    <p class="vh" role="status">{{ announcement() }}</p>
    @switch (results().kind) {
      @case ('SEARCHING') {
        <app-skeleton class="results" [label]="words.searching" [lines]="2" />
      }
      @case ('FAILED') {
        <p class="results failed">
          {{ words.failed }}
          <button type="button" class="link" (click)="again.next()">
            {{ words.tryAgain }}
          </button>
        </p>
      }
      @case ('FOUND') {
        @if (found(); as found) {
          @if (found.items.length === 0) {
            <div class="results none">
              <p class="item">{{ words.none(text()) }}</p>
              <p class="muted">{{ words.noneNext }}</p>
              <button type="button" class="btn quiet" (click)="clear()">
                {{ words.clear }}
              </button>
            </div>
          } @else {
            <fieldset class="choices results">
              <legend class="vh">{{ words.matches(found.items.length) }}</legend>
              @for (person of found.items; track person.id) {
                <label class="check">
                  <input
                    [type]="multiple() ? 'checkbox' : 'radio'"
                    [name]="group"
                    [checked]="isChosen(person)"
                    (change)="choose(person, $event)"
                  />
                  <span>
                    <span class="who">{{ person.displayName }}</span>
                    <span class="small about">{{ about(person) }}</span>
                  </span>
                </label>
              }
            </fieldset>
            @if (found.total > found.items.length) {
              <p class="small more">
                {{ words.more(found.items.length, found.total) }}
              </p>
            }
          }
        }
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .who,
    .about {
      display: block;
      overflow-wrap: anywhere;
    }

    .who {
      font-weight: 500;
    }

    .about,
    .more {
      color: var(--ink-2);
    }

    .chosen {
      list-style: none;
      margin: var(--space-4) 0 0;
      padding: 0;
    }

    .chosen li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      padding: var(--space-2) 0;
      border-bottom: var(--border-hair);
    }

    .chosen li > span {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .chosen .btn {
      flex: none;
      width: auto;
      overflow: visible;
    }

    .results {
      margin-top: var(--space-4);
    }

    /* A result is two lines beside its box. */
    .check {
      align-items: flex-start;
      padding: var(--space-2) 0;
    }

    .check input {
      margin-top: 2px;
    }

    .none .btn {
      margin-top: var(--space-4);
    }

    .failed {
      color: var(--bad);
    }
  `,
})
export class PersonPickerComponent {
  /** The visible label of the search field, which is its name. */
  readonly label = input.required<string>();
  readonly search = input.required<PersonSearch>();
  /** Several people may be chosen: checkboxes in place of radio buttons. */
  readonly multiple = input(false);
  /** A short example of what to type, shown in the empty field. Optional. */
  readonly placeholder = input('');
  /** What is wrong and how to put it right, in a sentence. Empty when nothing is. */
  readonly error = input('');
  /** Who is chosen: at most one person unless `multiple`. */
  readonly selected = model<readonly PickablePerson[]>([]);

  protected readonly typed = new Subject<string>();
  protected readonly again = new Subject<void>();
  protected readonly maxLength = MAX_SEARCH_LENGTH;
  protected readonly group = uniqueName('person');
  protected readonly text = signal('');
  protected readonly results = signal<Results>(IDLE);
  protected readonly found = computed(() => {
    const results = this.results();
    return results.kind === 'FOUND' ? results.found : null;
  });
  /** Said politely once a search has its answer, without moving focus. */
  protected readonly announcement = computed(() => {
    const found = this.found();
    if (!found) {
      return '';
    }
    return found.items.length === 0
      ? `${this.words.none(this.text())}.`
      : `${this.words.matches(found.items.length)}.`;
  });

  protected readonly words = {
    chosen: 'People chosen',
    remove: 'Remove',
    searching: 'Searching',
    failed: 'The search failed.',
    tryAgain: 'Try again',
    none: (text: string) => `No one matches “${text}”`,
    noneNext: 'Check the spelling, or search by username.',
    clear: 'Clear search',
    matches: (count: number) =>
      count === 1 ? '1 person matches' : `${count} people match`,
    more: (shown: number, total: number) =>
      `Showing ${shown} of ${total}. Type more to narrow the list.`,
    deactivated: 'Deactivated',
  };

  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  constructor() {
    const text = this.typed.pipe(
      map((typed) => typed.trim()),
      debounceTime(PAUSE_MS),
      distinctUntilChanged(),
    );
    combineLatest([
      text,
      toObservable(this.search),
      this.again.pipe(startWith(undefined)),
    ])
      .pipe(
        // A newer search cancels the one in flight: a late answer never replaces it.
        switchMap(([asked, search]) => this.searching(asked, search)),
        takeUntilDestroyed(),
      )
      .subscribe((results) => this.results.set(results));
    text.pipe(takeUntilDestroyed()).subscribe((asked) => this.text.set(asked));
  }

  private searching(text: string, search: PersonSearch): Observable<Results> {
    if (text === '') {
      return of(IDLE);
    }
    return concat(
      of<Results>({ kind: 'SEARCHING' }),
      search(text).pipe(
        map((found): Results => ({ kind: 'FOUND', text, found })),
        catchError(() => of<Results>({ kind: 'FAILED' })),
      ),
    );
  }

  /** The line beneath a name: the entry beside it where there is one, and a deactivated account in words. */
  protected about(person: PickablePerson): string {
    // "DELIVERY", or "DELIVERY, Deactivated" where the account is deactivated.
    return [
      person.unit ? orgUnitShort(person.unit) : '',
      person.isActive ? '' : this.words.deactivated,
    ]
      .filter(Boolean)
      .join(', ');
  }

  protected isChosen(person: PickablePerson): boolean {
    return this.selected().some((chosen) => chosen.id === person.id);
  }

  protected choose(person: PickablePerson, event: Event): void {
    const ticked = (event.target as HTMLInputElement).checked;
    if (!this.multiple()) {
      this.selected.set([person]);
    } else if (ticked && !this.isChosen(person)) {
      this.selected.update((chosen) => [...chosen, person]);
    } else if (!ticked) {
      this.remove(person);
    }
  }

  protected remove(person: PickablePerson): void {
    this.selected.update((chosen) =>
      chosen.filter((candidate) => candidate.id !== person.id),
    );
  }

  /** Starts the search again from nothing, with focus back in the field. */
  protected clear(): void {
    const box = this.box().nativeElement;
    box.value = '';
    this.typed.next('');
    box.focus();
  }

  /** Escape clears a search that holds something; with nothing to clear it is left to the page. */
  protected leave(event: Event): void {
    if (this.box().nativeElement.value !== '') {
      event.preventDefault();
      event.stopPropagation();
      this.clear();
    }
  }
}
