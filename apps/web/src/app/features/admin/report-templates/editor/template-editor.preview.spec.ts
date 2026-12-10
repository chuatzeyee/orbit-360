import { ActivatedRoute, convertToParamMap } from '@angular/router';
import type {
  ReportPreviewRequest,
  ReportTemplateDetail,
  ReportTemplateVersionDetail,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { render, said, settle } from '../../dashboard/render.testing';
import { PreviewApi } from '../preview/preview.api';
import { answer, standInApi } from '../testing/api.stand-in';
import {
  STANDARD_DEFINITION,
  TEMPLATE_ID,
  aDetail,
  aPublishedDetail,
} from '../testing/templates.testing';
import { TemplateEditorPage } from './template-editor.page';

const ROUTE = {
  provide: ActivatedRoute,
  useValue: {
    snapshot: { paramMap: convertToParamMap({ templateId: TEMPLATE_ID }) },
  },
};

async function open(detail: ReportTemplateDetail) {
  const { calls, provider } = standInApi();
  const asked: ReportPreviewRequest[] = [];
  const cyclesAsked: boolean[] = [];
  const previews: Partial<Record<keyof PreviewApi, unknown>> = {
    closedCycles: () => {
      cyclesAsked.push(true);
      return new Subject();
    },
    preview: (request: ReportPreviewRequest) => {
      asked.push(request);
      return new Subject();
    },
  };
  const fixture = render(TemplateEditorPage, {}, [
    provider,
    ROUTE,
    { provide: PreviewApi, useValue: previews },
  ]);
  const root = fixture.nativeElement as HTMLElement;
  answer(calls.get[0], detail);
  await settle(fixture);
  return { fixture, root, calls, asked, cyclesAsked };
}

const previewTab = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLElement>('[role="tab"]')).find(
    (t) => said(t) === 'Preview',
  );

const showButton = (root: HTMLElement) =>
  Array.from(root.querySelectorAll('button')).find(
    (b) => said(b) === 'Show the preview',
  );

describe('TemplateEditorPage: the preview tab', () => {
  it('a template for one survey previews on its closed cycles only: example data is not offered', async () => {
    const { fixture, root, cyclesAsked } = await open(aDetail());
    previewTab(root)?.click();
    await settle(fixture);
    expect(root.querySelector('app-template-preview app-segmented')).toBeNull();
    expect(root.querySelector('select[name="example"]')).toBeNull();
    expect(cyclesAsked).toHaveLength(1);
  });

  it('previews the draft as it stands on the page, unsaved, as a draft', async () => {
    const { fixture, root, asked } = await open(
      aDetail(STANDARD_DEFINITION, { scope: 'GENERAL', survey: null }),
    );
    expect(root.querySelector('app-template-preview')).toBeNull();
    previewTab(root)?.click();
    await settle(fixture);
    expect(root.querySelector('app-template-preview')).not.toBeNull();
    showButton(root)?.click();
    expect(asked[0]).toMatchObject({
      definition: STANDARD_DEFINITION,
      templateId: TEMPLATE_ID,
      templateVersionId: null,
    });
  });

  it('previews a published version, named, where there is no draft', async () => {
    const { fixture, root, calls, asked } = await open({
      ...aPublishedDetail(),
      scope: 'GENERAL',
      survey: null,
    });
    answer(calls.version[0], {
      definition: STANDARD_DEFINITION,
    } as ReportTemplateVersionDetail);
    await settle(fixture);
    previewTab(root)?.click();
    await settle(fixture);
    showButton(root)?.click();
    expect(asked[0]).toMatchObject({
      templateId: TEMPLATE_ID,
      templateVersionId: 'v-2',
    });
  });
});
