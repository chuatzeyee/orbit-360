import { TestBed } from '@angular/core/testing';
import { AvatarComponent } from './avatar.component';

describe('avatar', () => {
  function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(AvatarComponent);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('is a disc showing the initials of the display name', () => {
    const host = render({ name: 'Tansy Wynn Lowe' });
    expect(host.classList.contains('disc')).toBe(true);
    expect(host.textContent?.trim()).toBe('TW');
  });

  it('never identifies anyone alone: it is hidden from assistive technology', () => {
    expect(render({ name: 'Tansy Wynn Lowe' }).getAttribute('aria-hidden')).toBe('true');
  });

  it.each([1, 2, 3, 4, 5])('carries reviewee colour %i as data-who', (who) => {
    expect(render({ name: 'Nurul Hartley', who }).getAttribute('data-who')).toBe(String(who));
  });

  it('carries no reviewee colour unless given one', () => {
    expect(render({ name: 'Nurul Hartley' }).hasAttribute('data-who')).toBe(false);
  });

  it('keeps the initials as text beside the completion ring', () => {
    const host = render({ name: 'Lise Jo Hurst', who: 4, progress: 50 });
    expect(host.classList.contains('av')).toBe(true);
    expect(host.classList.contains('disc')).toBe(false);
    expect(host.querySelector('span')?.textContent).toBe('LJ');
    expect(host.querySelector('svg .av-arc')).not.toBeNull();
  });

  it('sets the ring to the share of required answers given', () => {
    expect(render({ name: 'Lise Jo Hurst', progress: 33 }).style.getPropertyValue('--p')).toBe('33');
  });

  it('holds the ring between nothing and complete', () => {
    expect(render({ name: 'A B', progress: 140 }).style.getPropertyValue('--p')).toBe('100');
    expect(render({ name: 'A B', progress: -5 }).style.getPropertyValue('--p')).toBe('0');
  });

  it('can be drawn small', () => {
    expect(render({ name: 'A B', size: 'sm' }).classList.contains('sm')).toBe(true);
  });
});
