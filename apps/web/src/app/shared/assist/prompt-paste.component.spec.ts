import { TestBed } from '@angular/core/testing';
import { PromptPasteComponent, type PromptField } from './prompt-paste.component';

// The unit runner's document does not open a dialog: these set and clear the open attribute as the platform does.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

const FIELDS: readonly PromptField[] = [
  { key: 'role', label: 'Role reviewed', kind: 'text', value: '', required: true },
];

function open(take: (text: string) => readonly string[] = () => []) {
  const copier = vi.fn(async (_text: string) => undefined);
  TestBed.configureTestingModule({});
  const fixture = TestBed.createComponent(PromptPasteComponent);
  fixture.componentRef.setInput('fields', FIELDS);
  fixture.componentRef.setInput(
    'promptOf',
    (values: Record<string, string>) => `Prompt for ${values['role']}`,
  );
  fixture.componentRef.setInput('take', take);
  fixture.componentRef.setInput('copier', copier);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const press = (words: string) => {
    const button = Array.from(root.querySelectorAll('button')).find(
      (each) => each.textContent?.trim() === words,
    );
    if (!button) throw new Error(`no button says ${words}`);
    button.click();
    fixture.detectChanges();
  };
  const type = (selector: string, value: string) => {
    const field = root.querySelector(selector) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  return { copier, fixture, root, press, type };
}

describe('PromptPasteComponent', () => {
  it('copies the prompt written from the fields, and sends it nowhere', async () => {
    const sent = vi.spyOn(globalThis, 'fetch');
    const { copier, press, type, fixture } = open();

    press('Copy a prompt');
    type('input', 'Team lead');
    press('Copy');
    await fixture.whenStable();

    expect(copier).toHaveBeenCalledExactlyOnceWith('Prompt for Team lead');
    expect(sent).not.toHaveBeenCalled();
    sent.mockRestore();
  });

  it('copies nothing while a field names a person', async () => {
    const { copier, press, type, root, fixture } = open();

    press('Copy a prompt');
    type('input', 'Reviews for Ms Tan');
    press('Copy');
    await fixture.whenStable();

    expect(copier).not.toHaveBeenCalled();
    expect(root.querySelector('.rule.bad')?.textContent?.trim()).toBe(
      'No names of people',
    );
  });

  it('copies nothing from an empty field, and says which once Copy is pressed', async () => {
    const { copier, press, root, fixture } = open();

    press('Copy a prompt');
    expect(root.querySelector('.rule.bad')).toBeNull();
    press('Copy');
    await fixture.whenStable();

    expect(copier).not.toHaveBeenCalled();
    expect(root.querySelector('.rule.bad')?.textContent?.trim()).toBe(
      'Role reviewed needed',
    );
  });

  it('copies nothing while the page refuses a field, and says the page\'s words', async () => {
    const { copier, press, type, root, fixture } = open();
    fixture.componentRef.setInput('refuse', (values: Record<string, string>) =>
      values['role'] === 'navy' ? 'Colours as #rrggbb' : '',
    );

    press('Copy a prompt');
    type('input', 'navy');
    press('Copy');
    await fixture.whenStable();

    expect(copier).not.toHaveBeenCalled();
    expect(root.querySelector('.rule.bad')?.textContent?.trim()).toBe(
      'Colours as #rrggbb',
    );
  });

  it('hands the pasted text to the page and lists what is wrong with it', () => {
    const take = vi.fn(() => ['title: Required']);
    const { press, type, root } = open(take);

    press('Paste the result');
    type('textarea', '{"sections":[]}');
    press('Use');

    expect(take).toHaveBeenCalledExactlyOnceWith('{"sections":[]}');
    expect(root.querySelector('.problems')?.textContent).toContain(
      'title: Required',
    );
  });
});
