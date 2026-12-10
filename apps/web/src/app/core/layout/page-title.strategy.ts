import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { currentSection } from './navigation';

const PRODUCT = 'Orbit 360';

/**
 * The browser's title: "{page} | Orbit 360". A route's own title is the
 * name of its page, with the record's name where the page is about one record; it never
 * holds a result or a count of responses.
 *
 * Until every route declares a title, a route without one takes the name of
 * its section from the navigation table, and failing that the product's name alone.
 */
@Injectable()
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page =
      this.buildTitle(snapshot) ?? currentSection(snapshot.url)?.label;
    this.title.setTitle(page ? `${page} | ${PRODUCT}` : PRODUCT);
  }
}
