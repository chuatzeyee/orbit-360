import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import {
  isRichTextLink,
  type RichTextBlock,
  type RichTextDocument,
  type RichTextRun,
} from '@orbit360/contract';

/** A run as it is drawn: its words, and what stands on them. */
interface RunView {
  readonly text: string;
  readonly bold: boolean;
  readonly italic: boolean;
  /** The address of its link, already known to be one a link may have; otherwise `null`. */
  readonly href: string | null;
  /** A place on the web opens in a new tab; an address to write to does not. */
  readonly newTab: boolean;
}

type BlockView =
  | { readonly kind: 'h2' | 'h3' | 'p'; readonly runs: readonly RunView[] }
  | {
      readonly kind: 'ul' | 'ol';
      readonly items: readonly (readonly (readonly RunView[])[])[];
    };

function runView(run: RichTextRun): RunView {
  const marks = run.marks ?? [];
  const link = marks.find((mark) => mark.type === 'link');
  // The rule is applied again here, whatever was stored: a link that is not
  // http, https or mailto is drawn as plain words.
  const href = link && isRichTextLink(link.attrs.href) ? link.attrs.href : null;
  return {
    text: run.text,
    bold: marks.some((mark) => mark.type === 'bold'),
    italic: marks.some((mark) => mark.type === 'italic'),
    href,
    newTab: href !== null && !/^mailto:/i.test(href),
  };
}

const runViews = (runs: readonly RichTextRun[] | undefined): RunView[] =>
  (runs ?? []).map(runView);

function blockView(block: RichTextBlock): BlockView {
  switch (block.type) {
    case 'heading':
      return {
        kind: block.attrs.level === 2 ? 'h2' : 'h3',
        runs: runViews(block.content),
      };
    case 'paragraph':
      return { kind: 'p', runs: runViews(block.content) };
    default:
      return {
        kind: block.type === 'orderedList' ? 'ol' : 'ul',
        items: block.content.map((item) =>
          item.content.map((paragraph) => runViews(paragraph.content)),
        ),
      };
  }
}

/**
 * Formatted text, drawn: headings, paragraphs, lists, bold, italic and links.
 * Every word is bound as text and every address through the framework's own
 * sanitiser; nothing is ever set as markup. A link opens without handing the
 * new page a reference to this one.
 */
@Component({
  selector: 'app-rich-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  template: `
    @for (block of blocks(); track $index) {
      @switch (block.kind) {
        @case ('h2') {
          <h2>
            <ng-container
              *ngTemplateOutlet="line; context: { $implicit: block.runs }"
            />
          </h2>
        }
        @case ('h3') {
          <h3>
            <ng-container
              *ngTemplateOutlet="line; context: { $implicit: block.runs }"
            />
          </h3>
        }
        @case ('p') {
          <p>
            <ng-container
              *ngTemplateOutlet="line; context: { $implicit: block.runs }"
            />
          </p>
        }
        @case ('ul') {
          <ul>
            <ng-container
              *ngTemplateOutlet="entries; context: { $implicit: block.items }"
            />
          </ul>
        }
        @case ('ol') {
          <ol>
            <ng-container
              *ngTemplateOutlet="entries; context: { $implicit: block.items }"
            />
          </ol>
        }
      }
    }

    <ng-template #entries let-items>
      @for (item of items; track $index) {
        <li>
          @for (runs of item; track $index) {
            <p>
              <ng-container
                *ngTemplateOutlet="line; context: { $implicit: runs }"
              />
            </p>
          }
        </li>
      }
    </ng-template>

    <!-- Every word is set as the text of an element, so no white space of this template is ever part of a line. -->
    <ng-template #line let-runs>
      @for (run of runs; track $index) {
        @if (run.href) {
          <a
            [href]="run.href"
            [attr.target]="run.newTab ? '_blank' : null"
            rel="noopener noreferrer"
          >
            <ng-container
              *ngTemplateOutlet="words; context: { $implicit: run }"
            />
          </a>
        } @else {
          <ng-container
            *ngTemplateOutlet="words; context: { $implicit: run }"
          />
        }
      }
    </ng-template>

    <ng-template #words let-run>
      @if (run.bold && run.italic) {
        <strong><em [textContent]="run.text"></em></strong>
      } @else if (run.bold) {
        <strong [textContent]="run.text"></strong>
      } @else if (run.italic) {
        <em [textContent]="run.text"></em>
      } @else {
        <span [textContent]="run.text"></span>
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      color: var(--ink);
      font: var(--type-reading);
      line-height: 1.65;
      overflow-wrap: anywhere;
    }
    h2,
    h3 {
      margin: 1.75em 0 0.5em;
      font-family: var(--font-display);
      font-weight: 500;
      line-height: 1.25;
      color: var(--ink);
    }
    h2 {
      font-size: 1.375rem;
    }
    h3 {
      font-size: 1.125rem;
    }
    p {
      margin: 0 0 1em;
    }
    ul,
    ol {
      margin: 0 0 1em;
      padding-inline-start: 1.5em;
    }
    /* The page's reset takes the markers off every list; these lists are prose. */
    ul {
      list-style: disc;
    }
    ol {
      list-style: decimal;
    }
    li p {
      margin: 0 0 0.35em;
    }
    a {
      color: var(--royal);
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    a:focus-visible {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: var(--focus-offset);
      border-radius: var(--radius-mark);
    }
    :host > :first-child {
      margin-top: 0;
    }
    :host > :last-child {
      margin-bottom: 0;
    }
  `,
})
export class RichTextComponent {
  readonly document = input.required<RichTextDocument>();

  protected readonly blocks = computed(() =>
    this.document().content.map(blockView),
  );
}
