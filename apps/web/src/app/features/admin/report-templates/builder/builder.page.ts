import { TourComponent } from '../../../onboarding/tour/tour.component';
import { REPORT_BUILDER_TOUR } from '../../../onboarding/tour/tours';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  assistImport,
  assistPrompts,
  reportDesignCheckCheckDesign as designCheck,
} from '@orbit360/engine';
import {
  PromptPasteComponent,
  type PromptField,
} from '../../../../shared/assist/prompt-paste.component';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { DefinitionProblem, ReportTemplateId } from '@orbit360/contract';
import {
  BusyDirective,
  DialogComponent,
  EmptyStateComponent,
  IconComponent,
  SkeletonComponent,
} from '../../../../shared/ui';
import { BuilderActions } from './builder.actions';
import { BuilderStore } from './builder.store';
import { pageNameOf } from './canvas/block-names';
import { CanvasView, scaleOf } from './canvas/canvas-view';
import { CanvasComponent } from './canvas/canvas.component';
import { InspectorComponent } from './inspector/inspector.component';
import type { MayHoldChanges } from './leave.guard';
import { AddBlockComponent } from './palette/add-block.component';
import { PagesListComponent } from './pages/pages-list.component';
import { BuilderData, rememberedSource } from './preview/builder-data';
import { NeuePreviewComponent } from './preview/neue-preview.component';
import { ResultsDialogComponent } from './preview/results-dialog.component';
import { placeOfProblem } from './problems/problem-paths';
import { ProblemsPanelComponent } from './problems/problems-panel.component';
import { PublishDialogComponent } from './publish-dialog.component';
import { GlyphComponent } from './ui/glyph.component';
import { BUILDER, EXAMPLES } from './words';
import { PLACE_WORDS } from './words-place';

/** Where typing belongs to the control, so the builder's own keys stand aside. */
const TYPING = 'input, textarea, select, [contenteditable="true"]';

/**
 * The report builder: one workspace that takes the whole window. A bar
 * across the top holds the name and what is done to the whole design; the
 * pages stand on the left, the page chosen is drawn in the middle as a
 * reader would see it, and the settings of what is chosen stand on the
 * right. Saving is explicit; leaving with changes not saved asks first.
 */
@Component({
  selector: 'app-builder-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [BuilderData, BuilderStore, BuilderActions, CanvasView],
  imports: [
    PromptPasteComponent,
    TourComponent,
    RouterLink,
    AddBlockComponent,
    BusyDirective,
    CanvasComponent,
    DialogComponent,
    EmptyStateComponent,
    GlyphComponent,
    IconComponent,
    InspectorComponent,
    NeuePreviewComponent,
    PagesListComponent,
    ProblemsPanelComponent,
    PublishDialogComponent,
    ResultsDialogComponent,
    SkeletonComponent,
  ],
  host: {
    '(window:beforeunload)': 'warnBeforeUnload($event)',
    '(window:keydown)': 'key($event)',
  },
  templateUrl: './builder.page.html',
  styleUrl: './builder.page.scss',
})
export class BuilderPage implements MayHoldChanges {
  /** What a prompt for a design is written from. No field takes a person's name. */
  protected readonly promptFields: readonly PromptField[] = [
    { key: 'look', label: 'Look', kind: 'text', value: '', required: true },
    { key: 'pages', label: 'Pages', kind: 'number', value: '4' },
    { key: 'colours', label: 'Colours', kind: 'text', value: '' },
  ];
  protected readonly promptOf = (
    values: Readonly<Record<string, string>>,
  ): string =>
    assistPrompts.designPrompt({
      look: values['look'] ?? '',
      pages: Number(values['pages']),
      colours: (values['colours'] ?? '').split(/[\s,]+/),
    });
  /** A colour that is not a hash and six digits is said, never left out of the prompt unsaid. */
  protected readonly refusePrompt = (
    values: Readonly<Record<string, string>>,
  ): string =>
    assistPrompts.coloursNotTaken(values['colours'] ?? '').length > 0
      ? 'Colours as a hash and six digits, #1a2b3c'
      : '';
  /** A pasted design goes through the engine's own check, and in as one edit that Undo takes back. */
  protected readonly takeDesign = (text: string): readonly string[] => {
    const json = assistImport.jsonOf(text, assistImport.IMPORT_LIMITS.designBytes);
    if (!json.ok) {
      return assistImport.plainProblems(json.problems);
    }
    const checked = designCheck.checkDesign(json.value);
    if (!checked.ok) {
      return assistImport.plainProblems(checked.problems.slice(0, 20));
    }
    this.store.edit(() => checked.design);
    return [];
  };

  protected readonly store = inject(BuilderStore);
  protected readonly actions = inject(BuilderActions);

  protected readonly view = inject(CanvasView);

  protected readonly words = BUILDER;
  protected readonly tour = REPORT_BUILDER_TOUR;

  protected readonly place = PLACE_WORDS;
  /** The size the page is drawn at, as a whole percentage. */
  protected readonly percent = computed(
    () => `${Math.round(scaleOf(this.view.zoom(), this.view.fit()) * 100)}%`,
  );
  protected readonly pageName = pageNameOf;
  protected readonly adding = signal(false);
  protected readonly choosing = signal(false);
  protected readonly previewing = signal(false);
  protected readonly publishing = signal(false);
  protected readonly leaving = signal(false);
  private answerLeave: ((leave: boolean) => void) | null = null;
  private readonly nameBox = viewChild<ElementRef<HTMLInputElement>>('name');

  /** What the results in hand are, in a few words, for the control that changes them. */
  protected readonly resultsWords = computed(() => {
    const data = this.store.data.state();
    if (data.kind === 'LOADING') return 'Loading results';
    if (data.kind !== 'READY') return 'Choose results';
    return data.source.kind === 'EXAMPLE'
      ? EXAMPLES[data.source.example]
      : data.report.ratee.displayName;
  });
  protected readonly canPreview = computed(
    () => this.store.resolved() !== null,
  );
  protected readonly nameError = computed(
    () =>
      this.store.problems().find(({ path }) => path === 'name')?.message ?? '',
  );

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('templateId') ?? '';
    this.store.load(id as ReportTemplateId);

    // A design for any questionnaire is drawn at once with sample results. One for a
    // single questionnaire needs a person's results, which are asked for, never taken.
    effect(() => {
      const design = this.store.design();
      const detail = this.store.detail();
      if (!design || !detail) return;
      untracked(() => {
        if (this.store.data.state().kind !== 'NONE') return;
        // What was chosen before in this session is drawn with again.
        const source =
          rememberedSource(detail.id) ??
          (detail.scope === 'SURVEY'
            ? null
            : ({ kind: 'EXAMPLE', example: 'FIVE_SECTIONS' } as const));
        if (source) this.store.data.read(design, source, detail.id);
      });
    });
  }

  protected key(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    // The zoom of the canvas, in place of the browser's own, which would scale the builder itself.
    if (key === '=' || key === '+' || key === '-' || key === '0') {
      event.preventDefault();
      if (key === '0') this.view.zoom.set('FIT');
      else this.view.step(key === '-' ? -1 : 1);
      return;
    }
    if (key === 's') {
      event.preventDefault();
      if (this.store.dirty()) this.store.save();
      return;
    }
    // In a field, undo belongs to the field.
    if ((event.target as HTMLElement | null)?.closest?.(TYPING)) return;
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) this.store.redo();
      else this.store.undo();
    }
  }

  protected rename(event: Event): void {
    this.store.rename((event.target as HTMLInputElement).value);
  }

  protected publish(): void {
    const go = () => this.store.publish();
    if (this.store.dirty()) this.store.save(go);
    else go();
    this.publishing.set(false);
  }

  /** Goes to where a problem is put right: its page, its block and the tab that holds its setting. */
  protected goTo(problem: DefinitionProblem): void {
    this.publishing.set(false);
    const design = this.store.design();
    if (!design) return;
    const place = placeOfProblem(problem.path, design);
    if (place.panel === 'NAME') {
      this.nameBox()?.nativeElement.focus();
      return;
    }
    if (place.panel === 'THEME') {
      this.store.side.set('THEME');
      return;
    }
    if (place.page !== null) this.store.select(place.page, place.blockId);
    if (place.panel !== 'DATA' && place.panel !== 'DESIGN') {
      this.store.tab.set(place.panel);
    }
  }

  confirmLeave(): boolean | Promise<boolean> {
    if (!this.store.dirty()) return true;
    this.leaving.set(true);
    return new Promise((resolve) => (this.answerLeave = resolve));
  }

  protected answerLeaving(leave: boolean): void {
    this.leaving.set(false);
    this.answerLeave?.(leave);
    this.answerLeave = null;
  }

  /** The leave dialog closed by Escape or its way back: stay. */
  protected leaveClosed(open: boolean): void {
    if (!open && this.answerLeave) this.answerLeaving(false);
  }

  protected warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.store.dirty()) event.preventDefault();
  }
}
