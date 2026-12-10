import { TestBed } from '@angular/core/testing';
import type { SurveyImageId } from '@orbit360/contract';
import { firstValueFrom, of } from 'rxjs';
import { ApiClientService } from '../../../../core/api/api-client.service';
import { SURVEY, anId } from '../testing/survey.testing';
import { SurveyImagesApi } from './survey-images.api';
import { A_SECTION, aPicture } from './survey-images.testing';

function setUp() {
  const client = {
    get: vi.fn((_path: string) => of({ items: [] })),
    post: vi.fn((_path: string, _body: unknown) => of(aPicture(1))),
    put: vi.fn((_path: string, _body: unknown) => of(aPicture(1))),
    delete: vi.fn((_path: string) => of(undefined)),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: ApiClientService, useValue: client }],
  });
  return { client, api: TestBed.inject(SurveyImagesApi) };
}

const IMAGE = anId<SurveyImageId>(901);
const file = { contentType: 'image/png' as const, data: 'iVBORw0KGgo=' };

describe('SurveyImagesApi: the picture routes', () => {
  it('the route reads every picture of the survey', async () => {
    const { client, api } = setUp();

    await firstValueFrom(api.list(SURVEY));

    expect(client.get).toHaveBeenCalledWith(`/surveys/${SURVEY}/images`);
  });

  it('the route sends the picture as JSON, its file in base64', async () => {
    const { client, api } = setUp();
    const request = { target: A_SECTION, altText: 'Map', caption: null, file };

    await firstValueFrom(api.add(SURVEY, request));

    expect(client.post).toHaveBeenCalledWith(
      `/surveys/${SURVEY}/images`,
      request,
    );
  });

  it('the route sends new text, with or without a new file', async () => {
    const { client, api } = setUp();
    const request = { altText: 'Map', caption: 'A caption', file: null };

    await firstValueFrom(api.change(SURVEY, IMAGE, request));

    expect(client.put).toHaveBeenCalledWith(
      `/surveys/${SURVEY}/images/${IMAGE}`,
      request,
    );
  });

  it('the route removes a picture', async () => {
    const { client, api } = setUp();

    await firstValueFrom(api.remove(SURVEY, IMAGE), {
      defaultValue: undefined,
    });

    expect(client.delete).toHaveBeenCalledWith(
      `/surveys/${SURVEY}/images/${IMAGE}`,
    );
  });

  it('the route sends an item’s pictures in their new order', async () => {
    const { client, api } = setUp();
    const request = { target: A_SECTION, imageIds: [IMAGE] };

    await firstValueFrom(api.reorder(SURVEY, request));

    expect(client.put).toHaveBeenCalledWith(
      `/surveys/${SURVEY}/images/order`,
      request,
    );
  });
});
