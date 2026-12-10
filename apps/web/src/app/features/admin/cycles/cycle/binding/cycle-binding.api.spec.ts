import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type {
  CycleId,
  CycleReportTemplateBinding,
  ReportTemplateId,
  ReportTemplateVersionId,
} from '@orbit360/contract';
import { CycleBindingApi } from './cycle-binding.api';

const META = { requestId: 'req-1', timestamp: '2026-12-01T00:00:00.000Z' };
const CYCLE = 'c-1' as CycleId;
const BINDING: CycleReportTemplateBinding = {
  cycleId: CYCLE,
  templateId: 't-1' as ReportTemplateId,
  templateName: 'Standard report',
  templateVersionId: 'v-1' as ReportTemplateVersionId,
  versionNumber: 1,
  isStandard: true,
  frozenAt: null,
};

function setUp() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return {
    api: TestBed.inject(CycleBindingApi),
    sent: TestBed.inject(HttpTestingController),
  };
}

describe('CycleBindingApi', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('reads a cycle’s binding', () => {
    const { api, sent } = setUp();
    let got: unknown;

    api.read(CYCLE).subscribe((a) => (got = a));

    const request = sent.expectOne('/api/v1/cycles/c-1/report-template');
    expect(request.request.method).toBe('GET');
    request.flush({ data: BINDING, meta: META });
    expect(got).toEqual(BINDING);
  });

  it('sends the version, the one seen bound and the questions confirmed', () => {
    const { api, sent } = setUp();
    const body = {
      templateVersionId: 'v-2' as ReportTemplateVersionId,
      expectedCurrentVersionId: 'v-1' as ReportTemplateVersionId,
      confirmedChangedQuestions: [],
    };
    let got: unknown;

    api.change(CYCLE, body).subscribe((a) => (got = a));

    const request = sent.expectOne('/api/v1/cycles/c-1/report-template');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(body);
    request.flush({ data: BINDING, meta: META });
    expect(got).toEqual(BINDING);
  });
});
