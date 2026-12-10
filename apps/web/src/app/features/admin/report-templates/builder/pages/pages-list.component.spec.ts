import { TestBed } from '@angular/core/testing';
import { loadedBuilder } from '../testing/builder.testing';
import { PagesListComponent } from './pages-list.component';

function open() {
  const set = loadedBuilder();
  const fixture = TestBed.createComponent(PagesListComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const rows = () =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('.prow'));
  const names = () =>
    Array.from(root.querySelectorAll('.name')).map((el) => el.textContent);
  const press = (label: string) => {
    const button = root.querySelector<HTMLButtonElement>(
      `button[aria-label="${label}"]`,
    );
    if (!button) throw new Error(`no button ${label}`);
    button.click();
    fixture.detectChanges();
  };
  return { ...set, fixture, root, rows, names, press };
}

describe('PagesListComponent', () => {
  it('lists the pages in order and marks the one shown', () => {
    const { store, rows, names } = open();

    expect(names()).toEqual(store.design()?.pages.map(({ name }) => name));
    expect(rows()[0].getAttribute('aria-current')).toBe('true');
    expect(rows()[1].getAttribute('aria-current')).toBeNull();
  });

  it('shows a page when its row is pressed', () => {
    const { store, rows, fixture } = open();

    rows()[1].click();
    fixture.detectChanges();

    expect(store.pageIndex()).toBe(1);
    expect(rows()[1].getAttribute('aria-current')).toBe('true');
  });

  it('adds a page after the one shown and shows it', () => {
    const { store, root, fixture, names } = open();

    root.querySelector<HTMLButtonElement>('.add')?.click();
    fixture.detectChanges();

    expect(names()).toHaveLength(3);
    expect(store.pageIndex()).toBe(1);
    expect(store.canUndo()).toBe(true);
  });

  it('moves a page by its buttons and by Alt with an arrow, saying where it went', () => {
    const { store, rows, names, press, fixture } = open();
    const before = names();

    press('Move down');
    expect(names()).toEqual([before[1], before[0]]);
    expect(store.pageIndex()).toBe(1);
    expect(store.said()).toBe('Page moved to place 2');

    rows()[1].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true }),
    );
    fixture.detectChanges();
    expect(names()).toEqual(before);
    expect(store.pageIndex()).toBe(0);
  });

  it('never deletes the only page', () => {
    const { press, root, names } = open();

    press('Delete page');
    expect(names()).toHaveLength(1);
    expect(
      root.querySelector<HTMLButtonElement>('button[aria-label="Delete page"]')
        ?.disabled,
    ).toBe(true);
  });

  it('offers no way to change a design that is read only', () => {
    const { store, fixture, root } = open();
    // A draft that is gone: the template as published.
    store.state.update((state) =>
      state.kind === 'READY'
        ? { ...state, detail: { ...state.detail, draft: null } }
        : state,
    );
    fixture.detectChanges();

    expect(root.querySelector('.add')).toBeNull();
    expect(root.querySelector('.acts')).toBeNull();
  });
});
