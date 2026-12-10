import {
  SURVEY_IMAGE_MAX_BYTES,
  type SurveyImageContentType,
  type SurveyImageFile,
  type SurveyImageRefusalReason,
} from '@orbit360/contract';
import { readPictureSize, sniffContentType } from './picture-dimensions';

/**
 * A picture as it is sent: a declared type and the file in base64. It is
 * judged by its bytes: within the size limit, of one of the four types, of
 * the type it declares, and with a header its size in pixels can be read from.
 */

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Standard base64, padded, with no `data:` prefix and no white space. */
export function isStrictBase64(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length % 4 === 0 &&
    BASE64.test(value)
  );
}

/** How many bytes strict base64 text holds, without decoding it. */
export function decodedLength(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return (base64.length / 4) * 3 - padding;
}

/** The bytes strict base64 text holds. */
export function bytesOf(base64: string): Uint8Array {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let at = 0; at < text.length; at += 1) {
    bytes[at] = text.charCodeAt(at);
  }
  return bytes;
}

export interface AcceptedPicture {
  readonly ok: true;
  readonly contentType: SurveyImageContentType;
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export interface RefusedPicture {
  readonly ok: false;
  readonly reason: Exclude<SurveyImageRefusalReason, 'TOO_MANY'>;
}

/** The picture, accepted with what its bytes say of it, or the reason it is refused. */
export function judgePicture(
  file: SurveyImageFile,
): AcceptedPicture | RefusedPicture {
  if (decodedLength(file.data) > SURVEY_IMAGE_MAX_BYTES) {
    return { ok: false, reason: 'TOO_LARGE' };
  }
  const bytes = bytesOf(file.data);
  const sniffed = sniffContentType(bytes);
  if (sniffed === null || sniffed !== file.contentType) {
    return { ok: false, reason: 'TYPE_NOT_ACCEPTED' };
  }
  const size = readPictureSize(bytes, sniffed);
  if (size === null) {
    return { ok: false, reason: 'NOT_READABLE' };
  }
  return { ok: true, contentType: sniffed, bytes, ...size };
}
