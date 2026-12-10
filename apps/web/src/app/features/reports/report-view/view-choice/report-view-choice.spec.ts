import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ReportViewChoiceComponent } from './report-view-choice.component';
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
  it('reads anything but neue as the web view', () => {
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
    const { service } = await withRouter('/report?view=neue&page=comments-2');

    expect(service.view()).toBe('neue');
    expect(service.page()).toBe('comments-2');
  });

  it('reads a page that is not a key as none', async () => {
    const { service } = await withRouter('/report?view=neue&page=%3Cscript%3E');

    expect(service.view()).toBe('neue');
    expect(service.page()).toBeNull();
  });

  it('writes the choice and the page in the address, and takes both out for the web view', async () => {
    const { service, router } = await withRouter('/report?keep=1');

    service.choose('neue');
    await settle();
    expect(router.url).toBe('/report?keep=1&view=neue');

    service.goTo('standouts');
    await settle();
    expect(router.url).toBe('/report?keep=1&view=neue&page=standouts');

    service.choose('web');
    await settle();
    expect(router.url).toBe('/report?keep=1');
  });
});

describe('ReportViewChoiceComponent', () => {
  afterEach(() => document.body.replaceChildren());

  function draw() {
    const fixture = TestBed.createComponent(ReportViewChoiceComponent);
    document.body.append(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    TestBed.tick();
    const service = TestBed.inject(ReportViewChoiceService);
    const radios = () =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '[role="radio"]',
        ),
      );
    return { fixture, service, radios };
  }

  it('is a radio group of Web and Neue, with Web chosen and one tab stop', () => {
    const { fixture, radios } = draw();
    const group = (fixture.nativeElement as HTMLElement).querySelector(
      '[role="radiogroup"]',
    );

    expect(group?.getAttribute('aria-label')).toBe('Report view');
    expect(radios().map((radio) => radio.textContent?.trim())).toEqual([
      'Web',
      'Neue',
    ]);
    expect(radios().map((radio) => radio.getAttribute('aria-checked'))).toEqual(
      ['true', 'false'],
    );
    expect(radios().map((radio) => radio.tabIndex)).toEqual([0, -1]);
  });

  it('chooses Neue by hand on a press, and hands its button over as the place Neue opens from', () => {
    const { fixture, service, radios } = draw();

    radios()[1].click();
    fixture.detectChanges();

    expect(service.view()).toBe('neue');
    expect(service.takeByHand()).toBe(true);
    expect(service.anchor()).toBe(radios()[1]);
    expect(radios()[1].getAttribute('aria-checked')).toBe('true');
  });

  it('moves the focus to Neue with an arrow without opening it', () => {
    const { service, radios } = draw();
    radios()[0].focus();

    const event = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    radios()[0].dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(radios()[1]);
    expect(service.view()).toBe('web');
  });

  it('forgets its button when it is destroyed', () => {
    const { fixture, service } = draw();

    fixture.destroy();

    expect(service.anchor()).toBeNull();
  });
});
