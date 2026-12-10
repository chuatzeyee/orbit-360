import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmptyStateComponent } from './empty-state.component';

@Component({
  imports: [EmptyStateComponent],
  template: `
    <app-empty-state
      heading="There are no surveys yet."
      detail="A survey is the set of questions a cycle asks."
    >
      @if (mayCreate()) {
        <button type="button" class="btn primary">New survey</button>
      }
    </app-empty-state>
  `,
})
class HostComponent {
  readonly mayCreate = signal(true);
}

describe('empty state', () => {
  function render(mayCreate: boolean) {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.mayCreate.set(mayCreate);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('app-empty-state') as HTMLElement;
  }

  it('says what would be here, then how it comes to be here', () => {
    const paragraphs = Array.from(render(true).querySelectorAll('p'), (p) => p.textContent?.trim());
    expect(paragraphs).toEqual([
      'There are no surveys yet.',
      'A survey is the set of questions a cycle asks.',
    ]);
  });

  it('offers the action that makes it so when one is given', () => {
    expect(render(true).querySelector('.empty-action button')?.textContent?.trim()).toBe('New survey');
  });

  it('shows the two sentences without a button to a person who may not take the action', () => {
    const host = render(false);
    expect(host.querySelector('button')).toBeNull();
    expect(host.querySelector('.empty-action')?.childElementCount).toBe(0);
    expect(host.querySelectorAll('p')).toHaveLength(2);
  });

  it('has no illustration and no icon unless one is named', () => {
    expect(render(true).querySelector('svg, img')).toBeNull();
  });
});

@Component({
  imports: [EmptyStateComponent],
  template: `
    <app-empty-state
      heading="Nothing to answer"
      detail="You are all caught up."
      illustration="empty-list"
      icon="cycle"
      tone="amber"
    />
  `,
})
class IllustratedHostComponent {}

describe('empty state with a graphic', () => {
  function render() {
    const fixture = TestBed.createComponent(IllustratedHostComponent);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('app-empty-state') as HTMLElement;
  }

  it('stands centred with the named graphic, hidden from assistive technology', () => {
    const host = render();
    expect(host.classList.contains('illustrated')).toBe(true);
    const graphic = host.querySelector('app-illustration') as HTMLElement;
    expect(graphic.getAttribute('aria-hidden')).toBe('true');
    expect(graphic.querySelectorAll('path.arc')).toHaveLength(4);
  });

  it('draws the area tile it is given', () => {
    const tile = render().querySelector('app-illustration .tile') as HTMLElement;
    expect(tile.querySelector('use')?.getAttribute('href')).toBe('#i-cycle');
    expect(tile.style.getPropertyValue('--td')).toBe('var(--amber-deep)');
  });
});
