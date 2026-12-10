import { Injectable, inject, signal } from '@angular/core';
import type {
  SurveyId,
  SurveyImage,
  SurveyImageFile,
  SurveyImageTarget,
} from '@orbit360/contract';
import { type Observable, type Subscription, firstValueFrom } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import type { Move } from '../draft/draft-edits';
import { type SurveyMessage, messageFor } from '../interim/survey-messages';
import { SurveyImagesApi } from './survey-images.api';

/** How a change to a picture ended: what the server answered, or what to tell the person. */
export type Outcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly message: SurveyMessage };

export type ImagesLoadState = 'IDLE' | 'LOADING' | 'READY' | 'FAILED';

/** The text of a picture as the editor sends it: a blank caption is no caption. */
export interface PictureText {
  readonly altText: string;
  readonly caption: string;
}

/** Refusals after which the pictures on the page are no longer as stored: they are read again. */
const OUT_OF_DATE = new Set(['SURVEY_IMAGE_ORDER_OUT_OF_DATE', 'NOT_FOUND']);

const sameTarget = (
  one: SurveyImageTarget,
  other: SurveyImageTarget,
): boolean => one.kind === other.kind && one.id === other.id;

const byPosition = (one: SurveyImage, other: SurveyImage): number =>
  one.position - other.position;

const textOf = ({ altText, caption }: PictureText) => ({
  altText: altText.trim(),
  caption: caption.trim() || null,
});

/**
 * The pictures of one survey for the screens that change them: read once
 * with the route, then kept in step with each answer of the routes. Pictures are saved
 * through their own routes at once and never with the draft, so a change here
 * needs no "Save draft". Each screen that edits pictures provides its own store, so a
 * screen opened again reads them afresh.
 *
 * Nothing is changed in place: each answer gives a new list.
 */
@Injectable()
export class SurveyImagesStore {
  private readonly api = inject(SurveyImagesApi);

  private readonly opened = signal<SurveyId | null>(null);
  private readonly list = signal<readonly SurveyImage[]>([]);
  private readonly state = signal<ImagesLoadState>('IDLE');
  private reading: Subscription | null = null;

  readonly loadState = this.state.asReadonly();
  readonly surveyId = this.opened.asReadonly();
  /** Every picture of the survey held, as last read or changed here. */
  readonly images = this.list.asReadonly();

  /** Reads the survey's pictures, unless they are already held or being read. */
  open(surveyId: SurveyId): void {
    if (this.opened() === surveyId && this.state() !== 'FAILED') return;
    this.opened.set(surveyId);
    this.reload();
  }

  /** Reads the pictures again, as stored now. */
  reload(): void {
    const surveyId = this.opened();
    if (!surveyId) return;
    this.reading?.unsubscribe();
    this.state.set('LOADING');
    this.reading = this.api.list(surveyId).subscribe({
      next: ({ items }) => {
        this.list.set(items);
        this.state.set('READY');
      },
      error: () => this.state.set('FAILED'),
    });
  }

  /** An item's pictures, in their order. */
  imagesOf(target: SurveyImageTarget): readonly SurveyImage[] {
    return this.list()
      .filter((image) => sameTarget(image.target, target))
      .sort(byPosition);
  }

  /** The picture goes last among its item's. */
  add(
    target: SurveyImageTarget,
    text: PictureText,
    file: SurveyImageFile,
  ): Promise<Outcome<SurveyImage>> {
    return this.call(
      (surveyId) => this.api.add(surveyId, { target, ...textOf(text), file }),
      (added) => this.list.update((images) => [...images, added]),
    );
  }

  /** New text, and a new file where one is given. */
  change(
    image: SurveyImage,
    text: PictureText,
    file: SurveyImageFile | null = null,
  ): Promise<Outcome<SurveyImage>> {
    return this.call(
      (surveyId) =>
        this.api.change(surveyId, image.id, { ...textOf(text), file }),
      (changed) =>
        this.list.update((images) =>
          images.map((held) => (held.id === changed.id ? changed : held)),
        ),
    );
  }

  /** The others of its item close up behind it. */
  remove(image: SurveyImage): Promise<Outcome<void>> {
    return this.call(
      (surveyId) => this.api.remove(surveyId, image.id),
      () =>
        this.list.update((images) =>
          images
            .filter(({ id }) => id !== image.id)
            .map((held) =>
              sameTarget(held.target, image.target) &&
              held.position > image.position
                ? { ...held, position: held.position - 1 }
                : held,
            ),
        ),
    );
  }

  /** One place up or down among its item's pictures. */
  move(image: SurveyImage, by: Move): Promise<Outcome<readonly SurveyImage[]>> {
    const order = this.imagesOf(image.target).map(({ id }) => id);
    const at = order.indexOf(image.id);
    const to = at + by;
    if (at < 0 || to < 0 || to >= order.length) {
      return Promise.resolve({ ok: true, value: this.imagesOf(image.target) });
    }
    const imageIds = order.map((id, index) =>
      index === at ? order[to] : index === to ? order[at] : id,
    );
    return this.call(
      (surveyId) =>
        this.api.reorder(surveyId, { target: image.target, imageIds }),
      ({ items }) =>
        this.list.update((images) => [
          ...images.filter((held) => !sameTarget(held.target, image.target)),
          ...items,
        ]),
    ).then((outcome) =>
      outcome.ok ? { ok: true, value: this.imagesOf(image.target) } : outcome,
    );
  }

  /** Sends one change; keeps its answer; says what went wrong in the person's words. */
  private async call<T>(
    send: (surveyId: SurveyId) => Observable<T>,
    keep: (answer: T) => void,
  ): Promise<Outcome<T>> {
    const surveyId = this.opened();
    if (!surveyId) {
      return { ok: false, message: messageFor(null, 'PICTURE', null) };
    }
    try {
      // An answer of no content completes without a value.
      const answer = await firstValueFrom(send(surveyId), {
        defaultValue: undefined as T,
      });
      keep(answer);
      return { ok: true, value: answer };
    } catch (error: unknown) {
      if (error instanceof ApiFailure && OUT_OF_DATE.has(error.code)) {
        this.reload();
      }
      return { ok: false, message: messageFor(error, 'PICTURE', null) };
    }
  }
}
