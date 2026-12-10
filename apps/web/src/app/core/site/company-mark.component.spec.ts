import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SessionService } from '../auth/session.service';
import { GOOGLE_OFFERED } from './front-door';
import { CompanyMarkComponent } from './company-mark.component';
import { A_LOGO, someSettings, withLogo } from './site.testing';
import { SiteSettingsStore } from './site-settings.store';

function render(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(CompanyMarkComponent);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

describe('CompanyMarkComponent', () => {
  it('draws nothing until the settings have been read', () => {
    expect(render().root.textContent?.trim()).toBe('');
  });

  it('says Orbit, with no logo, at the front door of a build that offers Google sign-in', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: GOOGLE_OFFERED, useValue: true },
        { provide: SessionService, useValue: { person: signal(null) } },
      ],
    });
    TestBed.inject(SiteSettingsStore).set(withLogo());
    const { root } = render();
    expect(root.querySelector('.name')?.textContent).toBe('Orbit');
    expect(root.querySelector('img')).toBeNull();
  });

  it('shows the name alone where no logo is set', () => {
    TestBed.inject(SiteSettingsStore).set(someSettings());
    const { root } = render();
    expect(root.querySelector('.name')?.textContent).toBe('Larkfield Works');
    expect(root.querySelector('img')).toBeNull();
  });

  it('shows the logo as a picture in an img element, never as markup of the page', () => {
    TestBed.inject(SiteSettingsStore).set(withLogo());
    const { root } = render();
    const picture = root.querySelector('img');
    expect(picture?.getAttribute('src')).toBe(A_LOGO);
    // The name is beside it as text, so the picture says nothing of its own.
    expect(picture?.getAttribute('alt')).toBe('');
    expect(root.querySelector('svg')).toBeNull();
    expect(root.querySelector('.name')?.textContent).toBe('Larkfield Works');
  });

  it('writes a name as text, whatever it holds', () => {
    TestBed.inject(SiteSettingsStore).set(
      someSettings({ companyName: '<img src=x onerror=alert(1)>' }),
    );
    const { root } = render();
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('.name')?.textContent).toBe(
      '<img src=x onerror=alert(1)>',
    );
  });

  it('keeps the name for screen readers only where the logo stands alone', () => {
    TestBed.inject(SiteSettingsStore).set(withLogo());
    expect(
      render({ logoAlone: true })
        .root.querySelector('.name')
        ?.classList.contains('vh'),
    ).toBe(true);
  });

  it('still shows the name where the logo would stand alone but none is set', () => {
    TestBed.inject(SiteSettingsStore).set(someSettings());
    expect(
      render({ logoAlone: true })
        .root.querySelector('.name')
        ?.classList.contains('vh'),
    ).toBe(false);
  });

  it('follows a change of the settings', () => {
    const store = TestBed.inject(SiteSettingsStore);
    store.set(someSettings());
    const { fixture, root } = render();
    store.set(someSettings({ companyName: 'Harbour and Finch' }));
    fixture.detectChanges();
    expect(root.querySelector('.name')?.textContent).toBe('Harbour and Finch');
  });
});
