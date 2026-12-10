import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
  untracked,
} from '@angular/core';
import {
  DESIGN_LIMITS,
  PAGE_ALIGNS,
  PAGE_SHOW_WHENS,
  PAGE_TRANSITIONS,
  REPEAT_OVERS,
  REPEAT_WHEN_NONES,
  type DesignPage,
  type PageField,
  type RepeatOver,
  type RepeatRule,
} from '@orbit360/contract';
import { SwitchComponent } from '../../../../../shared/ui';
import { BuilderActions } from '../builder.actions';
import { BuilderStore } from '../builder.store';
import { settledPage } from '../model/settle';
import { CONTROLS, type Option, optionsOf } from '../ui/controls';
import {
  ALIGNS,
  REPEATS,
  SHOW_WHENS,
  TRANSITIONS,
  WHEN_NONES,
} from '../words';
import { ALIGN_HINTS } from '../words-place';
import { FieldPickerComponent } from './field-picker.component';

const NONE = 'NONE';
const SUBJECT_NAME = '{SUBJECT}';
const OWN_NAME = 'Untitled page';

/** The name a page takes when its repeat is set or taken away. */
function namedFor(page: DesignPage, over: RepeatOver | null): string {
  const names = /\{SUBJECT(_TEXT)?\}/.test(page.name);
  if (over === null) return names ? OWN_NAME : page.name;
  if (over !== 'QUESTION_WITH_COMMENTS' && page.name.includes('{SUBJECT_TEXT}')) {
    return SUBJECT_NAME;
  }
  return names ? page.name : SUBJECT_NAME;
}
const ALTERNATE_START: NonNullable<RepeatRule['alternate']> = {
  field: { kind: 'ROLE', role: 'RAISED' },
  transition: 'RISE',
};

/**
 * The settings of a page: its name and chapter, when it is in the report,
 * what it repeats over, and its look (the field it stands on and where its
 * content is anchored).
 */
@Component({
  selector: 'app-page-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CONTROLS, FieldPickerComponent, SwitchComponent],
  template: `
    @let p = page();
    @if (part() === 'PAGE') {
      <section class="bgrp" aria-labelledby="pg-name">
        <h3 class="bgrp-h" id="pg-name">Name</h3>
        @if (p.repeat; as rule) {
          <app-b-select
            label="Named"
            [options]="namings(rule.over)"
            [value]="bySubject(p) ? 'SUBJECT' : 'OWN'"
            [hint]="bySubject(p) ? 'Readers see the name of each one on its page' : 'Every page of the repeat is called the same'"
            (changed)="setNaming($event)"
          />
        }
        @if (!bySubject(p)) {
          <app-b-text
            label="Name of the page"
            [value]="p.name"
            [max]="limits.pageNameLength"
            (changed)="set({ name: $event }, 'name')"
          />
        }
        <app-b-text
          label="Chapter"
          hint="Neighbouring pages with one chapter are grouped"
          [value]="p.chapter"
          [max]="limits.chapterLength"
          (changed)="set({ chapter: $event }, 'chapter')"
        />
      </section>
      <section class="bgrp" aria-labelledby="pg-when">
        <h3 class="bgrp-h" id="pg-when">In the report</h3>
        <app-b-select
          label="Shown"
          [options]="showWhens"
          [value]="p.showWhen"
          (changed)="set({ showWhen: $event })"
        />
        <app-b-select
          label="Repeat this page for"
          [options]="repeats"
          [value]="p.repeat?.over ?? none"
          (changed)="setRepeat($event)"
        />
        @if (p.repeat; as rule) {
          <app-b-select
            label="Where there is none"
            [options]="whenNones"
            [value]="rule.whenNone"
            (changed)="setRule({ whenNone: $any($event) })"
          />
          <app-switch
            label="Every second page looks different"
            [checked]="rule.alternate !== null"
            (checkedChange)="setRule({ alternate: $event ? alternateStart : null })"
          />
          @if (rule.alternate; as alternate) {
            <app-field-picker
              label="Field of every second page"
              [field]="alternate.field"
              (changed)="setRule({ alternate: { field: $event, transition: alternate.transition } })"
            />
            <app-b-select
              label="Its transition"
              [options]="transitions"
              [value]="alternate.transition"
              (changed)="setRule({ alternate: { field: alternate.field, transition: $any($event) } })"
            />
          }
        }
      </section>
    } @else {
      <section class="bgrp" aria-labelledby="pg-field">
        <h3 class="bgrp-h" id="pg-field">Field colour</h3>
        <app-field-picker [field]="p.field" (changed)="setField($event)" />
      </section>
      <section class="bgrp" aria-labelledby="pg-align">
        <h3 class="bgrp-h" id="pg-align">Layout</h3>
        <app-b-select
          label="Content sits at"
          [options]="aligns"
          [value]="p.align"
          [hint]="alignHints[p.align]"
          (changed)="set({ align: $event })"
        />
      </section>
    }
  `,
  styleUrl: './plain-panel.scss',
})
export class PageSettingsComponent {
  readonly page = input.required<DesignPage>();
  /** Which of the page's tabs this is. */
  readonly part = input.required<'PAGE' | 'LOOK'>();

  private readonly actions = inject(BuilderActions);
  private readonly store = inject(BuilderStore);

  protected readonly limits = DESIGN_LIMITS;
  protected readonly none = NONE;
  protected readonly alternateStart = ALTERNATE_START;
  protected readonly showWhens = optionsOf(PAGE_SHOW_WHENS, SHOW_WHENS);
  protected readonly whenNones = optionsOf(REPEAT_WHEN_NONES, WHEN_NONES);
  protected readonly transitions = optionsOf(PAGE_TRANSITIONS, TRANSITIONS);
  protected readonly aligns = optionsOf(PAGE_ALIGNS, ALIGNS);
  protected readonly repeats: readonly Option[] = [
    { value: NONE, label: 'Not repeated' },
    ...REPEAT_OVERS.map((value) => ({ value, label: REPEATS[value] })),
  ];

  protected readonly alignHints = ALIGN_HINTS;

  constructor() {
    // A new page: its name takes the focus, selected, to be typed over.
    const host: ElementRef<HTMLElement> = inject(ElementRef);
    afterRenderEffect(() => {
      const ask = this.store.focusOn();
      if (!ask?.name || this.part() !== 'PAGE') return;
      const box = host.nativeElement.querySelector<HTMLInputElement>(
        'app-b-text input',
      );
      if (box) {
        box.focus();
        box.select();
        untracked(() => this.store.focusOn.set(null));
      }
    });
  }

  /** Whether a repeating page is named after what it repeats for, and by nothing else. */
  protected bySubject(page: DesignPage): boolean {
    return page.repeat !== null && page.name.trim() === SUBJECT_NAME;
  }

  protected namings(over: RepeatOver): readonly Option[] {
    return [
      { value: 'SUBJECT', label: `After ${REPEATS[over].toLowerCase()}` },
      { value: 'OWN', label: 'By a name of its own' },
    ];
  }

  protected setNaming(value: string): void {
    this.set({ name: value === 'SUBJECT' ? SUBJECT_NAME : OWN_NAME });
  }

  protected set(change: object, key?: string): void {
    this.actions.changePage(
      (page) => ({ ...page, ...change }) as DesignPage,
      key,
    );
  }

  protected setField(field: PageField): void {
    this.actions.changePage((page) => ({ ...page, field }), 'field');
  }

  /** The repeat of the page; its blocks are settled for it, so a query of the subject never outlives its repeat. */
  protected setRepeat(value: string): void {
    const over = value === NONE ? null : (value as RepeatOver);
    this.actions.changePage((page) =>
      settledPage(
        {
          ...page,
          // A repeating page is named after what it repeats for unless the designer says otherwise; a page that
          // no longer repeats cannot keep a name that stands for its subject.
          name: namedFor(page, over),
          repeat:
            over === null
              ? null
              : {
                  over,
                  whenNone: page.repeat?.whenNone ?? 'SKIP',
                  alternate: page.repeat?.alternate ?? null,
                },
          // A block's own repeat gives way to its page's.
          blocks:
            over === null
              ? page.blocks
              : page.blocks.map((block) =>
                  block.repeat === null ? block : { ...block, repeat: null },
                ),
        },
        this.store.sections(),
      ),
    );
  }

  protected setRule(change: Partial<RepeatRule>): void {
    this.actions.changePage((page) =>
      page.repeat ? { ...page, repeat: { ...page.repeat, ...change } } : page,
    );
  }
}
