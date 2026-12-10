import type { HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { OfferedSurveyVersionSummary, Page } from '@orbit360/contract';
import { firstValueFrom, of } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';
import { SurveyVersionsApi } from './survey-versions.api';

function setUp(answers: readonly unknown[]) {
  const queue = [...answers];
  const client = {
    get: vi.fn((_path: string, _params?: HttpParams) => of(queue.shift())),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: ApiClientService, useValue: client }],
  });
  const asked = () =>
    client.get.mock.calls.map(([path, params]) => [
      path,
      params?.toString() ?? '',
    ]);
  return { client, asked };
}

const version = (versionNumber: number): OfferedSurveyVersionSummary =>
  ({
    id: 'v-1',
    title: 'Team 360',
    versionNumber,
    publishedAt: '2026-11-20T01:30:00.000Z',
  }) as OfferedSurveyVersionSummary;

describe('SurveyVersionsApi', () => {
  it('reads every page of the versions on offer, the route', async () => {
    const first: Page<OfferedSurveyVersionSummary> = {
      items: [version(1), version(2)],
      total: 3,
      page: 1,
      pageSize: 2,
    };
    const second = { ...first, items: [version(3)], page: 2 };
    const { asked } = setUp([first, second]);

    const versions = await firstValueFrom(
      TestBed.inject(SurveyVersionsApi).onOffer(),
    );

    expect(versions.map((item) => item.versionNumber)).toEqual([1, 2, 3]);
    expect(asked()).toEqual([
      ['/survey-versions/on-offer', 'page=1&pageSize=100'],
      ['/survey-versions/on-offer', 'page=2&pageSize=100'],
    ]);
  });

  it('asks once where the first page holds them all, and gives none where none is on offer', async () => {
    const { asked } = setUp([{ items: [], total: 0, page: 1, pageSize: 100 }]);

    await expect(
      firstValueFrom(TestBed.inject(SurveyVersionsApi).onOffer()),
    ).resolves.toEqual([]);
    expect(asked()).toHaveLength(1);
  });
});
