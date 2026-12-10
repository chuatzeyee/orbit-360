import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { RichTextDocument } from '@orbit360/contract';
import { vi } from 'vitest';
import {
  RichTextEditorComponent,
  linkAddressOf,
} from './rich-text-editor.component';

const words = (text: string): RichTextDocument => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

interface Rendered {
  readonly fixture: ComponentFixture<RichTextEditorComponent>;
  readonly root: HTMLElement;
  readonly surface: HTMLElement;
  readonly given: RichTextDocument[];
  readonly commands: ReturnType<typeof vi.fn>;
}

function render(document?: RichTextDocument): Rendered {
  // The test environment has no editing commands of its own: one that records what it is asked.
  const commands = vi.fn(() => true);
  (globalThis.document as unknown as { execCommand: unknown }).execCommand =
    commands;
  const fixture = TestBed.createComponent(RichTextEditorComponent);
  fixture.componentRef.setInput('label', 'Privacy policy');
  if (document) {
    fixture.componentRef.setInput('document', document);
  }
  const given: RichTextDocument[] = [];
  fixture.componentInstance.changed.subscribe((value) => given.push(value));
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    surface: root.querySelector('.surface') as HTMLElement,
    given,
    commands,
  };
}

const button = (root: HTMLElement, name: string): HTMLButtonElement => {
  const found = Array.from(root.querySelectorAll('button')).find(
    (each) =>
      (each.getAttribute('aria-label') ?? each.textContent?.trim()) === name,
  );
  if (!found) {
    throw new Error(`No button named ${name}`);
  }
  return found;
};

/** Types on the surface as a person would: the words go in, then the surface says it changed. */
function type(
  surface: HTMLElement,
  build: (surface: HTMLElement) => void,
): void {
  build(surface);
  surface.dispatchEvent(new Event('input', { bubbles: true }));
}

function select(node: Node): void {
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

afterEach(() => {
  delete (document as unknown as { execCommand?: unknown }).execCommand;
});

describe('RichTextEditorComponent', () => {
  it('is a labelled, multi-line text box under a toolbar of the formats a policy may hold', () => {
    const { root, surface } = render();
    expect(surface.getAttribute('role')).toBe('textbox');
    expect(surface.getAttribute('aria-multiline')).toBe('true');
    expect(surface.getAttribute('aria-label')).toBe('Privacy policy');
    expect(surface.getAttribute('contenteditable')).toBe('true');
    expect(
      root.querySelector('[role="toolbar"]')?.getAttribute('aria-label'),
    ).toBe('Formatting: Privacy policy');
    expect(
      Array.from(
        root.querySelectorAll('.tool'),
        (each) => each.getAttribute('aria-label') ?? each.textContent?.trim(),
      ),
    ).toEqual([
      'Paragraph',
      'Heading',
      'Subheading',
      'Bold',
      'Italic',
      'Bulleted list',
      'Numbered list',
      'Link',
      'Remove link',
    ]);
  });

  it('shows the document it is given', () => {
    const { surface } = render(words('An example.'));
    expect(surface.innerHTML).toBe('<p>An example.</p>');
  });

  it('gives out what is typed as a document', () => {
    const { surface, given } = render();
    type(surface, (at) => {
      const paragraph = document.createElement('p');
      paragraph.textContent = 'New words';
      at.append(paragraph);
    });
    expect(given).toEqual([words('New words')]);
  });

  it('does not write its own document back over what is being typed', () => {
    const { fixture, surface, given } = render();
    type(surface, (at) => {
      at.append('Loose words');
    });
    const before = surface.innerHTML;
    fixture.componentRef.setInput('document', given[0]);
    fixture.detectChanges();
    expect(surface.innerHTML).toBe(before);
  });

  it('shows a document given from outside in place of what was typed', () => {
    const { fixture, surface } = render(words('First'));
    fixture.componentRef.setInput('document', words('Second'));
    fixture.detectChanges();
    expect(surface.textContent).toBe('Second');
  });

  it.each([
    ['Heading', 'formatBlock', 'h2'],
    ['Subheading', 'formatBlock', 'h3'],
    ['Paragraph', 'formatBlock', 'p'],
    ['Bold', 'bold', undefined],
    ['Italic', 'italic', undefined],
    ['Bulleted list', 'insertUnorderedList', undefined],
    ['Numbered list', 'insertOrderedList', undefined],
    ['Remove link', 'unlink', undefined],
  ])('%s gives the browser the %s command', (name, command, argument) => {
    const { root, commands } = render(words('Some words'));
    button(root, name).click();
    expect(commands).toHaveBeenCalledWith(command, false, argument);
  });

  it('gives out only what formatted text can hold, whatever the surface is left with', () => {
    const { surface, given } = render();
    type(surface, (at) => {
      const paragraph = document.createElement('p');
      paragraph.setAttribute('onclick', 'alert(1)');
      const anchor = document.createElement('a');
      anchor.setAttribute('href', 'javascript:alert(1)');
      anchor.textContent = 'Read more';
      const script = document.createElement('script');
      script.textContent = 'alert(1)';
      paragraph.append(anchor, script);
      at.append(paragraph);
    });
    expect(given).toEqual([words('Read more')]);
  });

  it('pastes plain words only', () => {
    const { surface, commands } = render();
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.assign(paste, {
      clipboardData: {
        getData: (kind: string) =>
          kind === 'text/plain'
            ? 'Plain words'
            : '<b onclick="x()">Plain words</b>',
      },
    });
    surface.dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(true);
    expect(commands).toHaveBeenCalledWith('insertText', false, 'Plain words');
    expect(commands).not.toHaveBeenCalledWith(
      'insertHTML',
      expect.anything(),
      expect.anything(),
    );
  });

  it('takes what is dropped on it as plain words only, at the place it was dropped', () => {
    const { surface, commands } = render();
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.assign(drop, {
      clientX: 12,
      clientY: 34,
      dataTransfer: {
        getData: (kind: string) =>
          kind === 'text/plain'
            ? 'Dropped words'
            : '<img src="https://elsewhere.example/x.png"><a href="javascript:x()">Dropped words</a>',
      },
    });
    const range = document.createRange();
    range.selectNodeContents(surface);
    const asked: number[][] = [];
    Object.assign(document, {
      caretRangeFromPoint: (x: number, y: number) => {
        asked.push([x, y]);
        return range;
      },
    });
    try {
      surface.dispatchEvent(drop);
    } finally {
      delete (document as { caretRangeFromPoint?: unknown })
        .caretRangeFromPoint;
    }
    expect(drop.defaultPrevented).toBe(true);
    expect(asked).toEqual([[12, 34]]);
    expect(commands).toHaveBeenCalledWith('insertText', false, 'Dropped words');
    expect(commands).not.toHaveBeenCalledWith(
      'insertHTML',
      expect.anything(),
      expect.anything(),
    );
    expect(surface.querySelector('img, a')).toBeNull();
  });

  it('inserts nothing when what is dropped holds no words, such as a picture', () => {
    const { surface, commands } = render();
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.assign(drop, { dataTransfer: { getData: () => '' } });
    surface.dispatchEvent(drop);
    expect(drop.defaultPrevented).toBe(true);
    expect(commands).not.toHaveBeenCalled();
  });

  describe('adding a link', () => {
    function opened() {
      const rendered = render(words('Read our policy'));
      select(rendered.surface.querySelector('p') as HTMLElement);
      button(rendered.root, 'Link').click();
      rendered.fixture.detectChanges();
      const input = rendered.root.querySelector(
        '.link-input',
      ) as HTMLInputElement;
      const typeAddress = (address: string): void => {
        input.value = address;
        input.dispatchEvent(new Event('input'));
        button(rendered.root, 'Add link').click();
        rendered.fixture.detectChanges();
      };
      return { ...rendered, input, typeAddress };
    }

    it('asks for the address in a labelled field', () => {
      const { root, input } = opened();
      expect(root.querySelector(`label[for="${input.id}"]`)?.textContent).toBe(
        'Link address',
      );
    });

    it('links the selected words to an address on the web', () => {
      const { root, typeAddress, commands } = opened();
      typeAddress('https://orbit360.example/privacy');
      expect(commands).toHaveBeenCalledWith(
        'createLink',
        false,
        'https://orbit360.example/privacy',
      );
      expect(root.querySelector('.link-row')).toBeNull();
    });

    it('puts https:// before a bare address', () => {
      const { typeAddress, commands } = opened();
      typeAddress('orbit360.example/terms');
      expect(commands).toHaveBeenCalledWith(
        'createLink',
        false,
        'https://orbit360.example/terms',
      );
    });

    it.each([
      'javascript:alert(1)',
      'data:text/html,x',
      'ftp://elsewhere.example',
      '',
    ])('refuses %j and makes no link', (address) => {
      const { root, typeAddress, commands } = opened();
      typeAddress(address);
      expect(commands).not.toHaveBeenCalledWith(
        'createLink',
        expect.anything(),
        expect.anything(),
      );
      expect(root.querySelector('.link-error')?.textContent?.trim()).toBe(
        'Enter an address that begins with https://, http:// or mailto:',
      );
      expect(
        root.querySelector('.link-input')?.getAttribute('aria-invalid'),
      ).toBe('true');
    });

    it('asks for words to be selected when none are', () => {
      const rendered = render(words('Read our policy'));
      document.getSelection()?.removeAllRanges();
      button(rendered.root, 'Link').click();
      rendered.fixture.detectChanges();
      const input = rendered.root.querySelector(
        '.link-input',
      ) as HTMLInputElement;
      input.value = 'https://orbit360.example';
      input.dispatchEvent(new Event('input'));
      button(rendered.root, 'Add link').click();
      rendered.fixture.detectChanges();
      expect(
        rendered.root.querySelector('.link-error')?.textContent?.trim(),
      ).toBe('Select the words the link is to stand on first.');
    });

    it('closes without a link on Cancel', () => {
      const { root, fixture, commands } = opened();
      button(root, 'Cancel').click();
      fixture.detectChanges();
      expect(root.querySelector('.link-row')).toBeNull();
      expect(commands).not.toHaveBeenCalled();
    });
  });

  it('says what is wrong with the text, tied to the text box', () => {
    const { fixture, root, surface } = render();
    fixture.componentRef.setInput(
      'error',
      'A link in the text is not allowed.',
    );
    fixture.detectChanges();
    const error = root.querySelector('.field-error') as HTMLElement;
    expect(error.textContent?.trim()).toBe(
      'A link in the text is not allowed.',
    );
    expect(surface.getAttribute('aria-describedby')).toBe(error.id);
    expect(surface.getAttribute('aria-invalid')).toBe('true');
  });

  it('cannot be typed in or formatted while it is disabled', () => {
    const { fixture, root, surface } = render();
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(surface.getAttribute('contenteditable')).toBe('false');
    expect(button(root, 'Bold').disabled).toBe(true);
  });
});

describe('an address as typed', () => {
  it.each([
    ['orbit360.example', 'https://orbit360.example'],
    ['  https://orbit360.example  ', 'https://orbit360.example'],
    ['mailto:privacy@orbit360.example', 'mailto:privacy@orbit360.example'],
    ['javascript:alert(1)', 'javascript:alert(1)'],
    ['', ''],
  ])('reads %j as %j', (typed, address) => {
    expect(linkAddressOf(typed)).toBe(address);
  });
});
