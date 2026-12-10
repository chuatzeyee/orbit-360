import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PolicyPage } from './policy.page';
import { NO_WORDS, someSettings, words } from './site.testing';
import { SiteSettingsLoader, SiteSettingsStore } from './site-settings.store';

function render(policy: 'privacyPolicy' | 'termsOfUse') {
  const load = vi.fn();
  TestBed.configureTestingModule({
    providers: [{ provide: SiteSettingsLoader, useValue: { load } }],
  });
  const store = TestBed.inject(SiteSettingsStore);
  const fixture = TestBed.createComponent(PolicyPage);
  fixture.componentRef.setInput('policy', policy);
  fixture.detectChanges();
  return { fixture, store, load, root: fixture.nativeElement as HTMLElement };
}

const heading = (root: HTMLElement) =>
  root.querySelector('h1')?.textContent?.trim();

describe('PolicyPage', () => {
  it('names the page while the settings are being read', () => {
    const { root } = render('privacyPolicy');
    expect(heading(root)).toBe('Privacy policy');
    expect(root.querySelector('app-skeleton')).not.toBeNull();
    expect(root.querySelector('app-rich-text')).toBeNull();
  });

  it('shows the privacy policy with whose it is and when it was last updated', () => {
    const { fixture, store, root } = render('privacyPolicy');
    store.set(someSettings());
    fixture.detectChanges();
    expect(root.querySelector('.owner')?.textContent).toBe('Larkfield Works');
    expect(
      root.querySelector('.updated')?.textContent?.replace(/\s+/g, ' ').trim(),
    ).toBe('Last updated 11 Sep 2026');
    expect(root.querySelector('app-rich-text')?.textContent?.trim()).toBe(
      'An example privacy policy.',
    );
  });

  it('shows the terms of use under their own name', () => {
    const { fixture, store, root } = render('termsOfUse');
    store.set(
      someSettings({
        termsOfUse: { content: words('Example terms.'), updatedAt: null },
      }),
    );
    fixture.detectChanges();
    expect(heading(root)).toBe('Terms of use');
    expect(root.querySelector('app-rich-text')?.textContent?.trim()).toBe(
      'Example terms.',
    );
    expect(root.querySelector('.updated')).toBeNull();
  });

  it('says a policy has not been written yet, and gives no date for it', () => {
    const { fixture, store, root } = render('termsOfUse');
    store.set(someSettings());
    fixture.detectChanges();
    expect(root.querySelector('.unwritten')?.textContent?.trim()).toBe(
      'The terms of use have not been written yet.',
    );
    expect(root.querySelector('app-rich-text')).toBeNull();
    expect(root.querySelector('.updated')).toBeNull();
  });

  it('treats a policy of empty paragraphs as not written', () => {
    const { fixture, store, root } = render('privacyPolicy');
    store.set(
      someSettings({
        privacyPolicy: {
          content: { type: 'doc', content: [{ type: 'paragraph' }] },
          updatedAt: someSettings().updatedAt,
        },
      }),
    );
    fixture.detectChanges();
    expect(root.querySelector('.unwritten')).not.toBeNull();
    expect(NO_WORDS.content).toHaveLength(0);
  });

  it('offers to try again when the settings could not be read', () => {
    const { fixture, store, load, root } = render('privacyPolicy');
    store.fail();
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'This page could not be loaded',
    );
    root.querySelector<HTMLButtonElement>('[role="alert"] button')?.click();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('follows the policy when its words change', () => {
    const { fixture, store, root } = render('privacyPolicy');
    store.set(someSettings());
    fixture.detectChanges();
    store.set(
      someSettings({
        privacyPolicy: { content: words('Rewritten.'), updatedAt: null },
      }),
    );
    fixture.detectChanges();
    expect(root.querySelector('app-rich-text')?.textContent?.trim()).toBe(
      'Rewritten.',
    );
  });
});
