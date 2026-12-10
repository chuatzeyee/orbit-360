import type { IsoDateTime } from '@orbit360/contract';
import { render, said } from '../testing/render.testing';
import { SaveStatusComponent } from './save-status.component';

const AT = '2026-11-26T02:42:00.000Z' as IsoDateTime; // 10:42 in product time
const TODAY = new Date('2026-11-26T05:00:00.000Z');

function draw(state: string, savedAt: IsoDateTime | null = AT) {
  vi.useFakeTimers({ now: TODAY, toFake: ['Date'] });
  const fixture = render(SaveStatusComponent, { state, savedAt });
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

describe('SaveStatusComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('says "Saved at" with the time the server confirmed', () => {
    expect(said(draw('CLEAN').root)).toBe('Saved at 10:42');
  });

  it('gives the date as well where the draft was last saved on another day', () => {
    expect(said(draw('CLEAN', '2026-11-20T02:42:00.000Z' as IsoDateTime).root)).toBe('Saved at 20 Nov 2026, 10:42');
  });

  it('says "Unsaved changes" while the draft differs from what is stored, and never "Saved"', () => {
    expect(said(draw('DIRTY').root)).toBe('Unsaved changes');
  });

  it('says "Saving" while the save is in flight, and "Publishing" during a publication', () => {
    expect(said(draw('SAVING').root)).toBe('Saving');
    expect(said(draw('PUBLISHING').root)).toBe('Publishing');
  });

  it('says "Not saved" after a failed save, as a shape and words, and offers to try again', () => {
    const { fixture, root } = draw('NOT_SAVED');
    const asked = vi.fn();
    fixture.componentInstance.tryAgain.subscribe(asked);

    expect(said(root.querySelector('.save-state'))).toBe('Not saved');
    expect(root.querySelector('.save-state.bad svg')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('button')?.click();

    expect(said(root.querySelector('button'))).toBe('Try again');
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('a survey not yet created has nothing saved, and says so', () => {
    expect(said(draw('CLEAN', null).root)).toBe('Nothing to save yet');
  });

  it('is announced politely, without moving focus', () => {
    expect(draw('CLEAN').root.querySelector('[role="status"]')).not.toBeNull();
  });
});
