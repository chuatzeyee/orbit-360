import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ReportViewChoiceService, viewOf } from './report-view-choice.service';

@Component({ template: '' })
class BlankPage {}

async function withRouter(url = '/report') {
  TestBed.configureTestingModule({
    providers: [provideRouter([{ path: 'report', component: BlankPage }])],
  });
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  return { router, service: TestBed.inject(ReportViewChoiceService) };
}

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  TestBed.tick();
};

describe('the choice of report view', () => {
  it('reads the reel under its name and under the name earlier links carry, and anything else as the summary', () => {
    expect(viewOf('report')).toBe('neue');
    expect(viewOf('neue')).toBe('neue');
    expect(viewOf('web')).toBe('web');
    expect(viewOf('other')).toBe('web');
    expect(viewOf(null)).toBe('web');
  });

  it('keeps the choice in memory where there is no router', () => {
    const service = TestBed.inject(ReportViewChoiceService);
    expect(service.view()).toBe('web');

    service.choose('neue', true);
    service.goTo('section-2');

    expect(service.view()).toBe('neue');
    expect(service.page()).toBe('section-2');
    expect(service.takeByHand()).toBe(true);
    expect(service.takeByHand()).toBe(false);

    service.choose('web');
    expect(service.view()).toBe('web');
    expect(service.page()).toBeNull();
  });

  it('reads the view and the page from the address', async () => {
    const { service } = await withRouter('/report?view=report&page=comments-2');

    expect(service.view()).toBe('neue');
    expect(service.page()).toBe('comments-2');
  });

  it('still opens a link saved when the address said neue', async () => {
    const { service } = await withRouter('/report?view=neue&page=comments-2');

    expect(service.view()).toBe('neue');
    expect(service.page()).toBe('comments-2');
  });

  it('reads a page that is not a key as none', async () => {
    const { service } = await withRouter('/report?view=report&page=%3Cscript%3E');

    expect(service.view()).toBe('neue');
    expect(service.page()).toBeNull();
  });

  it('writes the reel as view=report with its page in the address, and takes both out for the summary', async () => {
    const { service, router } = await withRouter('/report?keep=1');

    service.choose('neue');
    await settle();
    expect(router.url).toBe('/report?keep=1&view=report');

    service.goTo('standouts');
    await settle();
    expect(router.url).toBe('/report?keep=1&view=report&page=standouts');

    service.choose('web');
    await settle();
    expect(router.url).toBe('/report?keep=1');
  });
});
