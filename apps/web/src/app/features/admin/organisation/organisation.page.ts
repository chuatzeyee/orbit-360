import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  type OrgLevel,
  type OrgUnit,
  type OrgUnitId,
  orgUnitLabel,
} from '@orbit360/contract';
import { SessionService } from '../../../core/auth';
import { SiteSettingsStore } from '../../../core/site/site-settings.store';
import { ToastService } from '../../../shared/services/toast.service';
import {
  DialogComponent,
  EmptyStateComponent,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SkeletonComponent,
  StatusComponent,
  uniqueName,
} from '../../../shared/ui';
import { explain, type Notice } from '../users/people-messages';
import { OrgUnitEditorComponent } from './org-unit-editor.component';
import { OrganisationApi } from './organisation.api';
import { explainOrg } from './organisation-messages';
import {
  type DraftField,
  type OrgDraft,
  type OrgNode,
  canRemove,
  cleaned,
  treeOf,
} from './organisation-tree';
import { ORGANISATION } from './organisation-words';

/** The one inline form open at a time: a new entry under a parent, or an entry being renamed. */
export type Editing =
  | {
      readonly mode: 'add';
      readonly level: OrgLevel;
      readonly parent: OrgUnit | null;
    }
  | { readonly mode: 'edit'; readonly unit: OrgUnit };

/** A refusal of retiring, restoring or removing, said beside the entry it concerns. */
interface RowNotice {
  readonly id: OrgUnitId;
  readonly notice: Notice;
}

/**
 * Organisation: the list, by the organisation's own levels, with how many
 * people each entry holds. An administrator adds an entry at each level, renames or recodes one in place, retires and restores one, and removes one
 * nobody uses after a dialog that asks. One inline form is open at
 * a time; a refusal is said where it happened and loses nothing that was typed. After
 * each change the list is read again, so that the counts and the order are the
 * server's.
 */
@Component({
  selector: 'app-organisation-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    PAGE_HEADER,
    DialogComponent,
    EmptyStateComponent,
    IconComponent,
    IllustrationComponent,
    OrgUnitEditorComponent,
    SkeletonComponent,
    StatusComponent,
  ],
  templateUrl: './organisation.page.html',
  styleUrl: './organisation.page.scss',
})
export class OrganisationPage {
  private readonly api = inject(OrganisationApi);
  private readonly toasts = inject(ToastService);
  private readonly site = inject(SiteSettingsStore);
  private readonly session = inject(SessionService);

  /** The organisation's own words for its levels. */
  protected readonly structure = this.site.words;
  /** The top level, or `null` where the organisation has none. */
  protected readonly top = computed(() => this.structure().levels[0] ?? null);
  /** Only a super administrator may change the levels. */
  protected readonly maySetLevels = computed(
    () => this.session.person()?.role === 'SUPER_ADMIN',
  );

  protected readonly words = ORGANISATION;
  protected readonly label = orgUnitLabel;
  protected readonly canRemove = canRemove;
  protected readonly listId = uniqueName('organisation');

  /** The whole list; null until first read. */
  private readonly units = signal<readonly OrgUnit[] | null>(null);
  private readonly loadError = signal<unknown>(null);
  protected readonly status = computed(() => {
    if (this.units() !== null) return 'CONTENT';
    return this.loadError() === null ? 'LOADING' : 'FAILED';
  });
  protected readonly tree = computed<readonly OrgNode[]>(() =>
    treeOf(this.units() ?? []),
  );
  protected readonly loadFailure = computed(
    () => explain(this.loadError(), ORGANISATION.failed).notice,
  );

  protected readonly editing = signal<Editing | null>(null);
  protected readonly editorErrors = signal<Partial<Record<DraftField, string>>>(
    {},
  );
  protected readonly editorNotice = signal<Notice | null>(null);
  protected readonly busy = signal(false);
  /** The entry whose retire, restore or remove is in flight. */
  protected readonly rowBusy = signal<OrgUnitId | null>(null);
  protected readonly rowNotice = signal<RowNotice | null>(null);
  /** The entry the removal dialog asks about. */
  protected readonly removing = signal<OrgUnit | null>(null);

  constructor() {
    this.read();
  }

  // ─── What the entry template reads (its context is untyped, so it asks here) ──

  protected unitOf(node: OrgNode): OrgUnit {
    return node.unit;
  }

  protected levelWord(unit: OrgUnit): string {
    return this.structure().one(unit.levelId);
  }

  /** How deep the entry sits, from 1 at the top: what its indent and weight follow. */
  protected depthOf(unit: OrgUnit): number {
    return this.structure().position(unit.levelId);
  }

  protected belowOf(unit: OrgUnit): OrgLevel | null {
    return this.structure().below(unit.levelId);
  }

  protected nothingInside(level: OrgLevel): string {
    return this.structure().noneYet(level.id);
  }

  protected addWord(level: OrgLevel): string {
    return this.structure().add(level.id);
  }

  /** Reads the list; also "Try again". A read after a change keeps the list on show meanwhile. */
  protected read(): void {
    this.loadError.set(null);
    this.api.list().subscribe({
      next: ({ items }) => this.units.set(items),
      error: (error: unknown) => {
        this.units.set(null);
        this.loadError.set(error);
      },
    });
  }

  // ─── The inline form ──────────────────────────────────────────────────────

  protected startAdding(level: OrgLevel, parent: OrgUnit | null): void {
    this.open({ mode: 'add', level, parent });
  }

  protected startEditing(unit: OrgUnit): void {
    this.open({ mode: 'edit', unit });
  }

  private open(editing: Editing): void {
    if (this.busy()) return;
    this.editing.set(editing);
    this.editorErrors.set({});
    this.editorNotice.set(null);
    this.rowNotice.set(null);
  }

  protected stopEditing(): void {
    if (this.busy()) return;
    this.editing.set(null);
  }

  /** Whether the form adding below this parent (null: at the top) is the one open. */
  protected addingUnder(level: OrgLevel, parent: OrgUnit | null): boolean {
    const editing = this.editing();
    return (
      editing?.mode === 'add' &&
      editing.level.id === level.id &&
      (editing.parent?.id ?? null) === (parent?.id ?? null)
    );
  }

  protected editingNow(unit: OrgUnit): boolean {
    const editing = this.editing();
    return editing?.mode === 'edit' && editing.unit.id === unit.id;
  }

  protected addHeading(level: OrgLevel, parent: OrgUnit | null): string {
    return parent
      ? this.structure().addTo(level.id, orgUnitLabel(parent))
      : this.structure().add(level.id);
  }

  protected editHeading(unit: OrgUnit): string {
    return `${ORGANISATION.edit} ${orgUnitLabel(unit)}`;
  }

  /**
   * What the rename form opens on: one value for as long as the same entry is being
   * edited, so that a redraw never puts back what was typed over.
   */
  protected readonly editDraft = computed<OrgDraft>(() => {
    const editing = this.editing();
    return editing?.mode === 'edit'
      ? { name: editing.unit.name, code: editing.unit.code }
      : { name: '', code: '' };
  });

  protected submit(draft: OrgDraft): void {
    const editing = this.editing();
    if (!editing || this.busy()) return;
    const sent = cleaned(draft);
    this.busy.set(true);
    const call =
      editing.mode === 'add'
        ? this.api.add({
            levelId: editing.level.id,
            parentId: editing.parent?.id ?? null,
            ...sent,
          })
        : this.api.change(editing.unit.id, {
            ...sent,
            isActive: editing.unit.isActive,
          });
    call.subscribe({
      next: (unit) => {
        this.busy.set(false);
        this.editing.set(null);
        this.toasts.confirm(
          editing.mode === 'add'
            ? ORGANISATION.added(orgUnitLabel(unit))
            : ORGANISATION.saved,
        );
        this.read();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        const { fields, notice } = explainOrg(
          error,
          editing.mode === 'add'
            ? ORGANISATION.addFailed
            : ORGANISATION.saveFailed,
        );
        this.editorErrors.set(fields);
        this.editorNotice.set(notice);
      },
    });
  }

  // ─── Retiring, restoring and removing ─────────────────────────────────────

  /** Retires an active entry, restores a retired one. Nothing else changes. */
  protected toggleActive(unit: OrgUnit): void {
    if (this.rowBusy()) return;
    this.rowNotice.set(null);
    this.rowBusy.set(unit.id);
    const isActive = !unit.isActive;
    this.api
      .change(unit.id, { name: unit.name, code: unit.code, isActive })
      .subscribe({
        next: () => {
          this.rowBusy.set(null);
          this.toasts.confirm(
            (isActive ? ORGANISATION.restoredDone : ORGANISATION.retiredDone)(
              orgUnitLabel(unit),
            ),
          );
          this.read();
        },
        error: (error: unknown) =>
          this.refusedAt(unit, error, ORGANISATION.saveFailed),
      });
  }

  protected askToRemove(unit: OrgUnit): void {
    this.rowNotice.set(null);
    this.removing.set(unit);
  }

  /**
   * The dialog was confirmed: it goes, and the removal is sent. A refusal is said beside
   * the entry, where retiring it is offered instead.
   */
  protected remove(): void {
    const unit = this.removing();
    this.removing.set(null);
    if (!unit || this.rowBusy()) return;
    this.rowBusy.set(unit.id);
    this.api.remove(unit.id).subscribe({
      next: () => {
        this.rowBusy.set(null);
        this.toasts.confirm(ORGANISATION.removed(orgUnitLabel(unit)));
        this.read();
      },
      error: (error: unknown) =>
        this.refusedAt(unit, error, ORGANISATION.removeFailed),
    });
  }

  private refusedAt(unit: OrgUnit, error: unknown, general: string): void {
    this.rowBusy.set(null);
    const { notice } = explain(error, general);
    if (notice) {
      this.rowNotice.set({ id: unit.id, notice });
    }
  }

  protected noticeFor(unit: OrgUnit): Notice | null {
    const said = this.rowNotice();
    return said?.id === unit.id ? said.notice : null;
  }
}
