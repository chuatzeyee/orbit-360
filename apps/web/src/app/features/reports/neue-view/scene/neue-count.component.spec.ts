import { TestBed } from '@angular/core/testing';
import { NeueCountComponent } from './neue-count.component';

function draw(text: string) {
  const fixture = TestBed.createComponent(NeueCountComponent);
  fixture.componentRef.setInput('text', text);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return {
    read: host.querySelector('span.vh'),
    seen: host.querySelector('span[aria-hidden="true"]'),
    counting: host.querySelectorAll('[data-count]'),
  };
}

describe('NeueCountComponent', () => {
  it("writes a figure to count up to, and keeps the server's text for a reader", () => {
    const { read, seen } = draw('8.3');

    expect(seen?.getAttribute('data-count')).toBe('8.3');
    expect(seen?.textContent).toBe('8.3');
    expect(read?.textContent).toBe('8.3');
  });

  it('counts a whole number and a zero the server sent', () => {
    expect(draw('12').seen?.getAttribute('data-count')).toBe('12');
    expect(draw('0').seen?.getAttribute('data-count')).toBe('0');
  });

  it('never counts up to words: a stand-in is drawn as it is', () => {
    for (const text of [
      'Not shown',
      'No rating',
      '',
      '8,3',
      '-1',
      '1e3',
      ' 5',
    ]) {
      const { seen, read, counting } = draw(text);

      expect(counting, text).toHaveLength(0);
      expect(seen?.textContent, text).toBe(text);
      expect(read?.textContent, text).toBe(text);
    }
  });
});
