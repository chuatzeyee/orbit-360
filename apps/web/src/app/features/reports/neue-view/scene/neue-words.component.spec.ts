import { TestBed } from '@angular/core/testing';
import { NeueWordsComponent } from './neue-words.component';

function draw(text: string): HTMLElement {
  const fixture = TestBed.createComponent(NeueWordsComponent);
  fixture.componentRef.setInput('text', text);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('NeueWordsComponent', () => {
  it('wraps each word for the entrance of a title', () => {
    const host = draw('Strong & Steady Hands');
    const words = Array.from(host.querySelectorAll('span.nv-w'));

    expect(words).toHaveLength(4);
    expect(
      words.map(
        (word) => word.querySelector(':scope > span.nv-w__i')?.textContent,
      ),
    ).toEqual(['Strong', '&', 'Steady', 'Hands']);
    expect(host.querySelectorAll('.nv-w__i')).toHaveLength(4);
  });

  it('reads as the text, with single spaces between the words', () => {
    expect(draw('How to read this').textContent).toBe('How to read this');
    expect(draw('  Quiet \n  Start ').textContent).toBe('Quiet Start');
  });

  it('draws nothing for an empty text', () => {
    const host = draw('   ');

    expect(host.querySelectorAll('.nv-w')).toHaveLength(0);
    expect(host.textContent).toBe('');
  });
});
