import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BreadcrumbsComponent, type Crumb } from './breadcrumbs.component';

const WAY: readonly Crumb[] = [
  { label: 'Reports', link: '/admin/reports', icon: 'report' },
  {
    label: 'Engineering 360, Q3 2026',
    link: '/admin/reports/c-1',
    icon: 'cycle',
  },
  { label: 'Caspian Wrenlow' },
];

function render(crumbs: readonly Crumb[] = WAY) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(BreadcrumbsComponent);
  fixture.componentRef.setInput('crumbs', crumbs);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const words = (root: ParentNode, selector: string) =>
  Array.from(root.querySelectorAll(selector), (element) =>
    element.textContent?.trim(),
  );

describe('BreadcrumbsComponent', () => {
  it('is a navigation region named Breadcrumb, holding an ordered list', () => {
    const root = render();

    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe(
      'Breadcrumb',
    );
    expect(root.querySelector('nav > ol')).not.toBeNull();
  });

  it('links every crumb but the last, which is plain text marked as the current page', () => {
    const root = render();

    expect(words(root, 'li:not(.more) > a')).toEqual([
      'Reports',
      'Engineering 360, Q3 2026',
    ]);
    expect(root.querySelector('li:not(.more) > a')?.getAttribute('href')).toBe(
      '/admin/reports',
    );
    const current = root.querySelector('[aria-current="page"]');
    expect(current?.tagName).toBe('SPAN');
    expect(current?.textContent?.trim()).toBe('Caspian Wrenlow');
  });

  it('draws the area icons and the chevrons as decoration', () => {
    const root = render();

    expect(root.querySelectorAll('li.sep')).toHaveLength(2);
    for (const sep of Array.from(root.querySelectorAll('li.sep'))) {
      expect(sep.getAttribute('aria-hidden')).toBe('true');
    }
    for (const icon of Array.from(root.querySelectorAll('svg'))) {
      expect(icon.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('gives phones an ellipsis that leads to the parent, named for it, and marks the middle crumbs to fold', () => {
    const root = render();

    const more = root.querySelector('li.more a');
    expect(more?.getAttribute('href')).toBe('/admin/reports/c-1');
    expect(more?.getAttribute('aria-label')).toBe('Engineering 360, Q3 2026');
    expect(words(root, 'li.mid:not(.sep)')).toEqual([
      'Engineering 360, Q3 2026',
    ]);
  });

  it('has nothing to fold with two crumbs', () => {
    const root = render(WAY.slice(1));

    expect(root.querySelector('li.more, li.mid')).toBeNull();
  });
});
