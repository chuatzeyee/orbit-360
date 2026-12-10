import { TestBed } from '@angular/core/testing';
import type { SiteSettings } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { someSettings } from './site.testing';
import { SiteSettingsLoader, SiteSettingsStore } from './site-settings.store';

function set() {
  const asked: string[] = [];
  const answers: Subject<SiteSettings>[] = [];
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ApiClientService,
        useValue: {
          get: (path: string) => {
            asked.push(path);
            const answer = new Subject<SiteSettings>();
            answers.push(answer);
            return answer;
          },
        },
      },
    ],
  });
  return {
    asked,
    answers,
    store: TestBed.inject(SiteSettingsStore),
    loader: TestBed.inject(SiteSettingsLoader),
  };
}

describe('the site settings as the shell holds them', () => {
  it('holds nothing until they have been read', () => {
    const { store } = set();
    expect(store.settings()).toBeNull();
    expect(store.failed()).toBe(false);
  });

  it('reads them from the public operation', () => {
    const { store, loader, asked, answers } = set();
    loader.load();
    expect(asked).toEqual(['/site-settings']);
    answers[0].next(someSettings());
    expect(store.settings()?.companyName).toBe('Larkfield Works');
  });

  it('says so when they could not be read, keeps what it had, and recovers on the next reading', () => {
    const { store, loader, answers } = set();
    store.set(someSettings());
    loader.load();
    answers[0].error(new Error('offline'));
    expect(store.failed()).toBe(true);
    expect(store.settings()?.companyName).toBe('Larkfield Works');
    loader.load();
    answers[1].next(someSettings({ companyName: 'Harbour and Finch' }));
    expect(store.failed()).toBe(false);
    expect(store.settings()?.companyName).toBe('Harbour and Finch');
  });
});
