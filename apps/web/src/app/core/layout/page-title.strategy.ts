import {
  type Signal,
  Injectable,
  Injector,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { SessionService } from '../auth/session.service';
import { SiteSettingsStore } from '../site/site-settings.store';
import { currentSection } from './navigation';

const PRODUCT = 'Orbit';

/**
 * The organisation's name as a title carries it: for a signed-in person
 * only, and nothing where it is only the product's own name again. For a
 * page that names itself after one record; call it where `inject` may be.
 */
export function titleCompany(): Signal<string | null> {
  const store = inject(SiteSettingsStore);
  const session = inject(SessionService);
  return computed(() => {
    const name = session.person()
      ? store.settings()?.companyName.trim() || null
      : null;
    return name === PRODUCT ? null : name;
  });
}

/** The title of a page about one record: "{record} | {organisation} | Orbit". */
export function recordTitle(record: string, company: string | null): string {
  return [record, company, PRODUCT].filter(Boolean).join(' | ');
}

/**
 * The browser's title: "{page} | {organisation} | Orbit" for a signed-in person, the
 * organisation being the name its settings give; until they have been read, and where the page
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
  // Asked for when first read: the session needs the router, which needs this strategy.
  private readonly injector = inject(Injector);
  /**
   * The organisation's name, for a signed-in person only: a signed-out page
   * is Orbit's alone. Nothing where it is only the product's own name again.
   */
  private readonly company = computed(() => {
    const name = this.injector.get(SessionService).person()
      ? this.store.settings()?.companyName.trim() || null
      : null;
    return name === PRODUCT ? null : name;
  });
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
