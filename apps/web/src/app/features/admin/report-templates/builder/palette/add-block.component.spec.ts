import { TestBed } from '@angular/core/testing';
import { loadedBuilder } from '../testing/builder.testing';
import { BLOCK_KINDS } from '../words';
import { AddBlockComponent } from './add-block.component';

// The test browser has no modal dialogs: opening one sets the attribute, closing one clears it.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

function open() {
  const set = loadedBuilder();
  const fixture = TestBed.createComponent(AddBlockComponent);
  fixture.componentRef.setInput('open', true);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const names = () =>
    Array.from(root.querySelectorAll('.kind .name')).map(
      (el) => el.textContent,
    );
  return { ...set, fixture, root, names };
}

describe('AddBlockComponent', () => {
  it('offers every kind of block with what it shows', () => {
    const { names, root } = open();

    expect(names()).toEqual(Object.values(BLOCK_KINDS));
    expect(root.querySelectorAll('.purpose')).toHaveLength(names().length);
  });

  it('finds a kind by its name or by what it shows', () => {
    const { names, root, fixture } = open();
    const box = root.querySelector<HTMLInputElement>('input');
    if (!box) throw new Error('no search');

    box.value = 'averages';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(names()).toEqual(['Table']);

    box.value = 'zzz';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(names()).toEqual([]);
    expect(root.querySelector('.none')?.textContent).toContain(
      'No block has that name',
    );
  });

  it('adds the block pressed to the page shown, chooses it and closes', () => {
    const { store, root, fixture } = open();
    const before = store.page()?.blocks.length ?? 0;
    const table = Array.from(
      root.querySelectorAll<HTMLButtonElement>('.kind'),
    ).find((button) => button.textContent?.includes('Table'));

    table?.click();
    fixture.detectChanges();

    expect(store.page()?.blocks).toHaveLength(before + 1);
    expect(store.block()?.kind).toBe('TABLE');
    expect(store.said()).toBe('Table added');
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('adds the first block found on Enter in the search, and closes on Escape', () => {
    const { store, root, fixture } = open();
    const before = store.page()?.blocks.length ?? 0;
    const box = root.querySelector<HTMLInputElement>('input');
    if (!box) throw new Error('no search');
    box.value = 'averages';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(store.page()?.blocks).toHaveLength(before + 1);
    expect(store.block()?.kind).toBe('TABLE');

    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);
  });
});
