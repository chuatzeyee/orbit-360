import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  EMPTY_RICH_TEXT,
  isRichTextLink,
  type RichTextDocument,
} from '@orbit360/contract';
import { uniqueName } from '../choice/unique-name';
import { IconComponent } from '../icon/icon.component';
import type { IconName } from '../icon/icon-name';
import { documentOfSurface, writeToSurface } from './rich-text-dom';
import { fieldChip } from './rich-text-fields';

/** One control of the toolbar: what it is called and the browser's editing command it gives. */
interface Tool {
  readonly label: string;
  /** What the button shows, where that is a glyph and not its name. */
  readonly icon?: IconName;
  readonly command: string;
  readonly argument?: string;
}

const BLOCK_TOOLS: readonly Tool[] = [
  { label: 'Paragraph', command: 'formatBlock', argument: 'p' },
  { label: 'Heading', command: 'formatBlock', argument: 'h2' },
  { label: 'Subheading', command: 'formatBlock', argument: 'h3' },
];

const MARK_TOOLS: readonly Tool[] = [
  { label: 'Bold', icon: 'bold', command: 'bold' },
  { label: 'Italic', icon: 'italic', command: 'italic' },
];

const LIST_TOOLS: readonly Tool[] = [
  { label: 'Bulleted list', command: 'insertUnorderedList' },
  { label: 'Numbered list', command: 'insertOrderedList' },
];

/** A field the editor offers to put in the text: its name, and what it is called. */
export interface OfferedField {
  readonly name: string;
  readonly label: string;
}

/** An address as typed, with https:// put before a bare one. */
export function linkAddressOf(typed: string): string {
  const address = typed.trim();
  return address === '' || /^[a-z][a-z0-9+.-]*:/i.test(address)
    ? address
    : `https://${address}`;
}

/**
 * An editor of formatted text: headings, paragraphs, lists, bold, italic and
 * links, and nothing else. The surface is the browser's own editing; what the
 * editor gives out is read from it as a document of the closed set of parts,
 * so whatever is typed or pasted, only what formatted text can hold leaves.
 * Pasted text arrives as plain words.
 */
@Component({
  selector: 'app-rich-text-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <div class="editor" [class.invalid]="!!error()">
      <div
        class="tools"
        role="toolbar"
        [attr.aria-label]="'Formatting: ' + label()"
        (mousedown)="$event.preventDefault()"
      >
        @for (group of groups; track $index) {
          <span class="group">
            @for (tool of group; track tool.label) {
              <button
                type="button"
                class="tool"
                [attr.aria-label]="tool.icon ? tool.label : null"
                [attr.title]="tool.icon ? tool.label : null"
                [disabled]="disabled()"
                (click)="run(tool)"
              >
                @if (tool.icon; as icon) {
                  <app-icon [name]="icon" [size]="16" />
                } @else {
                  {{ tool.label }}
                }
              </button>
            }
          </span>
        }
        <span class="group">
          <button
            type="button"
            class="tool"
            [disabled]="disabled()"
            [attr.aria-expanded]="linking()"
            (click)="startLink()"
          >
            Link
          </button>
          <button
            type="button"
            class="tool"
            [disabled]="disabled()"
            (click)="run(unlink)"
          >
            Remove link
          </button>
        </span>
        @if (fields().length > 0) {
          <span class="group">
            <select
              class="tool field-tool"
              aria-label="Insert a field"
              [disabled]="disabled()"
              (mousedown)="$event.stopPropagation(); keepCaret()"
              (focus)="keepCaret()"
              (change)="insertField($any($event.target))"
            >
              <option value="">Insert a field</option>
              @for (field of fields(); track field.name) {
                <option [value]="field.name">{{ field.label }}</option>
              }
            </select>
          </span>
        }
      </div>
      @if (linking()) {
        <div class="link-row">
          <label [attr.for]="linkId">Link address</label>
          <input
            #linkInput
            class="link-input"
            type="url"
            inputmode="url"
            autocomplete="off"
            spellcheck="false"
            placeholder="https://"
            [id]="linkId"
            [value]="linkTyped()"
            [attr.aria-invalid]="linkError() ? 'true' : null"
            [attr.aria-describedby]="linkError() ? linkId + '-error' : null"
            (input)="linkTyped.set($any($event.target).value)"
            (keydown.enter)="$event.preventDefault(); addLink()"
            (keydown.escape)="$event.stopPropagation(); cancelLink()"
          />
          <button type="button" class="btn secondary sm" (click)="addLink()">
            Add link
          </button>
          <button type="button" class="btn quiet sm" (click)="cancelLink()">
            Cancel
          </button>
          @if (linkError()) {
            <p class="link-error" role="alert" [id]="linkId + '-error'">
              {{ linkError() }}
            </p>
          }
        </div>
      }
      <div
        #surface
        class="surface"
        role="textbox"
        aria-multiline="true"
        spellcheck="true"
        [attr.contenteditable]="disabled() ? 'false' : 'true'"
        [attr.aria-label]="label()"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="error() ? errorId : null"
        (input)="read()"
        (blur)="read()"
        (paste)="paste($event)"
        (drop)="drop($event)"
      ></div>
    </div>
    @if (error()) {
      <p class="field-error" [id]="errorId">{{ error() }}</p>
    }
  `,
  styleUrl: './rich-text-editor.component.scss',
})
export class RichTextEditorComponent {
  /** What the editor is for, said to a screen reader: "Privacy policy". */
  readonly label = input.required<string>();
  /** The document shown. A document the editor gave out itself is not written back to it. */
  readonly document = input<RichTextDocument>(EMPTY_RICH_TEXT);
  readonly disabled = input(false);
  /** The fields that can be put in the text, each drawn as a chip. None, and the tool is not shown. */
  readonly fields = input<readonly OfferedField[]>([]);
  /** What is wrong with the text, in a sentence. Empty when nothing is. */
  readonly error = input('');
  /** The document after each change. */
  readonly changed = output<RichTextDocument>();

  protected readonly groups = [BLOCK_TOOLS, MARK_TOOLS, LIST_TOOLS];
  protected readonly unlink: Tool = { label: 'Remove link', command: 'unlink' };
  protected readonly linkId = uniqueName('rich-link');
  protected readonly errorId = uniqueName('rich-error');
  protected readonly linking = signal(false);
  protected readonly linkTyped = signal('');
  protected readonly linkError = signal('');

  private readonly page = inject(DOCUMENT);
  private readonly surface =
    viewChild.required<ElementRef<HTMLElement>>('surface');
  private readonly linkInput =
    viewChild<ElementRef<HTMLInputElement>>('linkInput');

  /** The document last given out, as text: what the surface already shows. */
  private shown: string | null = null;
  /** The words selected when the link row opened, to return to. */
  private selection: Range | null = null;

  constructor() {
    effect(() => {
      const value = this.document();
      const surface = this.surface().nativeElement;
      const fields = this.fields();
      untracked(() => {
        const text = JSON.stringify(value);
        if (text !== this.shown) {
          writeToSurface(
            surface,
            value,
            fields.length > 0 ? (name) => this.labelOf(name) : undefined,
          );
          this.shown = text;
        }
      });
    });
    effect(() => {
      // The address field takes focus as the row opens.
      this.linkInput()?.nativeElement.focus();
    });
  }

  /** Reads the surface and gives the document out, where it differs from the last. */
  protected read(): void {
    const value = documentOfSurface(this.surface().nativeElement);
    const text = JSON.stringify(value);
    if (text !== this.shown) {
      this.shown = text;
      this.changed.emit(value);
    }
  }

  protected run(tool: Tool, argument = tool.argument): void {
    const surface = this.surface().nativeElement;
    surface.focus();
    // Not every browser, and no test environment, has the editing commands.
    if (typeof this.page.execCommand === 'function') {
      this.page.execCommand(tool.command, false, argument);
    }
    this.read();
  }

  /** Remembers where the caret is before the list of fields takes the focus. */
  protected keepCaret(): void {
    const selection = this.page.getSelection?.();
    const surface = this.surface().nativeElement;
    if (
      selection &&
      selection.rangeCount > 0 &&
      surface.contains(selection.anchorNode)
    ) {
      this.selection = selection.getRangeAt(0).cloneRange();
    }
  }

  /** Puts the chosen field where the caret was, or at the end of the text. */
  protected insertField(list: HTMLSelectElement): void {
    const name = list.value;
    list.value = '';
    if (name === '') return;
    const surface = this.surface().nativeElement;
    const chip = fieldChip(this.page, name, this.labelOf(name));
    const range = this.selection;
    if (range && surface.contains(range.startContainer)) {
      range.deleteContents();
      range.insertNode(chip);
    } else {
      (surface.lastElementChild ?? surface).appendChild(chip);
    }
    const after = this.page.createRange();
    after.setStartAfter(chip);
    after.collapse(true);
    this.selection = after;
    this.restoreSelection();
    this.read();
  }

  private labelOf(name: string): string {
    return this.fields().find((field) => field.name === name)?.label ?? name;
  }

  protected startLink(): void {
    const selection = this.page.getSelection?.();
    const surface = this.surface().nativeElement;
    this.selection =
      selection &&
      selection.rangeCount > 0 &&
      surface.contains(selection.anchorNode)
        ? selection.getRangeAt(0).cloneRange()
        : null;
    this.linkTyped.set('');
    this.linkError.set('');
    this.linking.set(true);
  }

  protected addLink(): void {
    const address = linkAddressOf(this.linkTyped());
    if (!isRichTextLink(address)) {
      this.linkError.set(
        'Enter an address that begins with https://, http:// or mailto:',
      );
      return;
    }
    if (!this.selection || this.selection.collapsed) {
      this.linkError.set('Select the words the link is to stand on first.');
      return;
    }
    this.restoreSelection();
    this.linking.set(false);
    this.run({ label: 'Link', command: 'createLink' }, address);
  }

  protected cancelLink(): void {
    this.linking.set(false);
    this.restoreSelection();
  }

  /** Pasted text arrives as plain words: no markup from another page reaches the surface by pasting. */
  protected paste(event: ClipboardEvent): void {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (text !== '' && typeof this.page.execCommand === 'function') {
      this.page.execCommand('insertText', false, text);
    }
    this.read();
  }

  /**
   * What is dragged onto the surface arrives as plain words too, at the place it was
   * dropped: left to the browser, a drop from another page would put that page's
   * markup (pictures, styled parts, links of any kind) on the surface, to vanish or
   * change at the next save. Words dragged from within the surface are copied there.
   */
  protected drop(event: DragEvent): void {
    event.preventDefault();
    const text = event.dataTransfer?.getData('text/plain') ?? '';
    if (text !== '' && typeof this.page.execCommand === 'function') {
      this.placeCaret(event.clientX, event.clientY);
      this.page.execCommand('insertText', false, text);
    }
    this.read();
  }

  /** Puts the caret where the pointer is, when that is inside the surface; at its end otherwise. */
  private placeCaret(x: number, y: number): void {
    const surface = this.surface().nativeElement;
    const page = this.page as Document & {
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    let range = page.caretRangeFromPoint?.(x, y) ?? null;
    if (!range) {
      const position = page.caretPositionFromPoint?.(x, y);
      if (position) {
        range = page.createRange();
        range.setStart(position.offsetNode, position.offset);
        range.collapse(true);
      }
    }
    if (!range || !surface.contains(range.startContainer)) {
      range = page.createRange();
      range.selectNodeContents(surface);
      range.collapse(false);
    }
    surface.focus();
    const selection = page.getSelection?.();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  private restoreSelection(): void {
    this.surface().nativeElement.focus();
    const selection = this.page.getSelection?.();
    if (selection && this.selection) {
      selection.removeAllRanges();
      selection.addRange(this.selection);
    }
  }
}
