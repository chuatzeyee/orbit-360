import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ToastService } from '../../shared/services/toast.service';
import { ApiClientService } from '../api/api-client.service';
import { FRESH_LOAD } from '../auth';
import { DemoKeeping } from '../backend/demo-keeping';
import { FixtureFooterToolsComponent } from './fixture-footer-tools.component';

async function render(answer = of(null) as ReturnType<typeof of>) {
  // The unit runner's document does not open a dialog: stood in as the platform does it.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  const post = vi.fn(() => answer);
  const freshLoad = vi.fn();
  const fail = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      { provide: ApiClientService, useValue: { post } },
      { provide: FRESH_LOAD, useValue: freshLoad },
      { provide: ToastService, useValue: { fail } },
    ],
  });
  const fixture = TestBed.createComponent(FixtureFooterToolsComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const settle = () => fixture.detectChanges();
  const press = (words: string) => {
    Array.from(root.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === words)
      ?.click();
    settle();
  };
  const notices = () =>
    Array.from(root.querySelectorAll('.unkept'), (line) =>
      line.textContent?.trim(),
    );
  return { root, settle, press, notices, post, freshLoad, fail };
}

describe('the footer tools of the test-only build', () => {
  it('says plainly that every person and every figure is invented', async () => {
    const { root } = await render();

    expect(root.querySelector('.copy.demo')?.textContent?.trim()).toBe(
      'Demonstration mode. Every person and every figure here is invented.',
    );
  });

  describe('what the browser keeps', () => {
    it('says nothing while the browser keeps what is changed between visits', async () => {
      const { notices } = await render();

      expect(notices()).toEqual([]);
    });

    it('says that changes last only as long as the tab when the browser keeps nothing between visits', async () => {
      const { root, notices, settle } = await render();
      TestBed.inject(DemoKeeping).lasting.set('TAB');
      settle();

      expect(notices()).toEqual([
        'This browser is not keeping the demonstration between visits. What you change lasts until this tab is closed.',
      ]);
      expect(root.querySelector('.unkept')?.getAttribute('role')).toBe('status');
    });

    it('says that changes are lost on signing out where nothing at all can be kept', async () => {
      const { notices, settle } = await render();
      TestBed.inject(DemoKeeping).lasting.set('NONE');
      settle();

      expect(notices()).toEqual([
        'This browser is not keeping the demonstration. What you change is lost when you sign out or load the page again.',
      ]);
    });
  });

  describe('resetting', () => {
    it('sends nothing until it is confirmed', async () => {
      const { root, post, press } = await render();

      press('Reset the demonstration');

      expect(post).not.toHaveBeenCalled();
      expect(root.querySelector('dialog')?.textContent).toContain(
        'What you changed in this browser is discarded.',
      );
    });

    it('restores the seed when confirmed, then loads the sign-in page afresh', async () => {
      const { post, freshLoad, press } = await render();

      press('Reset the demonstration');
      press('Reset');

      expect(post).toHaveBeenCalledWith('/demo/reset', null);
      expect(freshLoad).toHaveBeenCalledWith('/sign-in');
    });

    it('says so when the reset fails, and loads nothing', async () => {
      const { freshLoad, fail, press } = await render(
        throwError(() => new Error('no answer')),
      );

      press('Reset the demonstration');
      press('Reset');

      expect(freshLoad).not.toHaveBeenCalled();
      expect(fail).toHaveBeenCalledOnce();
    });
  });
});
