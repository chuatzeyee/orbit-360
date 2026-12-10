import { TestBed } from '@angular/core/testing';
import { SkeletonComponent } from './skeleton.component';

describe('skeleton', () => {
  function render(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(SkeletonComponent);
    fixture.componentRef.setInput('label', 'Loading the report');
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const text = () => {
      fixture.detectChanges();
      return host.querySelector('.skel-text');
    };
    return { host, text };
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('is a region reported as busy', () => {
    expect(render().host.getAttribute('aria-busy')).toBe('true');
  });

  it('stands blocks where the content will be', () => {
    expect(render().host.querySelectorAll('.skel')).toHaveLength(3);
    expect(render({ lines: 5 }).host.querySelectorAll('.skel')).toHaveLength(5);
  });

  it('says what is loading at one second, and not before', () => {
    const { text } = render();
    expect(text()).toBeNull();
    vi.advanceTimersByTime(999);
    expect(text()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(text()?.textContent?.trim()).toBe('Loading the report');
  });

  it('the line of text is plain text: nothing inside the busy region claims to announce', () => {
    // Assistive technology holds back changes inside a busy region, so a live region
    // there may never speak. The end of loading is announced by the announcer.
    const { host, text } = render();
    vi.advanceTimersByTime(1000);
    expect(text()).not.toBeNull();
    expect(host.querySelector('[role="status"], [role="alert"], [aria-live]')).toBeNull();
  });

  it('draws no line of text when it is not told what is loading', () => {
    const { text } = render({ label: '' });
    vi.advanceTimersByTime(5000);
    expect(text()).toBeNull();
  });
});
