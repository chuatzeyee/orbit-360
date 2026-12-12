import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import type {
  SiteSettings,
  UpdateSiteSettingsRequest,
} from '@orbit360/contract';
import { Subject, NEVER } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';
import { ApiFailure } from '../../../core/api/api-failure';
import {
  A_LOGO,
  NO_WORDS,
  someSettings,
  withLogo,
  words,
} from '../../../core/site/site.testing';
import { SiteSettingsStore } from '../../../core/site/site-settings.store';
import { ToastService } from '../../../shared/services/toast.service';
import { render, said, settle } from '../dashboard/render.testing';
import { SiteSettingsPage } from './site-settings.page';

interface Opened {
  readonly fixture: ComponentFixture<SiteSettingsPage>;
  readonly root: HTMLElement;
  readonly reads: Subject<SiteSettings>[];
  readonly saves: {
    body: UpdateSiteSettingsRequest;
    answer: Subject<SiteSettings>;
  }[];
}

function open(settings: SiteSettings | null = someSettings()): Opened {
  const reads: Subject<SiteSettings>[] = [];
  const saves: Opened['saves'] = [];
  const api = {
    get: (path: string) => {
      // The data protection, coach and structure cards read for themselves; their own specs hold them.
      if (
        path.startsWith('/data-protection') ||
        path.startsWith('/coach') ||
        path.startsWith('/organisation')
      ) {
        return NEVER;
      }
      const answer = new Subject<SiteSettings>();
      reads.push(answer);
      return answer;
    },
    put: (_: string, body: UpdateSiteSettingsRequest) => {
      const answer = new Subject<SiteSettings>();
      saves.push({ body, answer });
      return answer;
    },
  };
  const fixture = render(SiteSettingsPage, {}, [
    { provide: ApiClientService, useValue: api },
  ]);
  if (settings) {
    reads[0].next(settings);
    fixture.detectChanges();
  }
  return { fixture, root: fixture.nativeElement as HTMLElement, reads, saves };
}

const input = (root: HTMLElement, name: string): HTMLInputElement =>
  root.querySelector(`input[name="${name}"]`) as HTMLInputElement;

function type(opened: Opened, name: string, value: string): void {
  const field = input(opened.root, name);
  field.value = value;
  field.dispatchEvent(new Event('input'));
  opened.fixture.detectChanges();
}

const button = (root: HTMLElement, name: string): HTMLButtonElement => {
  const found = Array.from(root.querySelectorAll('button')).find(
    (each) => said(each) === name,
  );
  if (!found) {
    throw new Error(`No button named ${name}`);
  }
  return found;
};

function save(opened: Opened): void {
  button(opened.root, 'Save changes').click();
  opened.fixture.detectChanges();
}

async function choose(opened: Opened, file: File): Promise<void> {
  const field = input(opened.root, 'logo');
  Object.defineProperty(field, 'files', { value: [file], configurable: true });
  field.dispatchEvent(new Event('change'));
  // Reading a file takes a turn or two of the event loop.
  await new Promise((done) => setTimeout(done, 20));
  await settle(opened.fixture);
}

const refused = (code: string, details: unknown, status = 422) =>
  new ApiFailure(status, code as never, 'Refused.', details, 'request-1');

const cards = (root: HTMLElement) =>
  Array.from(root.querySelectorAll('app-card'), (card) =>
    said(card.querySelector('[role="heading"]')),
  );

describe('SiteSettingsPage', () => {
  it('says it is loading until the settings arrive', () => {
    const { root } = open(null);
    expect(said(root.querySelector('h1'))).toBe('Organisation settings');
    expect(root.querySelector('app-skeleton')).not.toBeNull();
    expect(root.querySelector('form')).toBeNull();
  });

  it('offers to try again when the settings could not be loaded', () => {
    const opened = open(null);
    opened.reads[0].error(new Error('offline'));
    opened.fixture.detectChanges();
    expect(said(opened.root.querySelector('[role="alert"]'))).toContain(
      'The site settings could not be loaded',
    );
    button(opened.root, 'Try again').click();
    opened.reads[1].next(someSettings());
    opened.fixture.detectChanges();
    expect(opened.root.querySelector('form')).not.toBeNull();
  });

  it('shows the company, the copyright statement and the two policies, filled from the settings', () => {
    const { root } = open();
    expect(cards(root)).toEqual([
      'Organisation',
      'Copyright statement',
      'Privacy policy',
      'Terms of use',
      'Structure',
      'Data protection',
    ]);
    expect(input(root, 'companyName').value).toBe('Larkfield Works');
    expect(input(root, 'copyrightLine').value).toBe(
      'Copyright 2026 Larkfield Works, an invented company',
    );
    const editors = root.querySelectorAll('app-rich-text-editor .surface');
    expect(editors).toHaveLength(2);
    expect(editors[0].textContent).toBe('An example privacy policy.');
    expect(editors[1].textContent).toBe('');
  });

  it('labels each field and bounds the two lines', () => {
    const { root } = open();
    const name = input(root, 'companyName');
    expect(said(root.querySelector(`label[for="${name.id}"]`))).toBe(
      'Organisation name',
    );
    expect(name.getAttribute('maxlength')).toBe('80');
    const line = input(root, 'copyrightLine');
    expect(said(root.querySelector(`label[for="${line.id}"]`))).toContain(
      'Copyright statement',
    );
    expect(line.getAttribute('maxlength')).toBe('200');
    expect(input(root, 'logo').getAttribute('accept')).toBe(
      'image/png,image/jpeg,image/webp,image/svg+xml',
    );
  });

  it('says when each policy was last updated, or that it is not written yet', () => {
    const { root } = open();
    const meta = Array.from(root.querySelectorAll('.policy-meta'), said);
    expect(meta[0]).toContain('Last updated 11 Sep 2026');
    expect(meta[1]).toContain('Not written yet');
    expect(
      Array.from(root.querySelectorAll('.policy-link'), (link) =>
        link.getAttribute('href'),
      ),
    ).toEqual(['/privacy', '/terms']);
  });

  it('has nothing to save until something changes', () => {
    const opened = open();
    expect(button(opened.root, 'Save changes').disabled).toBe(true);
    type(opened, 'companyName', 'Harbour and Finch');
    expect(button(opened.root, 'Save changes').disabled).toBe(false);
  });

  it('saves the settings whole, with the counter it read, then tells the shell and the person', () => {
    const opened = open();
    type(opened, 'companyName', 'Harbour and Finch');
    type(opened, 'copyrightLine', '');
    save(opened);
    expect(opened.saves).toHaveLength(1);
    expect(opened.saves[0].body).toEqual({
      companyName: 'Harbour and Finch',
      logo: null,
      copyrightLine: '',
      privacyPolicy: words('An example privacy policy.'),
      termsOfUse: NO_WORDS,
      editCounter: 3,
    });
    const after = someSettings({
      companyName: 'Harbour and Finch',
      copyrightLine: '',
      editCounter: 4,
    });
    opened.saves[0].answer.next(after);
    opened.fixture.detectChanges();
    expect(TestBed.inject(SiteSettingsStore).settings()).toEqual(after);
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .map(({ text }) => text),
    ).toEqual(['Organisation settings saved']);
    expect(button(opened.root, 'Save changes').disabled).toBe(true);
  });

  it('sends nothing for an empty name, and says so beside the field', () => {
    const opened = open();
    type(opened, 'companyName', '   ');
    save(opened);
    expect(opened.saves).toHaveLength(0);
    expect(said(opened.root.querySelector('.field-error'))).toBe(
      'Enter the name of the organisation.',
    );
    expect(said(opened.root.querySelector('form > [role="alert"]'))).toContain(
      'The settings were not saved',
    );
  });

  it('puts the changes back as they were on Discard changes', () => {
    const opened = open();
    type(opened, 'companyName', 'Harbour and Finch');
    button(opened.root, 'Discard changes').click();
    opened.fixture.detectChanges();
    expect(input(opened.root, 'companyName').value).toBe('Larkfield Works');
    expect(button(opened.root, 'Save changes').disabled).toBe(true);
  });

  describe('the logo', () => {
    it('shows the product’s own mark and says so where no logo is set', () => {
      const { root } = open();
      expect(root.querySelector('.logo-frame img')?.getAttribute('src')).toBe(
        'favicon.svg',
      );
      expect(root.textContent).toContain('No logo is set.');
      expect(root.textContent).not.toContain('Remove the logo');
    });

    it('previews the stored logo in an img element and offers to replace or remove it', () => {
      const { root } = open(withLogo());
      const picture = root.querySelector('.logo-frame img');
      expect(picture?.getAttribute('src')).toBe(A_LOGO);
      expect(picture?.getAttribute('alt')).toBe('Preview of the organisation’s logo');
      expect(root.querySelector('.logo-frame svg')).toBeNull();
      expect(said(root.querySelector('label.file'))).toBe(
        'Replace the picture',
      );
      expect(button(root, 'Remove the logo')).toBeTruthy();
    });

    it('previews a chosen picture and sends it as a data address', async () => {
      const opened = open();
      await choose(
        opened,
        new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'logo.svg', {
          type: 'image/svg+xml',
        }),
      );
      const address = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg"/>')}`;
      expect(
        opened.root.querySelector('.logo-frame img')?.getAttribute('src'),
      ).toBe(address);
      save(opened);
      expect(opened.saves[0].body.logo).toEqual({ dataUrl: address });
    });

    it('refuses a file of another kind without reading it', async () => {
      const opened = open();
      await choose(
        opened,
        new File(['GIF89a'], 'logo.gif', { type: 'image/gif' }),
      );
      expect(said(opened.root.querySelector('.logo .field-error'))).toBe(
        'Choose a PNG, JPEG, WebP or SVG picture.',
      );
      expect(
        opened.root.querySelector('.logo-frame img')?.getAttribute('src'),
      ).toBe('favicon.svg');
    });

    it('refuses a file larger than 200 kB', async () => {
      const opened = open();
      await choose(
        opened,
        new File([new Uint8Array(200 * 1024 + 1)], 'logo.png', {
          type: 'image/png',
        }),
      );
      expect(said(opened.root.querySelector('.logo .field-error'))).toBe(
        'The picture is larger than 200 kB. Choose a smaller one.',
      );
    });

    it('removes the logo, and sends null', () => {
      const opened = open(withLogo());
      button(opened.root, 'Remove the logo').click();
      opened.fixture.detectChanges();
      expect(
        opened.root.querySelector('.logo-frame img')?.getAttribute('src'),
      ).toBe('favicon.svg');
      save(opened);
      expect(opened.saves[0].body.logo).toBeNull();
    });

    it('says why the server refused a vector picture, and keeps what was typed', async () => {
      const opened = open();
      type(opened, 'companyName', 'Harbour and Finch');
      await choose(
        opened,
        new File(['<svg><script>x</script></svg>'], 'logo.svg', {
          type: 'image/svg+xml',
        }),
      );
      save(opened);
      opened.saves[0].answer.error(
        refused('SITE_LOGO_NOT_ACCEPTED', { reason: 'UNSAFE' }),
      );
      opened.fixture.detectChanges();
      expect(said(opened.root.querySelector('.logo .field-error'))).toContain(
        'This SVG holds script, an event handler or a reference to another file',
      );
      expect(input(opened.root, 'companyName').value).toBe('Harbour and Finch');
      expect(TestBed.inject(SiteSettingsStore).settings()?.companyName).toBe(
        'Larkfield Works',
      );
    });
  });

  describe('a policy', () => {
    const typeInto = (opened: Opened, index: number, text: string): void => {
      const surface = opened.root.querySelectorAll<HTMLElement>(
        'app-rich-text-editor .surface',
      )[index];
      surface.replaceChildren();
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      surface.append(paragraph);
      surface.dispatchEvent(new Event('input', { bubbles: true }));
      opened.fixture.detectChanges();
    };
    const previewOf = (opened: Opened, index: number): void => {
      const group = opened.root.querySelectorAll('app-segmented')[index];
      Array.from(group.querySelectorAll('button'))
        .find((each) => said(each) === 'Preview')
        ?.click();
      opened.fixture.detectChanges();
    };

    it('is sent as the document that was written', () => {
      const opened = open();
      typeInto(opened, 1, 'New terms.');
      save(opened);
      expect(opened.saves[0].body.termsOfUse).toEqual(words('New terms.'));
      expect(opened.saves[0].body.privacyPolicy).toEqual(
        words('An example privacy policy.'),
      );
    });

    it('previews what is written as a visitor will read it', () => {
      const opened = open();
      typeInto(opened, 0, 'Rewritten policy.');
      previewOf(opened, 0);
      const previews = opened.root.querySelectorAll('.policy-preview');
      expect(previews).toHaveLength(1);
      expect(said(previews[0].querySelector('app-rich-text'))).toBe(
        'Rewritten policy.',
      );
    });

    it('says in the preview that nothing is written yet', () => {
      const opened = open();
      previewOf(opened, 1);
      expect(said(opened.root.querySelector('.policy-preview'))).toBe(
        'Nothing is written yet.',
      );
    });

    it('keeps what was written while the preview is shown', () => {
      const opened = open();
      typeInto(opened, 0, 'Rewritten policy.');
      previewOf(opened, 0);
      save(opened);
      expect(opened.saves[0].body.privacyPolicy).toEqual(
        words('Rewritten policy.'),
      );
    });

    it('says beside the policy why the server refused it', () => {
      const opened = open();
      typeInto(opened, 1, 'New terms.');
      save(opened);
      opened.saves[0].answer.error(
        refused('SITE_POLICY_NOT_ACCEPTED', {
          policy: 'termsOfUse',
          reason: 'LINK',
          path: 'content.0',
        }),
      );
      opened.fixture.detectChanges();
      const errors = Array.from(
        opened.root.querySelectorAll('app-rich-text-editor .field-error'),
        said,
      );
      expect(errors).toEqual([
        'A link in the text does not begin with https://, http:// or mailto:. Remove or correct it.',
      ]);
    });
  });

  it('says beside its field what the server finds at fault', () => {
    const opened = open();
    type(opened, 'copyrightLine', 'A line');
    save(opened);
    opened.saves[0].answer.error(
      refused(
        'VALIDATION_FAILED',
        {
          fields: [
            {
              path: 'copyrightLine',
              message: 'Must be one line, without line breaks.',
            },
          ],
        },
        400,
      ),
    );
    opened.fixture.detectChanges();
    expect(said(opened.root.querySelector('.field-error'))).toBe(
      'Must be one line, without line breaks.',
    );
    expect(input(opened.root, 'copyrightLine').value).toBe('A line');
  });

  it('offers the latest settings when somebody else changed them first', () => {
    const opened = open();
    type(opened, 'companyName', 'Mine');
    save(opened);
    opened.saves[0].answer.error(
      refused('SITE_SETTINGS_STALE', { editCounter: 4 }, 409),
    );
    opened.fixture.detectChanges();
    expect(said(opened.root.querySelector('form > [role="alert"]'))).toContain(
      'Somebody else changed the site settings',
    );
    button(opened.root, 'Load the latest').click();
    opened.reads[1].next(
      someSettings({ companyName: 'Theirs', editCounter: 4 }),
    );
    opened.fixture.detectChanges();
    expect(input(opened.root, 'companyName').value).toBe('Theirs');
    expect(opened.root.querySelector('form > [role="alert"]')).toBeNull();
  });

  it('says the settings could not be saved when the call fails, and keeps what was typed', () => {
    const opened = open();
    type(opened, 'companyName', 'Harbour and Finch');
    save(opened);
    opened.saves[0].answer.error(new Error('offline'));
    opened.fixture.detectChanges();
    expect(said(opened.root.querySelector('form > [role="alert"]'))).toContain(
      'The settings could not be saved',
    );
    expect(input(opened.root, 'companyName').value).toBe('Harbour and Finch');
    expect(button(opened.root, 'Save changes').disabled).toBe(false);
  });

  it('does not send a second save while the first is under way', () => {
    const opened = open();
    type(opened, 'companyName', 'Harbour and Finch');
    save(opened);
    save(opened);
    expect(opened.saves).toHaveLength(1);
  });
});
