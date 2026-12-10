import { TestBed } from '@angular/core/testing';
import { TableFootComponent } from './table-foot.component';

const bound = (text: string) => text.replace(/ /g, '\u00a0');

describe('table foot', () => {
  function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(TableFootComponent);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    const pages: number[] = [];
    fixture.componentInstance.pageChange.subscribe((page) => pages.push(page));
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim().startsWith(name));
    return { host, pages, button, count: () => host.querySelector('.tbl-count')?.textContent?.trim() };
  }

  it('says how many rows are shown out of how many', () => {
    expect(render({ shown: 6, total: 58 }).count()).toBe(`Showing ${bound('6 of 58')}`);
  });

  it('says the order when it is given one', () => {
    expect(render({ shown: 6, total: 58, order: 'most surveys first' }).count()).toBe(
      `Showing ${bound('6 of 58')}, most surveys first`,
    );
  });

  it('has the same wording for none and for one', () => {
    expect(render({ shown: 0, total: 0 }).count()).toBe(`Showing ${bound('0 of 0')}`);
    expect(render({ shown: 1, total: 1 }).count()).toBe(`Showing ${bound('1 of 1')}`);
  });

  it('offers no paging where there is one page', () => {
    const { host } = render({ shown: 6, total: 6, page: 1, pageSize: 25 });
    expect(host.querySelector('nav')).toBeNull();
    expect(render({ shown: 6, total: 58 }).host.querySelector('nav')).toBeNull();
  });

  it('says "Page 2 of 5" and offers Previous and Next in a named region', () => {
    const { host, button } = render({ shown: 25, total: 110, page: 2, pageSize: 25 });
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Pages');
    expect(host.querySelector('.tbl-page')?.textContent?.trim()).toBe(bound('Page 2 of 5'));
    expect(button('Previous')?.textContent?.trim()).toBe('Previous page');
    expect(button('Next')?.textContent?.trim()).toBe('Next page');
  });

  it('offers Previous and Next only where there is a page to go to', () => {
    const first = render({ shown: 25, total: 110, page: 1, pageSize: 25 });
    expect(first.button('Previous')).toBeUndefined();
    expect(first.button('Next')).toBeDefined();
    const last = render({ shown: 10, total: 110, page: 5, pageSize: 25 });
    expect(last.button('Previous')).toBeDefined();
    expect(last.button('Next')).toBeUndefined();
  });

  it('asks for the page before and the page after', () => {
    const { pages, button } = render({ shown: 25, total: 110, page: 2, pageSize: 25 });
    button('Next')?.click();
    button('Previous')?.click();
    expect(pages).toEqual([3, 1]);
  });
});
