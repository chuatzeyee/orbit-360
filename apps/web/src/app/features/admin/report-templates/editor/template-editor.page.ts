import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  type DefinitionProblem,
  type ReportBlock,
  type ReportTemplateDefinition,
  type ReportTemplateId,
  commentsSayingNothingOf,
} from '@orbit360/contract';
import {
  BusyDirective,
  DialogComponent,
  EmptyStateComponent,
  FIELD,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SkeletonComponent,
  TabPanelComponent,
  TabsComponent,
} from '../../../../shared/ui';
import { PANELS, TEMPLATES, problemsWords, versionWords } from '../words';
import { BandsPanelComponent } from './bands-panel.component';
import { BlockListComponent } from './block-list.component';
import { BlockSettingsComponent } from './block-settings.component';
import { CompetenciesPanelComponent } from './competencies-panel.component';
import { replaceBlock } from './definition-edits';
import { FiguresPanelComponent } from './figures-panel.component';
import { LabelsPanelComponent } from './labels-panel.component';
import type { MayHoldChanges } from './leave.guard';
import { type Place, countByPanel, placeOf, problemsAt } from './problems';
import { PREVIEW } from '../preview/preview-words';
import { TemplatePreviewComponent } from '../preview/template-preview.component';
import { PublishDialogComponent } from './publish-dialog.component';
import { CopyrightLineComponent } from './copyright-line.component';
import { SayingNothingComponent } from './saying-nothing.component';
import { TemplateEditorStore } from './template-editor.store';

/**
 * One report template's editor: its name and description, then five
 * places as tabs: the blocks and the settings of the one chosen, *How figures are
 * worked out*, competencies and maps, bands, and group labels. Each tab counts its
 * problems, and every problem is said beside its setting and listed, each
 * a link to its place. Saving is explicit; publishing opens a dialog. A template with
 * no draft, and the standard report, are shown read only. Leaving with unsaved
 * changes asks first.
 */
@Component({
  selector: 'app-template-editor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [TemplateEditorStore],
  imports: [
    RouterLink,
    PAGE_HEADER,
    BusyDirective,
    DialogComponent,
    EmptyStateComponent,
    FIELD,
    IconComponent,
    IllustrationComponent,
    SkeletonComponent,
    TabsComponent,
    TabPanelComponent,
    BandsPanelComponent,
    BlockListComponent,
    BlockSettingsComponent,
    CompetenciesPanelComponent,
    FiguresPanelComponent,
    LabelsPanelComponent,
    PublishDialogComponent,
    CopyrightLineComponent,
    SayingNothingComponent,
    TemplatePreviewComponent,
  ],
  host: { '(window:beforeunload)': 'warnBeforeUnload($event)' },
  templateUrl: './template-editor.page.html',
  styleUrl: './template-editor.page.scss',
})
export class TemplateEditorPage implements MayHoldChanges {
  protected readonly store = inject(TemplateEditorStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly words = TEMPLATES;
  protected readonly panels = PANELS;
  protected readonly problemsWords = problemsWords;
  protected readonly panel = signal<string>('BLOCKS');
  protected readonly block = signal(1);
  protected readonly publishing = signal(false);
  protected readonly leaving = signal(false);
  private answerLeave: ((leave: boolean) => void) | null = null;

  protected readonly previewWord = PREVIEW.tab;
  /** Whether the preview tab has been opened; its pane is drawn from then on. */
  protected readonly previewSeen = signal(false);
  /** The version a read-only template previews; `null` for a draft. */
  protected readonly previewVersionId = computed(() => {
    const detail = this.store.detail();
    return detail && this.store.readOnly()
      ? (detail.versions[0]?.id ?? null)
      : null;
  });

  protected readonly detail = this.store.detail;
  protected readonly counts = computed(() =>
    countByPanel(this.store.problems()),
  );
  protected readonly lede = computed(() => {
    const detail = this.detail();
    if (!detail) return '';
    const scope = detail.survey
      ? `For ${detail.survey.title}`
      : TEMPLATES.forEverySurvey;
    const latest = detail.latestVersionNumber;
    if (!detail.draft) return `${scope}, ${versionWords(latest).toLowerCase()}`;
    return latest === null
      ? `${scope}, draft`
      : `${scope}, draft after version ${latest}`;
  });
  protected readonly nameError = computed(() =>
    problemsAt(this.store.problems(), 'name').join(' '),
  );
  protected readonly generalProblems = computed(() =>
    this.store
      .problems()
      .filter((p) => p.path === '' || p.path === 'description'),
  );
  protected readonly selectedBlock = computed(() => {
    const definition = this.store.definition();
    if (!definition) return 1;
    return Math.min(Math.max(0, this.block()), definition.blocks.length - 1);
  });

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('templateId') ?? '';
    this.store.load(id as ReportTemplateId);
    effect(() => {
      if (this.panel() === 'PREVIEW') this.previewSeen.set(true);
    });
  }

  protected edit(next: ReportTemplateDefinition): void {
    this.store.edit(() => next);
  }

  protected editBlock(index: number, block: ReportBlock): void {
    this.store.edit((d) => replaceBlock(d, index, block));
  }

  /**
   * The template-wide choice for comments that say nothing is shown while the
   * template has a Comments block, and also while it leaves them out or has a problem
   * there, so a setting left behind by a removed block can still be seen and undone.
   */
  protected sayingNothingShown(definition: ReportTemplateDefinition): boolean {
    return (
      definition.blocks.some((b) => b.kind === 'COMMENTS') ||
      commentsSayingNothingOf(definition) !== 'KEEP' ||
      problemsAt(this.store.problems(), 'commentsSayingNothing').length > 0
    );
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected countOf(place: Place): number | undefined {
    const count = this.counts()[place];
    return count > 0 ? count : undefined;
  }

  protected openPublish(): void {
    this.publishing.set(true);
  }

  protected publish(): void {
    const go = () => this.store.publish();
    if (this.store.dirty()) {
      this.store.save(go);
    } else {
      go();
    }
    this.publishing.set(false);
  }

  /** Opens the place of a problem and puts focus on its setting, or the nearest one shown. */
  protected goTo(problem: DefinitionProblem): void {
    this.publishing.set(false);
    const place = placeOf(problem.path);
    if (place.panel !== 'DETAILS') this.panel.set(place.panel);
    if (place.block !== null) this.block.set(place.block);
    afterNextRender(() => this.focusAt(problem.path), {
      injector: this.injector,
    });
  }

  private focusAt(path: string): void {
    const root = this.host.nativeElement;
    const tries = path
      .split('.')
      .map((_, i, all) => all.slice(0, all.length - i).join('.'));
    const target =
      tries
        .map((p) => root.querySelector<HTMLElement>(`[data-path="${p}"]`))
        .find((el) => el !== null) ??
      root.querySelector<HTMLElement>('input[name="name"]');
    const control = target?.matches('input, select, textarea, button')
      ? target
      : (target?.querySelector<HTMLElement>(
          'input, select, textarea, button',
        ) ?? target);
    control?.focus();
    control?.scrollIntoView?.({ block: 'center' });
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
