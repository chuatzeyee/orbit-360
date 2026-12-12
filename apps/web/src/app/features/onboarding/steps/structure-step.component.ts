import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { StructureEditorComponent } from '../../admin/organisation/structure/structure-editor.component';
import { SetupDrafts } from '../setup-drafts';
import { StructureDiagramComponent } from '../visuals/structure-diagram.component';
import type { WizardStep } from './wizard-step';

/**
 * How the organisation is structured: its own levels, from none to six, each
 * named in its own words. Three shapes to start from; every name can be typed
 * over. Continue saves what is shown, no levels included, so the organisation
 * has decided either way. It is the editor of Organisation settings, where
 * the levels can be changed later, beside a drawing of what is being typed.
 * Names that were typed are never dropped: Skip saves them where they can be
 * saved, and a step left any other way shows them again when it is come back to.
 */
@Component({
  selector: 'app-setup-structure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StructureEditorComponent, StructureDiagramComponent],
  template: `
    <div class="vis plain keep">
      <app-structure-diagram
        [levels]="editor()?.levels() ?? []"
        [flat]="editor()?.flat() ?? false"
      />
    </div>
    <div class="fields">
      <app-structure-editor [shapes]="true" [bare]="true" [draft]="draft" />
    </div>
  `,
  styleUrl: './step.scss',
})
export class StructureStepComponent implements WizardStep {
  private readonly drafts = inject(SetupDrafts, { optional: true });
  protected readonly editor = viewChild(StructureEditorComponent);
  /** What was typed here before and not saved. */
  protected readonly draft = this.drafts?.structure ?? null;

  constructor() {
    const drafts = this.drafts;
    if (drafts) {
      inject(DestroyRef).onDestroy(() => {
        drafts.structure = this.editor()?.draftNow() ?? null;
      });
    }
  }

  /** No levels is an answer too: there is always something to carry on with. */
  readonly ready = computed(() => true);
  readonly busy = computed(() => this.editor()?.busy() ?? false);

  carryOn(): Promise<boolean> {
    return this.editor()?.save() ?? Promise.resolve(false);
  }

  /** Skip: names that were typed are saved if they can be; a shape that was only looked at is not. */
  async passOver(): Promise<void> {
    const editor = this.editor();
    if (editor?.edited()) {
      await editor.save();
    }
  }
}
