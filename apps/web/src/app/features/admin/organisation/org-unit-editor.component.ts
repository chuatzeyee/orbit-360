import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  ORG_UNIT_CODE_MAX_LENGTH,
  ORG_UNIT_NAME_MAX_LENGTH,
} from '@orbit360/contract';
import {
  BusyDirective,
  FIELD,
  IconComponent,
  uniqueName,
} from '../../../shared/ui';
import type { Notice } from '../users/people-messages';
import {
  type DraftField,
  type OrgDraft,
  draftProblems,
} from './organisation-tree';
import { ORGANISATION } from './organisation-words';

/**
 * The inline form that adds an entry or renames and recodes one: a name
 * and a code, saved or cancelled in place. What is plainly missing is said here; the
 * page passes in what the server refused, beside its field or as an alert, and what
 * was typed is kept through a refusal. Focus starts on the name.
 */
@Component({
  selector: 'app-org-unit-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BusyDirective, FIELD, IconComponent],
  template: `
    <form
      class="editor"
      novalidate
      [attr.aria-labelledby]="headingId"
      (submit)="$event.preventDefault(); save()"
      (keydown.escape)="cancelled.emit()"
    >
      <p class="item editor-h" [id]="headingId">{{ heading() }}</p>
      @if (notice(); as notice) {
        <div class="alert" role="alert">
          <app-icon name="warning" />
          <div>
            <p class="alert-title">{{ notice.title }}</p>
            <p>{{ notice.next }}</p>
          </div>
        </div>
      }
      <div class="editor-fields">
        <app-field
          icon="title"
          [label]="words.name"
          [error]="shown().name ?? ''"
          [required]="true"
        >
          <input
            #nameInput
            appFieldControl
            name="name"
            autocomplete="off"
            [attr.maxlength]="nameMax"
            [value]="draft().name"
            (input)="typed('name', $event)"
          />
        </app-field>
        <app-field
          icon="category"
          [label]="words.code"
          [hint]="words.codeHint"
          [error]="shown().code ?? ''"
          [required]="true"
        >
          <input
            appFieldControl
            name="code"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            [attr.maxlength]="codeMax"
            [value]="draft().code"
            (input)="typed('code', $event)"
          />
        </app-field>
      </div>
      <div class="editor-actions">
        <button type="submit" class="btn primary sm" [appBusy]="busy()">
          <app-icon name="save" [size]="16" />{{ saveLabel() }}
        </button>
        <button
          type="button"
          class="btn quiet sm"
          [disabled]="busy()"
          (click)="cancelled.emit()"
        >
          {{ words.cancel }}
        </button>
      </div>
    </form>
  `,
  styleUrl: './org-unit-editor.component.scss',
})
export class OrgUnitEditorComponent {
  /** What the form does: "Add Branch to DELIVERY", "Rename Infrastructure (INF)". */
  readonly heading = input.required<string>();
  readonly saveLabel = input<string>(ORGANISATION.save);
  /** The name and the code it opens on. */
  readonly initial = input<OrgDraft>({ name: '', code: '' });
  /** What the server refused, beside each field. */
  readonly errors = input<Partial<Record<DraftField, string>>>({});
  readonly notice = input<Notice | null>(null);
  readonly busy = input(false);
  readonly submitted = output<OrgDraft>();
  readonly cancelled = output<void>();

  protected readonly words = ORGANISATION;
  protected readonly nameMax = ORG_UNIT_NAME_MAX_LENGTH;
  protected readonly codeMax = ORG_UNIT_CODE_MAX_LENGTH;
  protected readonly headingId = uniqueName('org-editor');

  protected readonly draft = linkedSignal(() => this.initial());
  /** What was found missing or malformed at the last save; cleared by the next. */
  private readonly problems = signal<Partial<Record<DraftField, string>>>({});
  /** The form's own findings first; otherwise the server's. */
  protected readonly shown = computed(() =>
    Object.keys(this.problems()).length > 0 ? this.problems() : this.errors(),
  );

  private readonly nameInput =
    viewChild<ElementRef<HTMLInputElement>>('nameInput');

  constructor() {
    afterNextRender(() => this.nameInput()?.nativeElement.focus());
  }

  protected typed(field: DraftField, event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.draft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected save(): void {
    if (this.busy()) {
      return;
    }
    const problems = draftProblems(this.draft());
    this.problems.set(problems);
    if (Object.keys(problems).length === 0) {
      this.submitted.emit(this.draft());
    }
  }
}
