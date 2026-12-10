import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TitleStrategy, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PageTitleStrategy } from './page-title.strategy';

@Component({ template: '' })
class BlankPage {}

describe('PageTitleStrategy', () => {
  let harness: RouterTestingHarness;

  async function titleAt(url: string): Promise<string> {
    await harness.navigateByUrl(url);
    return document.title;
  }

  beforeEach(async () => {
    document.title = 'Orbit 360';
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'survey/:assignmentId/confirmation',
            title: 'Feedback submitted',
            component: BlankPage,
          },
          { path: 'admin/users', title: 'People', component: BlankPage },
          { path: '**', component: BlankPage },
        ]),
        { provide: TitleStrategy, useClass: PageTitleStrategy },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  it("sets the title to the page's own name followed by the product's", async () => {
    expect(await titleAt('/survey/a-1/confirmation')).toBe(
      'Feedback submitted | Orbit 360',
    );
    expect(await titleAt('/admin/users')).toBe('People | Orbit 360');
  });

  it('gives a route without a title of its own the name of its section', async () => {
    expect(await titleAt('/admin/cycles')).toBe('Cycles | Orbit 360');
    expect(await titleAt('/admin')).toBe('Dashboard | Orbit 360');
    expect(await titleAt('/survey')).toBe('My feedback | Orbit 360');
  });

  it('keeps the section name on a page two levels down', async () => {
    expect(await titleAt('/admin/cycles/c-1/assignments')).toBe(
      'Cycles | Orbit 360',
    );
  });

  it("falls back to the product's name alone outside every section", async () => {
    expect(await titleAt('/somewhere-else')).toBe('Orbit 360');
  });
});
