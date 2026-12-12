import { SiteSettingsStore } from '../../../../../core/site/site-settings.store';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  ANONYMITY_VARIANTS as ANONYMITY_VARIANT_LIST,
  DESIGN_LIMITS,
  DESIGN_MERGE_FIELDS,
  HEADING_LEVELS as HEADING_LEVEL_LIST,
  KEY_VARIANTS as KEY_VARIANT_LIST,
  PAGE_NUMBER_FORMATS as PAGE_NUMBER_FORMAT_LIST,
  RATER_GROUP_TYPES,
  isDesignMergeField,
  type DesignBlock,
  type DesignFact,
  type DesignMergeField,
  type RaterGroupType,
  type ReportRichText,
  type RichTextDocument,
} from '@orbit360/contract';
import { IconComponent, SwitchComponent } from '../../../../../shared/ui';
import { RichTextEditorComponent } from '../../../../../shared/ui/rich-text/rich-text-editor.component';
import {
  withFieldParts,
  withFieldText,
} from '../../../../../shared/ui/rich-text/rich-text-fields';
import { BuilderActions } from '../builder.actions';
import { CONTROLS, type Option, optionsOf } from '../ui/controls';
import {
  ANONYMITY_VARIANTS,
  GROUPS,
  HEADING_LEVELS,
  KEY_VARIANTS,
  FACT_LABELS,
  MERGE_FIELDS,
  withUnitWord,
  PAGE_NUMBER_FORMATS,
} from '../words';

const ALL = 'ALL';
const CHOSEN = 'CHOSEN';

/**
 * What a block says: the words of a heading, the formatted text with facts
 * of the report set inside it, the facts of a list, the variant of a key or
 * of the account of anonymity. A fact is put in from a list and never typed
 * by its name. The words of the account and of a result that is not shown
 * are the report's own and are not offered here.
 */
@Component({
  selector: 'app-block-content',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CONTROLS, IconComponent, RichTextEditorComponent, SwitchComponent],
  templateUrl: './block-content.component.html',
  styleUrl: './block-content.component.scss',
})
export class BlockContentComponent {
  readonly block = input.required<DesignBlock>();

  private readonly actions = inject(BuilderActions);

  protected readonly limits = DESIGN_LIMITS;
  protected readonly groups = RATER_GROUP_TYPES;
  protected readonly groupNames = GROUPS;
  protected readonly all = ALL;
  protected readonly chosen = CHOSEN;
  protected readonly levels = optionsOf(HEADING_LEVEL_LIST, HEADING_LEVELS);
  protected readonly anonymity = optionsOf(
    ANONYMITY_VARIANT_LIST,
    ANONYMITY_VARIANTS,
  );
  protected readonly keys = optionsOf(KEY_VARIANT_LIST, KEY_VARIANTS);
  protected readonly numbers = optionsOf(
    PAGE_NUMBER_FORMAT_LIST,
    PAGE_NUMBER_FORMATS,
  );
  /** The organisation's own word for the entry beside a name, wherever a field is named. */
  private readonly unitWord = inject(SiteSettingsStore).words().one();
  private readonly mergeFields = withUnitWord(MERGE_FIELDS, this.unitWord);
  protected readonly fieldOptions = optionsOf(
    DESIGN_MERGE_FIELDS,
    this.mergeFields,
  );
  protected readonly insertOptions: readonly Option[] = [
    { value: '', label: 'Insert a field' },
    ...this.fieldOptions,
  ];
  /** The fields as the text editor offers them. */
  protected readonly editorFields = DESIGN_MERGE_FIELDS.map((name) => ({
    name,
    label: this.mergeFields[name],
  }));
  protected readonly whichGroups: readonly Option[] = [
    { value: ALL, label: 'Every group' },
    { value: CHOSEN, label: 'Those chosen' },
  ];

  /** The formatted text as the editor takes it: each field as its name inside the words. */
  protected readonly editable = computed<RichTextDocument>(() => {
    const block = this.block();
    return block.kind === 'RICH_TEXT'
      ? withFieldText(block.doc)
      : { type: 'doc', content: [] };
  });
  protected readonly repeat = computed(() =>
    this.actions.repeatOf(this.block()),
  );
  protected readonly commentQuestions = computed<readonly Option[]>(() => [
    { value: ALL, label: 'Every question with comments' },
    ...(this.repeat() === 'QUESTION_WITH_COMMENTS'
      ? [{ value: 'SUBJECT', label: 'The question of this page' }]
      : []),
  ]);
  protected readonly commentQuestionsValue = computed(() => {
    const block = this.block();
    return block.kind === 'COMMENTS' && block.questions === 'SUBJECT'
      ? 'SUBJECT'
      : ALL;
  });

  /** A change of the block's own settings. With a key, typing is one step of the history. */
  protected set(change: object, key?: string): void {
    this.actions.changeBlock(
      this.block().id,
      (block) => ({ ...block, ...change }) as DesignBlock,
      key,
    );
  }

  protected setDoc(document: RichTextDocument): void {
    const doc: ReportRichText = withFieldParts(document, isDesignMergeField);
    this.set({ doc }, 'doc');
  }

  // ─── Facts ────────────────────────────────────────────────────────────────

  protected setFact(
    facts: readonly DesignFact[],
    at: number,
    change: Partial<DesignFact>,
  ): void {
    this.set(
      {
        facts: facts.map((fact, index) =>
          index === at ? { ...fact, ...change } : fact,
        ),
      },
      `facts.${at}`,
    );
  }

  /** A heading with a fact put in: in place of the word a new heading starts with, else after what is written, a space between. */
  protected withFact(text: string, field: string): string {
    const words = text.trim();
    return words === '' || words === 'Heading'
      ? `{${field}}`
      : `${words} {${field}}`;
  }

  protected addFact(facts: readonly DesignFact[]): void {
    const used = new Set(facts.map(({ field }) => field));
    // The name of the person is a page's title already, so it is the last fact offered.
    const field: DesignMergeField =
      DESIGN_MERGE_FIELDS.find(
        (each) => !used.has(each) && each !== 'RATEE_NAME',
      ) ?? 'RATEE_NAME';
    this.set({ facts: [...facts, { label: withUnitWord(FACT_LABELS, this.unitWord)[field], field }] });
  }

  protected removeFact(facts: readonly DesignFact[], at: number): void {
    if (facts.length > 1) {
      this.set({ facts: facts.filter((_, index) => index !== at) });
    }
  }

  // ─── Comments ─────────────────────────────────────────────────────────────

  protected setWhichGroups(value: string): void {
    this.set({ groups: value === ALL ? null : [...RATER_GROUP_TYPES] });
  }

  protected toggleGroup(
    held: readonly RaterGroupType[],
    group: RaterGroupType,
    on: boolean,
  ): void {
    const groups = RATER_GROUP_TYPES.filter((each) =>
      each === group ? on : held.includes(each),
    );
    if (groups.length > 0) this.set({ groups });
  }

  // ─── The lines of a mark ──────────────────────────────────────────────────

  protected setLine(lines: readonly string[], at: number, text: string): void {
    this.set(
      { lines: lines.map((line, index) => (index === at ? text : line)) },
      `lines.${at}`,
    );
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }
}
