import { TestBed } from '@angular/core/testing';
import { SessionService } from '../auth';
import { FOLLOWED_EVENT } from './demo-events';
import { provideFollowOtherTabs } from './follow-other-tabs';

describe('following another tab', () => {
  function setUp() {
    const refresh = vi.fn(() => Promise.resolve());
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: { refresh } },
        provideFollowOtherTabs(),
      ],
    });
    // The application starts: its initialisers run.
    TestBed.inject(SessionService);
    return refresh;
  }

  it('asks who is signed in again when another tab has changed the demonstration', () => {
    const refresh = setUp();
    expect(refresh).not.toHaveBeenCalled();

    document.dispatchEvent(new CustomEvent(FOLLOWED_EVENT));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('stops listening once the application is gone', () => {
    const refresh = setUp();
    TestBed.resetTestingModule();

    document.dispatchEvent(new CustomEvent(FOLLOWED_EVENT));

    expect(refresh).not.toHaveBeenCalled();
  });
});
