import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import type { SiteSettings } from '@orbit360/contract';
import { of, throwError } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { SiteSettingsStore } from '../../core/site/site-settings.store';
import { someSettings } from '../../core/site/site.testing';
import { LOGO_STUDIO, type LogoStudio } from '../../platform/logo-pick';
import { SetupLogoComponent } from './setup-logo.component';

// jsdom has no modal dialog: stood in as the element being open.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

const studio: LogoStudio = {
  open: async () => ({
    source: {} as CanvasImageSource,
    width: 300,
    height: 300,
    vector: false,
    close: () => undefined,
  }),
  paint: () => undefined,
  png: async () => new Uint8Array([137, 80, 78, 71]),
};
const LOGO = 'data:image/png;base64,iVBORw==';

async function render({
  query = {} as Record<string, string>,
  put = vi.fn(),
  can = true,
} = {}) {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOGO_STUDIO, useValue: studio },
      { provide: ApiClientService, useValue: { put } },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
      },
    ],
  });
  const site = TestBed.inject(SiteSettingsStore);
  site.set(someSettings());
  const fixture = TestBed.createComponent(SetupLogoComponent);
  fixture.componentRef.setInput('can', can);
  const page = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await new Promise((done) => setTimeout(done, 0));
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const choose = async (type = 'image/png') => {
    const input = page.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'mark', { type })],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await settle();
  };
  const use = async () => {
    Array.from(page.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Use logo')
      ?.click();
    await settle();
  };
  const mark = () => page.querySelector('.mark') as HTMLButtonElement;
  const said = () => page.querySelector('.said')?.textContent ?? '';
  return { page, site, put, choose, use, mark, said };
}

describe('SetupLogoComponent', () => {
  it('is the organisation’s initials until it has a logo, and says nothing', async () => {
    const { mark, said } = await render();

    expect(mark().getAttribute('aria-label')).toBe('Add a logo');
    expect(mark().textContent?.trim()).toBe('LW');
    expect(said()).toBe('');
  });

  it('keeps the logo framed at once, with everything else the settings hold unchanged', async () => {
    const saved: SiteSettings = someSettings({
      logo: { mediaType: 'image/png', dataUrl: LOGO, byteSize: 4 },
      editCounter: 4,
    });
    const put = vi.fn(() => of(saved));
    const { choose, use, mark, site } = await render({ put });
    const before = someSettings();

    await choose();
    expect(put).not.toHaveBeenCalled();
    await use();

    expect(put).toHaveBeenCalledExactlyOnceWith('/site-settings', {
      companyName: before.companyName,
      logo: { dataUrl: LOGO },
      copyrightLine: before.copyrightLine,
      privacyPolicy: before.privacyPolicy.content,
      termsOfUse: before.termsOfUse.content,
      editCounter: before.editCounter,
    });
    expect(site.settings()).toBe(saved);
    expect(mark().getAttribute('aria-label')).toBe('Change logo');
    expect(mark().querySelector('img')?.getAttribute('src')).toBe(LOGO);
  });

  it('says that the logo chosen while registering was not kept, until one is', async () => {
    const put = vi.fn(() =>
      of(
        someSettings({
          logo: { mediaType: 'image/png', dataUrl: LOGO, byteSize: 4 },
        }),
      ),
    );
    const { said, choose, use } = await render({
      query: { step: 'welcome', logo: 'unsaved' },
      put,
    });

    expect(said()).toBe('The logo was not saved. Choose it again');

    await choose();
    await use();
    expect(said()).toBe('');
  });

  it('says why a file is not taken, and why a logo was not kept, and shows none', async () => {
    const put = vi.fn(() =>
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    const { said, choose, use, mark } = await render({ put });

    await choose('text/plain');
    expect(said()).toBe('Choose a PNG, JPEG, WebP or SVG picture');

    await choose();
    await use();
    expect(put).toHaveBeenCalledTimes(1);
    expect(said()).not.toBe('');
    expect(mark().querySelector('img')).toBeNull();
  });

  it('is no control for anybody but a super administrator', async () => {
    const { mark } = await render({ can: false });

    expect(mark().disabled).toBe(true);
  });
});
