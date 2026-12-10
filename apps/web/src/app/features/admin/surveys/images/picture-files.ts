import {
  SURVEY_IMAGE_MAX_BYTES,
  type SurveyImageFile,
  isSurveyImageContentType,
} from '@orbit360/contract';
import type { SurveyMessage } from '../interim/survey-messages';

/** What the file picker offers: the four types the server accepts. */
export const PICTURE_ACCEPT = 'image/png,image/jpeg,image/gif,image/webp';

const MAX_MB = SURVEY_IMAGE_MAX_BYTES / (1024 * 1024);

/**
 * A file read in the browser, ready to show and to send: `preview` is a `data:` address
 * (the API's content security policy allows `data:` pictures and not `blob:` ones), and
 * `file` is what the routes take.
 */
export interface ChosenPicture {
  readonly name: string;
  readonly preview: string;
  readonly file: SurveyImageFile;
}

/**
 * An early, friendly check of a chosen file by its declared type and its size. The server decides by the bytes; this only spares a long upload that
 * would be refused. Null where nothing is wrong.
 */
export function earlyRefusalOf(file: File): SurveyMessage | null {
  if (!isSurveyImageContentType(file.type)) {
    return {
      title: 'This file is not a PNG, JPEG, GIF or WebP picture.',
      next: 'Choose a picture of one of those types.',
    };
  }
  if (file.size > SURVEY_IMAGE_MAX_BYTES) {
    return {
      title: `This picture is larger than ${MAX_MB} MB.`,
      next: `Choose a picture of ${MAX_MB} MB or less.`,
    };
  }
  return null;
}

/** The base64 of a `data:` address, without its prefix, as the contract sends a file. */
export function base64Of(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  return comma < 0 ? '' : dataUrl.slice(comma + 1);
}

/** Reads a file that passed the early check: its `data:` address and the file to send. */
export async function readPicture(file: File): Promise<ChosenPicture> {
  const preview = await dataUrlOf(file);
  if (!isSurveyImageContentType(file.type)) {
    throw new Error('Not a picture type the server accepts.');
  }
  return {
    name: file.name,
    preview,
    file: { contentType: file.type, data: base64Of(preview) },
  };
}

function dataUrlOf(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('The file was not read as text.'));
    reader.onerror = () =>
      reject(reader.error ?? new Error('The file could not be read.'));
    reader.readAsDataURL(file);
  });
}

/** The file chosen in a file field, taken out so that the same file can be chosen again. */
export function takeFile(event: Event): File | null {
  const field = event.target as HTMLInputElement;
  const file = field.files?.[0] ?? null;
  field.value = '';
  return file;
}

/** The message for a file that could not be read in the browser. */
export const NOT_READ: SurveyMessage = {
  title: 'This file could not be read.',
  next: 'Choose it again, or choose another file.',
};
