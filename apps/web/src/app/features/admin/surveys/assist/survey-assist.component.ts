import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { SaveSurveyDraftRequest } from '@orbit360/contract';
import {
  assistImport,
  assistPrompts,
  assistQuestionnaireNotes,
  assistStarters,
} from '@orbit360/engine';
import {
  PromptPasteComponent,
  type PromptField,
} from '../../../../shared/assist/prompt-paste.component';
import { DialogComponent, IconComponent } from '../../../../shared/ui';
import { newKey, type SurveyDraft } from '../draft/draft-model';
import { SurveyDraftStore } from '../survey-draft.store';

type Content = Omit<SaveSurveyDraftRequest, 'editCounter'>;

/** A whole questionnaire as the wizard's working copy: every item given a key of the browser's own. */
export function keyed(content: Content): SurveyDraft {
  return {
    ...content,
    sections: content.sections.map((section) => ({
      ...section,
      key: newKey(),
      questions: section.questions.map((question) =>
        question.type === 'MCQ'
          ? {
              ...question,
              key: newKey(),
              options: question.options.map((option) => ({
                ...option,
                key: newKey(),
              })),
            }
          : { ...question, key: newKey() },
      ),
    })),
  };
}

const FIELDS: readonly PromptField[] = [
  { key: 'role', label: 'Role reviewed', kind: 'text', value: '', required: true },
  { key: 'values', label: 'What matters here', kind: 'text', value: '', required: true },
  { key: 'count', label: 'Rating questions', kind: 'number', value: '12' },
];

/**
 * Help with a questionnaire, all of it on the device: a starter to begin
 * from, a check of the wording, a prompt to copy and a result to paste.
 */
@Component({
  selector: 'app-survey-assist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, IconComponent, PromptPasteComponent],
  template: `
    <div class="assist" role="group" aria-label="Assist">
      <label class="pick">
        <span>Start from</span>
        <select name="starter" data-tour="survey-start" #starter (change)="start(starter)">
          <option value="">{{ empty() ? 'Blank' : 'Choose' }}</option>
          @for (key of starters; track key) {
            <option [value]="key">{{ starterName[key] }}</option>
          }
        </select>
      </label>
      <span class="grow"></span>
      <button type="button" class="btn quiet sm" [disabled]="empty()" (click)="check()">
        <app-icon name="check" [size]="16" />Check
      </button>
      <app-prompt-paste
        [fields]="fields"
        [promptOf]="promptOf"
        [take]="take"
        [replaces]="empty() ? '' : 'This replaces every section and question.'"
      />
    </div>
    <app-dialog
      heading="Replace the questionnaire?"
      confirmLabel="Replace"
      backLabel="Keep it"
      kind="danger"
      [open]="asked() !== null"
      (openChange)="$event || asked.set(null)"
      (confirmed)="startOver()"
    >
      <p>This replaces every section and question.</p>
    </app-dialog>
    @if (notes(); as notes) {
      <ul class="notes" aria-live="polite" data-testid="questionnaire-notes">
        @for (note of notes; track $index) {
          <li>
            @if (note.at; as at) {
              <span class="at">{{ at.section + 1 }}.{{ at.question + 1 }}</span>
            }
            {{ note.label }}
          </li>
        } @empty {
          <li class="none">Nothing found</li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      margin-bottom: var(--space-5);
    }
    .assist {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
    }
    .grow {
      flex: 1;
    }
    .pick {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--type-label);
    }
    select {
      min-height: var(--control-h-sm);
      padding: 0 var(--space-3);
      border: var(--border-control);
      border-radius: var(--radius-control);
      background: var(--paper);
      color: var(--ink);
      font: inherit;
    }
    // On a phone: where to start from, then three equal buttons in one row.
    @media (max-width: 720px) {
      .assist {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .pick {
        grid-column: 1 / -1;
      }
      .pick select {
        flex: 1;
        min-width: 0;
      }
      .grow {
        display: none;
      }
      .assist .btn,
      .assist ::ng-deep app-prompt-paste > .btn {
        width: 100%;
        padding-inline: var(--space-1);
        white-space: normal;
      }
      .assist ::ng-deep .btn app-icon {
        display: none;
      }
    }
    .notes {
      display: grid;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .notes li {
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
    }
    .notes .none {
      padding-left: 0;
      background: none;
      color: var(--ink-3);
    }
    .at {
      margin-right: var(--space-2);
      color: var(--ink-3);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class SurveyAssistComponent {
  private readonly store = inject(SurveyDraftStore);

  protected readonly starters = assistStarters.STARTER_KEYS;
  protected readonly starterName = assistStarters.STARTER_NAMES;
  protected readonly fields = FIELDS;
  protected readonly notes = signal<
    readonly assistQuestionnaireNotes.QuestionNote[] | null
  >(null);
  protected readonly empty = computed(
    () => this.store.draft().sections.length === 0,
  );

  protected readonly promptOf = (
    values: Readonly<Record<string, string>>,
  ): string =>
    assistPrompts.questionnairePrompt({
      role: values['role'] ?? '',
      values: values['values'] ?? '',
      count: Number(values['count']),
    });

  protected readonly take = (text: string): readonly string[] => {
    const pasted = assistImport.pastedQuestionnaire(text);
    if (!pasted.ok) {
      return assistImport.plainProblems(pasted.problems);
    }
    this.replace(pasted.value);
    return [];
  };

  /** The starter chosen over a questionnaire that already holds work: asked about before it replaces. */
  protected readonly asked = signal<assistStarters.StarterKey | null>(null);

  /** The list stays where it is: a starter can be chosen again, and over work only after a question. */
  protected start(select: HTMLSelectElement): void {
    const key = assistStarters.STARTER_KEYS.find((each) => each === select.value);
    select.value = '';
    if (!key) {
      return;
    }
    if (this.empty()) {
      this.replace(assistStarters.starterDraft(key));
    } else {
      this.asked.set(key);
    }
  }

  protected startOver(): void {
    const key = this.asked();
    this.asked.set(null);
    if (key) {
      this.replace(assistStarters.starterDraft(key));
    }
  }

  protected check(): void {
    this.notes.set(assistQuestionnaireNotes.questionnaireNotes(this.store.draft()));
  }

  private replace(content: Content): void {
    this.store.edit(() => keyed(content));
    this.notes.set(null);
  }
}
