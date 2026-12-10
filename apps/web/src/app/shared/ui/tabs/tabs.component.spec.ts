import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TabPanelComponent, TabsComponent } from './tabs.component';

@Component({
  imports: [TabsComponent, TabPanelComponent],
  template: `
    <app-tabs label="Comments, one for each reviewee" [(selected)]="selected">
      <app-tab-panel key="tw" label="Tansy Wynn Lowe" note="64 words">First comment</app-tab-panel>
      <app-tab-panel key="rk" label="Rajesh Keswick" note="Nothing yet">Second comment</app-tab-panel>
      <app-tab-panel key="nh" label="Nurul Hartley">Third comment</app-tab-panel>
    </app-tabs>
  `,
})
class HostComponent {
  readonly selected = signal<string | undefined>(undefined);
}

describe('tabs', () => {
  function render(selected?: string) {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.selected.set(selected);
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    const root = fixture.nativeElement as HTMLElement;
    const tabs = () => Array.from(root.querySelectorAll<HTMLElement>('[role="tab"]'));
    const panels = () => Array.from(root.querySelectorAll<HTMLElement>('[role="tabpanel"]'));
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      (document.activeElement as HTMLElement).dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };
    const chosen = () => tabs().findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    return { fixture, root, tabs, panels, press, chosen, host: fixture.componentInstance };
  }

  afterEach(() => document.body.replaceChildren());

  it('is a named list of tabs with a panel for each', () => {
    const { root, tabs, panels } = render();
    const list = root.querySelector('[role="tablist"]');
    expect(list?.getAttribute('aria-label')).toBe('Comments, one for each reviewee');
    expect(tabs()).toHaveLength(3);
    expect(panels()).toHaveLength(3);
    expect(tabs().every((tab) => tab.tagName === 'BUTTON' && list?.contains(tab))).toBe(true);
  });

  it('selects the first tab unless told otherwise, and reports the selected one', () => {
    expect(render().chosen()).toBe(0);
    const { tabs, chosen } = render('rk');
    expect(chosen()).toBe(1);
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
  });

  it('keeps only the selected tab in the tab order', () => {
    const { tabs } = render('rk');
    expect(tabs().map((tab) => tab.tabIndex)).toEqual([-1, 0, -1]);
  });

  it('ties each panel to its tab and shows only the selected one', () => {
    const { tabs, panels } = render('nh');
    tabs().forEach((tab, index) => {
      expect(tab.getAttribute('aria-controls')).toBe(panels()[index].id);
      expect(panels()[index].getAttribute('aria-labelledby')).toBe(tab.id);
    });
    expect(panels().map((panel) => panel.hidden)).toEqual([true, true, false]);
    expect(panels()[2].textContent?.trim()).toBe('Third comment');
  });

  it('Right and Left move and select, and go round at the ends', () => {
    const { tabs, press, chosen, host } = render();
    tabs()[0].focus();
    press('ArrowRight');
    expect(chosen()).toBe(1);
    expect(document.activeElement).toBe(tabs()[1]);
    expect(host.selected()).toBe('rk');
    press('ArrowRight');
    press('ArrowRight');
    expect(chosen()).toBe(0);
    press('ArrowLeft');
    expect(chosen()).toBe(2);
    expect(document.activeElement).toBe(tabs()[2]);
  });

  it('Home and End move to the first and the last tab and select them', () => {
    const { tabs, press, chosen } = render('rk');
    tabs()[1].focus();
    const end = press('End');
    expect(chosen()).toBe(2);
    expect(end.defaultPrevented).toBe(true);
    press('Home');
    expect(chosen()).toBe(0);
    expect(document.activeElement).toBe(tabs()[0]);
  });

  it('leaves every other key alone', () => {
    const { tabs, press, chosen } = render();
    tabs()[0].focus();
    expect(press('a').defaultPrevented).toBe(false);
    expect(chosen()).toBe(0);
  });

  it('a press selects a tab', () => {
    const { fixture, tabs, panels, host } = render();
    tabs()[2].click();
    fixture.detectChanges();
    expect(host.selected()).toBe('nh');
    expect(panels().map((panel) => panel.hidden)).toEqual([true, true, false]);
  });

  it('a tab may carry a second line', () => {
    const { tabs } = render();
    expect(tabs()[0].querySelector('.tab-note')?.textContent?.trim()).toBe('64 words');
    expect(tabs()[2].querySelector('.tab-note')).toBeNull();
  });
});
