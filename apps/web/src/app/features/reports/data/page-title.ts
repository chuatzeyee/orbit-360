import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import {
  recordTitle,
  titleCompany,
} from '../../../core/layout/page-title.strategy';

/**
 * The browser's title of a page about one record, once the record's name is known: the
 * name, then the organisation's, then the product's, as every page's title is formed. A route's own
 * title stands until then. It never holds a result or a count.
 */
@Injectable({ providedIn: 'root' })
export class RecordTitle {
  private readonly title = inject(Title);
  private readonly company = titleCompany();

  set(name: string): void {
    this.title.setTitle(recordTitle(name, this.company()));
  }
}
