import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  ORG_LEVELS_MAX,
  ORG_LEVEL_NAME_MAX_LENGTH,
  ORG_LEVEL_PLURAL_MAX_LENGTH,
  STRUCTURE_SHAPES,
  orgLevelKey,
  orgLevelNameProblem,
  pluralOf,
  type OrgLevelId,
  type OrgLevelNeedsFillDetails,
  type OrgStructureDetail,
  type StructureShape,
} from '@orbit360/contract';
import { firstValueFrom } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import { SiteSettingsStore } from '../../../../core/site/site-settings.store';
import {
  BusyDirective,
  DialogComponent,
  FIELD,
  IconComponent,
  SkeletonComponent,
  uniqueName,
} from '../../../../shared/ui';
import { NO_STAGE, onceDrawn, SETUP_STAGE } from '../../../onboarding/motion/setup-stage';
import { counted } from '../../users/stand-ins';
import { OrganisationApi } from '../organisation.api';
import { STRUCTURE } from './structure-words';

/** One level as it is typed. */
export interface Row {
  /** Stable while the row is on screen, whatever its place. */
  readonly key: number;
  readonly id: OrgLevelId | null;
  readonly singular: string;
  readonly plural: string;
  /** The plural was typed, so it no longer follows the name. */
  readonly ownPlural: boolean;
  readonly unitCount: number;
  readonly peopleCount: number;
}

type Field = 'singular' | 'plural';
const FIELDS = ['singular', 'plural'] as const;
const MOST = {
  singular: ORG_LEVEL_NAME_MAX_LENGTH,
  plural: ORG_LEVEL_PLURAL_MAX_LENGTH,
} as const;

/** What was typed and not saved, kept by whoever draws the editor for when it is drawn again. */
export interface StructureDraft {
  /** The counter of the structure the names were typed over: they are for no other. */
  readonly editCounter: number;
  readonly rows: readonly Row[];
  readonly nameLevel: number | null;
}

/** A level as a drawing of the structure needs it. */
export interface DrawnLevel {
  readonly key: number;
  readonly name: string;
  readonly units: number;
}

/** The hue of each level, from the top: the product's own family. */
export const LEVEL_HUES = [
  'royal',
  'lavender',
  'iris',
  'orchid',
  'coral',
  'amber',
] as const;

/**
 * The organisation's own levels, from the top down: up to six, each with a
 * name and a plural, in an order that can be changed while a level holds
 * nothing. Saved whole. A level that holds entries is removed by an action
 * of its own, after a dialog that says what goes and who moves. Organisation
 * settings and the set-up both draw it.
 */
@Component({
  selector: 'app-structure-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BusyDirective, DialogComponent, FIELD, IconComponent, SkeletonComponent],
  styleUrl: './structure-editor.component.scss',
  template: `
    @switch (status()) {
      @case ('LOADING') {
        <app-skeleton [label]="words.loading" [lines]="4" />
      }
      @case ('FAILED') {
        <div class="alert" role="alert">
          <app-icon name="warning" />
          <div>
            <p class="alert-title">{{ words.loadFailed }}</p>
            <button type="button" class="btn secondary sm" (click)="read()">
              {{ words.tryAgain }}
            </button>
          </div>
        </div>
      }
      @case ('CONTENT') {
        <form class="structure" novalidate (submit)="$event.preventDefault(); save()">
          @if (shapes() && undecided() && !edited()) {
            <div class="shapes" role="group" [attr.aria-label]="words.shape">
              @for (shape of shapeList; track shape.key) {
                <button
                  type="button"
                  class="shape"
                  [class.on]="shapeOn() === shape.key"
                  [attr.aria-pressed]="shapeOn() === shape.key"
                  (click)="start(shape)"
                >
                  <span class="bars" aria-hidden="true">
                    @for (level of shape.levels; track $index) {
                      <i [class]="'h-' + hues[$index]" [style.width.%]="34 + $index * 22"></i>
                    } @empty {
                      <i class="flat"></i>
                    }
                  </span>
                  {{ words.shapes[shape.key] }}
                </button>
              }
            </div>
          }
          @if (notice(); as notice) {
            <div class="alert" role="alert">
              <app-icon name="warning" />
              <div>
                <p class="alert-title">{{ notice }}</p>
                @if (stale()) {
                  <button type="button" class="btn secondary sm" (click)="read()">
                    {{ words.loadLatest }}
                  </button>
                }
              </div>
            </div>
          }
          <p class="vh" role="status" aria-live="polite">{{ told() }}</p>
          @if (rows().length > 0) {
            <ol #list class="levels" [attr.aria-label]="words.levels">
              @for (row of rows(); track row.key; let at = $index) {
                <li
                  class="level"
                  [class]="'h-' + hues[at]"
                  [class.open]="openKey() === row.key || faulty().has(at)"
                  [attr.data-testid]="'level-' + (at + 1)"
                  [attr.data-key]="row.key"
                  data-in="rise"
                  [attr.data-o]="at + 2"
                  (focusin)="openKey.set(row.key)"
                >
                  <span class="at" aria-hidden="true">{{ at + 1 }}</span>
                  <div class="names">
                    <span class="sum" aria-hidden="true">{{
                      row.singular.trim() || words.level(at + 1)
                    }}</span>
                    <app-field
                      class="f-name"
                      [label]="words.name"
                      [error]="problems()[at + '.singular'] ?? ''"
                    >
                      <input
                        appFieldControl
                        autocomplete="off"
                        data-field="singular"
                        [name]="'level-' + (at + 1) + '-name'"
                        [attr.maxlength]="nameMax"
                        [value]="row.singular"
                        (input)="typed(row.key, 'singular', $event)"
                        (keydown)="keyed(at, 'singular', $event)"
                      />
                    </app-field>
                    <app-field
                      class="f-plural"
                      [label]="words.plural"
                      [error]="problems()[at + '.plural'] ?? ''"
                    >
                      <input
                        appFieldControl
                        autocomplete="off"
                        data-field="plural"
                        [name]="'level-' + (at + 1) + '-plural'"
                        [attr.maxlength]="pluralMax"
                        [value]="row.plural"
                        (input)="typed(row.key, 'plural', $event)"
                        (keydown)="keyed(at, 'plural', $event)"
                      />
                    </app-field>
                    @if (row.unitCount > 0) {
                      <p class="holds">{{ holds(row) }}</p>
                    }
                  </div>
                  <div class="acts">
                    <button
                      type="button"
                      class="icon-btn"
                      data-act="up"
                      [attr.aria-label]="words.act(words.moveUp, row.singular, at + 1)"
                      [title]="words.moveUp"
                      [disabled]="!canMove(at, -1)"
                      (click)="move(at, -1, 'up')"
                    >
                      <app-icon name="move-up" [size]="18" />
                    </button>
                    <button
                      type="button"
                      class="icon-btn"
                      data-act="down"
                      [attr.aria-label]="words.act(words.moveDown, row.singular, at + 1)"
                      [title]="words.moveDown"
                      [disabled]="!canMove(at, 1)"
                      (click)="move(at, 1, 'down')"
                    >
                      <app-icon name="move-down" [size]="18" />
                    </button>
                    <button
                      type="button"
                      class="icon-btn danger-text"
                      [attr.aria-label]="words.act(words.remove, row.singular, at + 1)"
                      [title]="words.remove"
                      [disabled]="busy()"
                      (click)="remove(row)"
                    >
                      <app-icon name="delete" [size]="18" />
                    </button>
                  </div>
                </li>
              }
            </ol>
          }
          <div class="ends">
            <button
              #adder
              type="button"
              class="btn secondary sm"
              [disabled]="rows().length >= most"
              (click)="add()"
            >
              <app-icon name="add" [size]="16" />{{ words.addLevel }}
            </button>
            @if (rows().length > 0 && !shapes()) {
              <label class="beside" [attr.for]="nameLevelId">
                {{ words.nameLevel }}
                <select
                  [id]="nameLevelId"
                  name="name-level"
                  (change)="nameLevelChosen($event)"
                >
                  @for (row of rows(); track row.key; let at = $index) {
                    <option [value]="row.key" [selected]="nameLevel() === row.key">
                      {{ row.singular.trim() || words.level(at + 1) }}
                    </option>
                  }
                  <option value="" [selected]="nameLevel() === null">
                    {{ words.nobody }}
                  </option>
                </select>
              </label>
            }
            @if (!bare()) {
              <button
                type="submit"
                class="btn primary sm save"
                [disabled]="!dirty()"
                [appBusy]="busy()"
              >
                <app-icon name="save" [size]="16" />{{ words.save }}
              </button>
            }
          </div>
        </form>
      }
    }

    @if (removing(); as row) {
      <app-dialog
        [open]="true"
        (openChange)="removing.set(null)"
        [heading]="words.removeHeading(row.plural.trim() || row.singular.trim())"
        [confirmLabel]="words.remove"
        [backLabel]="words.keep"
        kind="danger"
        icon="delete"
        tone="rose"
        (confirmed)="removeHeld()"
      >
        <p>{{ removeSentence(row) }}</p>
      </app-dialog>
    }
    @if (filling(); as fill) {
      <app-dialog
        [open]="true"
        (openChange)="filling.set(null)"
        [heading]="words.fillHeading"
        [confirmLabel]="words.fillConfirm"
        [backLabel]="words.cancel"
        icon="department"
        tone="lavender"
        (confirmed)="saveFilled()"
      >
        <p>{{ fillSentence(fill) }}</p>
      </app-dialog>
    }
  `,
})
export class StructureEditorComponent {
  private readonly api = inject(OrganisationApi);
  private readonly site = inject(SiteSettingsStore);
  private readonly injector = inject(Injector);
  /** The set-up's motion, where the editor is drawn in the set-up; nothing anywhere else. */
  private readonly stage = inject(SETUP_STAGE, { optional: true }) ?? NO_STAGE;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly adder = viewChild<ElementRef<HTMLElement>>('adder');

  /** The set-up offers three shapes to start from while nothing is decided. */
  readonly shapes = input(false);
  /** Without its own Save: whoever draws it calls `save()`. */
  readonly bare = input(false);
  /** Names typed here before and not saved: put back if the structure is still the one they were typed over. */
  readonly draft = input<StructureDraft | null>(null);
  /** The structure as just saved. */
  readonly saved = output<OrgStructureDetail>();

  protected readonly words = STRUCTURE;
  protected readonly most = ORG_LEVELS_MAX;
  protected readonly nameMax = ORG_LEVEL_NAME_MAX_LENGTH;
  protected readonly pluralMax = ORG_LEVEL_PLURAL_MAX_LENGTH;
  protected readonly shapeList = STRUCTURE_SHAPES;
  protected readonly hues = LEVEL_HUES;
  protected readonly nameLevelId = uniqueName('name-level');

  private readonly held = signal<OrgStructureDetail | null>(null);
  private readonly loadError = signal(false);
  protected readonly status = computed(() =>
    this.held() !== null ? 'CONTENT' : this.loadError() ? 'FAILED' : 'LOADING',
  );
  /** Nothing has been decided yet: not even that there are no levels. */
  protected readonly undecided = computed(
    () => this.held()?.editCounter === 0,
  );

  protected readonly rows = signal<readonly Row[]>([]);
  /** The levels as typed, for whoever draws them. */
  readonly levels = computed((): readonly DrawnLevel[] =>
    this.rows().map(({ key, singular, unitCount }) => ({
      key,
      name: singular.trim(),
      units: unitCount,
    })),
  );
  /** The row in hand: on a phone the only one drawn whole. */
  protected readonly openKey = signal<number | null>(null);
  /** What a structural change is said as, once, to a reader who cannot see it. */
  protected readonly told = signal('');
  /** The key of the row written beside a name; `null` for none. */
  protected readonly nameLevel = signal<number | null>(null);
  protected readonly shapeOn = signal<StructureShape['key'] | null>(null);
  protected readonly problems = signal<Readonly<Record<string, string | undefined>>>({});
  /** The places of the levels that have something to correct: each is drawn whole. */
  protected readonly faulty = computed(
    () => new Set(Object.keys(this.problems()).map((key) => parseInt(key, 10))),
  );
  /** A name was typed, or a level added, moved or removed, since the structure was read: more than a shape was chosen. */
  readonly edited = signal(false);
  /** No levels, and that is what was chosen: the organisation is flat. */
  readonly flat = computed(
    () =>
      this.held() !== null &&
      this.rows().length === 0 &&
      (this.shapeOn() === 'NONE' || !this.undecided()),
  );
  private restored = false;
  protected readonly notice = signal<string | null>(null);
  protected readonly stale = signal(false);
  readonly busy = signal(false);
  protected readonly removing = signal<Row | null>(null);
  protected readonly filling = signal<OrgLevelNeedsFillDetails | null>(null);
  private nextKey = 0;
  /** The plural of the level under the one being removed: what a clash of names is said of. */
  private clashBelow: string | null = null;

  /** What would be sent differs from what is stored. */
  readonly dirty = computed(() => {
    const held = this.held();
    if (held === null) return false;
    const rows = this.rows();
    const named = rows.find(({ key }) => key === this.nameLevel())?.id ?? null;
    return (
      rows.length !== held.levels.length ||
      rows.some(
        (row, at) =>
          row.id !== held.levels[at].id ||
          row.singular.trim() !== held.levels[at].singular ||
          row.plural.trim() !== held.levels[at].plural,
      ) ||
      (this.nameLevel() === null
        ? held.nameLevelId !== null
        : named !== held.nameLevelId)
    );
  });

  constructor() {
    this.read();
  }

  /** Reads the structure; also "Try again" and "Load the latest". */
  protected read(): void {
    this.loadError.set(false);
    this.api.structure().subscribe({
      next: (structure) => this.show(structure),
      error: () => {
        this.held.set(null);
        this.loadError.set(true);
      },
    });
  }

  /** Puts what the server holds on screen, in place of whatever was typed. */
  private show(structure: OrgStructureDetail): void {
    // A row that is the level it was keeps its key, so that what draws it sees no new level.
    const before = this.rows();
    const same = (at: number, level: { id: OrgLevelId; singular: string }) =>
      before[at] !== undefined &&
      (before[at].id === level.id ||
        (before[at].id === null &&
          before[at].singular.trim() === level.singular));
    const rows = structure.levels.map(
      (level, at): Row => ({
        key: same(at, level) ? before[at].key : (this.nextKey += 1),
        id: level.id,
        singular: level.singular,
        plural: level.plural,
        // A plural that is the one proposed for the name goes on following it.
        ownPlural: level.plural !== pluralOf(level.singular),
        unitCount: level.unitCount,
        peopleCount: level.peopleCount,
      }),
    );
    this.held.set(structure);
    this.rows.set(rows);
    this.openKey.set(rows[0]?.key ?? null);
    this.nameLevel.set(
      rows.find(({ id }) => id === structure.nameLevelId)?.key ?? null,
    );
    this.edited.set(false);
    const draft = this.restored ? null : this.draft();
    this.restored = true;
    if (draft && draft.editCounter === structure.editCounter) {
      // What was typed before the editor was left, over this same structure.
      this.nextKey = Math.max(this.nextKey, ...draft.rows.map(({ key }) => key));
      this.rows.set(draft.rows);
      this.openKey.set(draft.rows[0]?.key ?? null);
      this.nameLevel.set(draft.nameLevel);
      this.edited.set(true);
    }
    this.problems.set({});
    this.notice.set(null);
    this.stale.set(false);
    this.site.setStructure(structure);
  }

  /** What is typed and not saved, for whoever draws the editor to keep; `null` where nothing was typed. */
  draftNow(): StructureDraft | null {
    const held = this.held();
    return held && this.edited() && this.dirty()
      ? {
          editCounter: held.editCounter,
          rows: this.rows(),
          nameLevel: this.nameLevel(),
        }
      : null;
  }

  // ─── The list as it is seen and heard ─────────────────────────────────────

  private rowEl(key: number): HTMLElement | null {
    return (
      this.list()?.nativeElement.querySelector<HTMLElement>(
        `.level[data-key="${key}"]`,
      ) ?? null
    );
  }

  /** Runs once the list has been drawn again. */
  private drawn(run: () => void): void {
    onceDrawn(this.injector, run);
  }

  /** "Lab, 2 of 4": where a level now stands. */
  private tell(key: number): void {
    const rows = this.rows();
    const at = rows.findIndex((row) => row.key === key);
    if (at >= 0) {
      this.told.set(
        STRUCTURE.stands(rows[at].singular, at + 1, rows.length),
      );
    }
  }

  // ─── Typing ───────────────────────────────────────────────────────────────

  protected start(shape: StructureShape): void {
    const rows = shape.levels.map(
      (level): Row => ({
        key: (this.nextKey += 1),
        id: null,
        ...level,
        ownPlural: false,
        unitCount: 0,
        peopleCount: 0,
      }),
    );
    this.shapeOn.set(shape.key);
    this.rows.set(rows);
    this.openKey.set(rows[0]?.key ?? null);
    this.nameLevel.set(rows[0]?.key ?? null);
    this.problems.set({});
    this.told.set(STRUCTURE.shapes[shape.key]);
    this.drawn(() => this.stage.replay(this.list()?.nativeElement));
  }

  protected add(): void {
    if (this.rows().length >= ORG_LEVELS_MAX) return;
    const row: Row = {
      key: (this.nextKey += 1),
      id: null,
      singular: '',
      plural: '',
      ownPlural: false,
      unitCount: 0,
      peopleCount: 0,
    };
    if (this.rows().length === 0) {
      this.nameLevel.set(row.key);
    }
    this.rows.update((rows) => [...rows, row]);
    this.shapeOn.set(null);
    this.edited.set(true);
    this.openKey.set(row.key);
    this.tell(row.key);
    this.drawn(() => {
      const el = this.rowEl(row.key);
      this.stage.play(el, 'rise');
      el?.querySelector<HTMLElement>('input')?.focus();
    });
  }

  /** Alt and an arrow move the level in hand; Enter in the last level adds the next. */
  protected keyed(at: number, field: Field, event: KeyboardEvent): void {
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      this.move(at, event.key === 'ArrowUp' ? -1 : 1, field);
    } else if (
      event.key === 'Enter' &&
      !event.isComposing &&
      at === this.rows().length - 1 &&
      this.rows().length < ORG_LEVELS_MAX
    ) {
      event.preventDefault();
      this.add();
    }
  }

  protected typed(key: number, field: Field, event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.rows.update((rows) =>
      rows.map((row) =>
        row.key !== key
          ? row
          : field === 'plural'
            ? { ...row, plural: value, ownPlural: true }
            : {
                ...row,
                singular: value,
                plural: row.ownPlural ? row.plural : pluralOf(value),
              },
      ),
    );
    this.edited.set(true);
    this.problems.set({});
  }

  /** Two levels that both hold entries keep their order; any other pair may swap. */
  protected canMove(at: number, by: -1 | 1): boolean {
    const rows = this.rows();
    const other = rows[at + by];
    return (
      other !== undefined &&
      !this.busy() &&
      !(rows[at].unitCount > 0 && other.unitCount > 0)
    );
  }

  /** `from` is what was in hand when the level was moved: the focus stays with it. */
  protected move(at: number, by: -1 | 1, from?: 'up' | 'down' | Field): void {
    if (!this.canMove(at, by)) return;
    const { key } = this.rows()[at];
    const release = this.stage.hold(
      this.list()?.nativeElement,
      '.level',
      this.rowEl(key),
    );
    this.rows.update((rows) => {
      const next = [...rows];
      [next[at], next[at + by]] = [next[at + by], next[at]];
      return next;
    });
    this.edited.set(true);
    this.problems.set({});
    this.tell(key);
    this.drawn(() => {
      release();
      if (from === undefined) return;
      const row = this.rowEl(key);
      const wanted =
        from === 'up' || from === 'down'
          ? row?.querySelector<HTMLButtonElement>(`[data-act="${from}"]`)
          : row?.querySelector<HTMLElement>(`[data-field="${from}"]`);
      // At the end of the list the button that moved it is spent: the other one takes the focus.
      const target =
        wanted instanceof HTMLButtonElement && wanted.disabled
          ? row?.querySelector<HTMLElement>('[data-act]:not(:disabled)')
          : wanted;
      target?.focus();
    });
  }

  protected nameLevelChosen(event: Event): void {
    const { value } = event.target as HTMLSelectElement;
    this.nameLevel.set(value === '' ? null : Number(value));
  }

  protected holds(row: Row): string {
    return counted(row.unitCount, row.singular, row.plural);
  }

  // ─── Removing ─────────────────────────────────────────────────────────────

  /** A level that holds nothing leaves the list; one that holds entries is asked about first. */
  protected remove(row: Row): void {
    if (row.unitCount > 0) {
      this.removing.set(row);
      return;
    }
    this.drop(row.key);
  }

  private drop(key: number): void {
    const at = this.rows().findIndex((row) => row.key === key);
    const name = this.rows()[at]?.singular ?? '';
    const release = this.stage.hold(this.list()?.nativeElement, '.level');
    this.rows.update((rows) => rows.filter((row) => row.key !== key));
    if (this.nameLevel() === key) {
      this.nameLevel.set(this.rows()[0]?.key ?? null);
    }
    this.shapeOn.set(null);
    this.edited.set(true);
    this.problems.set({});
    this.told.set(STRUCTURE.removed(name, at + 1));
    // The focus goes to the level above, or to where another can be added.
    const above = this.rows()[Math.max(at - 1, 0)];
    this.openKey.set(above?.key ?? null);
    this.drawn(() => {
      release();
      const next =
        (above && this.rowEl(above.key)?.querySelector<HTMLElement>('input')) ??
        this.adder()?.nativeElement;
      next?.focus();
    });
  }

  protected removeSentence(row: Row): string {
    const held = this.held()?.levels ?? [];
    const at = held.findIndex(({ id }) => id === row.id);
    // In the words on screen, where they stand as names: what the heading above it says.
    const shown = (each: Row | undefined, stored: { singular: string; plural: string } | undefined) =>
      each && this.check(each.key) === 0
        ? { singular: each.singular.trim(), plural: each.plural.trim() }
        : stored;
    const rows = this.rows();
    const above = rows.find(({ id }) => id !== null && id === held[at - 1]?.id);
    return STRUCTURE.removeSentence(
      shown(row, held[at]) ?? row,
      row.unitCount,
      row.peopleCount,
      shown(above, held[at - 1])?.singular ?? null,
    );
  }

  /** What filling the new levels adds, in the organisation's words where one level is new. */
  protected fillSentence(fill: OrgLevelNeedsFillDetails): string {
    const rows = this.rows();
    const at = fill.levels?.length === 1 ? fill.levels[0] : -1;
    const level = rows[at];
    return STRUCTURE.fillSentence(
      fill.unitsToAdd,
      level ? { singular: level.singular.trim(), plural: level.plural.trim() } : null,
      rows[at - 1]?.singular.trim() ?? null,
    );
  }

  /** The dialog was confirmed: the level goes with its entries. What was typed in the other rows stays. */
  protected removeHeld(): void {
    const row = this.removing();
    const held = this.held();
    this.removing.set(null);
    if (!row?.id || !held || this.busy()) return;
    const below = held.levels[held.levels.findIndex(({ id }) => id === row.id) + 1];
    this.clashBelow = below?.plural ?? null;
    this.notice.set(null);
    this.busy.set(true);
    this.api.removeLevel(row.id, held.editCounter).subscribe({
      next: (structure) => {
        this.busy.set(false);
        const counts = new Map(structure.levels.map((level) => [level.id, level]));
        this.held.set(structure);
        this.rows.update((rows) =>
          rows
            .filter(({ key }) => key !== row.key)
            .map((kept) => {
              const now = kept.id === null ? undefined : counts.get(kept.id);
              return now
                ? { ...kept, unitCount: now.unitCount, peopleCount: now.peopleCount }
                : kept;
            }),
        );
        if (this.nameLevel() === row.key) {
          this.nameLevel.set(
            this.rows().find(({ id }) => id === structure.nameLevelId)?.key ?? null,
          );
        }
        this.site.setStructure(structure);
        this.saved.emit(structure);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.refused(error);
      },
    });
  }

  // ─── Saving ───────────────────────────────────────────────────────────────

  /** What is wrong with what is typed, by place and field. Given a row's key: how many things are wrong with that row. */
  private check(): Record<string, string>;
  private check(key: number): number;
  private check(key?: number): Record<string, string> | number {
    const problems: Record<string, string> = {};
    const rows = this.rows();
    rows.forEach((row, at) => {
      for (const field of FIELDS) {
        const problem = orgLevelNameProblem(row[field], MOST[field]);
        // Both of two levels that share a word are marked: either may be the one to change.
        const twin = rows.some(
          (other) =>
            other !== row && orgLevelKey(other[field]) === orgLevelKey(row[field]),
        );
        if (problem !== null) {
          problems[`${at}.${field}`] = STRUCTURE.problem[problem](MOST[field]);
        } else if (twin) {
          problems[`${at}.${field}`] = STRUCTURE.taken;
        }
      }
    });
    if (key === undefined) {
      return problems;
    }
    const at = rows.findIndex((row) => row.key === key);
    return Object.keys(problems).filter((each) => parseInt(each, 10) === at).length;
  }

  /** Shows what is to be corrected, and puts the first field at fault in hand: a reader hears what is wrong with it. */
  private fault(problems: Record<string, string>): void {
    this.problems.set(problems);
    const [first] = Object.keys(problems).sort(
      (a, b) => parseInt(a, 10) - parseInt(b, 10) || (a.endsWith('singular') ? -1 : 1),
    );
    if (first === undefined) {
      return;
    }
    const [at, field] = first.split('.');
    const row = this.rows()[Number(at)];
    this.drawn(() =>
      (row ? this.rowEl(row.key) : null)
        ?.querySelector<HTMLElement>(`[data-field="${field}"]`)
        ?.focus(),
    );
  }

  /** Saves the list as typed. True when it is stored, or was already. */
  async save(fill?: 'CARRY'): Promise<boolean> {
    const held = this.held();
    if (!held || this.busy()) return false;
    const problems = this.check();
    this.notice.set(null);
    this.fault(problems);
    if (Object.keys(problems).length > 0) {
      return false;
    }
    if (!this.dirty() && held.editCounter > 0) return true;
    const rows = this.rows();
    const named = rows.findIndex(({ key }) => key === this.nameLevel());
    this.busy.set(true);
    try {
      const structure = await firstValueFrom(
        this.api.saveLevels({
          levels: rows.map(({ id, singular, plural }) => ({
            id,
            singular: singular.trim(),
            plural: plural.trim(),
          })),
          nameLevel: named < 0 ? null : named,
          ...(fill ? { fill } : {}),
          editCounter: held.editCounter,
        }),
      );
      this.show(structure);
      this.saved.emit(structure);
      return true;
    } catch (error) {
      this.refused(error);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  protected saveFilled(): void {
    this.filling.set(null);
    void this.save('CARRY');
  }

  /** A refusal in its place: beside a field, as a question, or as an alert. */
  private refused(error: unknown): void {
    if (error instanceof ApiFailure) {
      const fill = error.detailsFor('ORG_LEVEL_NEEDS_FILL');
      if (fill) {
        this.filling.set(fill);
        return;
      }
      const taken = error.detailsFor('ORG_LEVEL_TAKEN');
      if (taken) {
        this.fault({ [`${taken.index}.${taken.field}`]: STRUCTURE.taken });
        return;
      }
      const clash = error.detailsFor('ORG_LEVEL_CLASH');
      if (clash && clash.names.length > 0) {
        this.notice.set(STRUCTURE.clash(clash.names, this.clashBelow));
        return;
      }
      if (error.code === 'ORG_STRUCTURE_STALE') {
        this.stale.set(true);
        this.notice.set(STRUCTURE.stale);
        return;
      }
      if (error.code === 'VALIDATION_FAILED') {
        const named = (error.detailsFor('VALIDATION_FAILED')?.fields ?? [])
          .map(({ path, message }) => [/^levels\.(\d+\.\w+)$/.exec(path)?.[1], message])
          .filter((entry): entry is [string, string] => entry[0] !== undefined);
        if (named.length > 0) {
          this.fault(Object.fromEntries(named));
          return;
        }
      }
      this.notice.set(error.message || STRUCTURE.failed);
      return;
    }
    this.notice.set(STRUCTURE.failed);
  }
}
