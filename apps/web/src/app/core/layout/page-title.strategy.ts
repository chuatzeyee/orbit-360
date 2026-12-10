import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { SiteSettingsStore } from '../site/site-settings.store';
import { currentSection } from './navigation';

const PRODUCT = 'Orbit 360';

/**
 * The browser's title: "{page} | {company} | Orbit 360", the company being the
 * name the site settings give; until they have been read, and where the page
 * has no name, the parts that are known. A route's own title is the
 * name of its page, with the record's name where the page is about one record; it never
 * holds a result or a count of responses.
 *
 * Until every route declares a title, a route without one takes the name of
 * its section from the navigation table.
 */
@Injectable()
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly store = inject(SiteSettingsStore);
  private readonly company = computed(
    () => this.store.settings()?.companyName.trim() || null,
  );
  private readonly page = signal<string | null>(null);

  constructor() {
    super();
    // The title follows the company's name when it is read, or changed, after the page was named.
    effect(() => {
      const parts = [this.page(), this.company(), PRODUCT].filter(Boolean);
      const title = parts.join(' | ');
      untracked(() => {
        if (this.named) {
          this.title.setTitle(title);
        }
      });
    });
  }

  /** Nothing is written before the router has named a page: the document keeps the title it was served with. */
  private named = false;

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page =
      this.buildTitle(snapshot) ?? currentSection(snapshot.url)?.label ?? null;
    this.named = true;
    this.page.set(page);
    this.title.setTitle(
      [page, this.company(), PRODUCT].filter(Boolean).join(' | '),
    );
  }
}
