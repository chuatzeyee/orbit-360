import { DESIGN_LIMITS } from '@orbit360/contract';
import '../../../common/zod';
import * as z from 'zod';

/**
 * The small parts every schema of a design is made of: a slug, text on one
 * line, a colour. Kept apart so that each schema file names its own shape
 * and nothing else.
 */

const L = DESIGN_LIMITS;

/** A slug: lower-case letters, digits and single hyphens, starting with a letter. */
export const slug = z
  .string()
  .min(1)
  .max(L.idLength)
  .regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, { message: 'not a slug' });

/**
 * The characters that change the direction text reads in: the marks, the
 * embeddings and overrides, and the isolates. With one, a line can be made
 * to read as something other than what is stored. The joiners that scripts
 * and emoji are written with are not among them.
 */
const DIRECTION_CONTROL = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

/** Whether text holds no character that changes the direction it reads in. */
export const readsAsWritten = (value: string): boolean =>
  !DIRECTION_CONTROL.test(value);

/** Text on one line: no control character, no line or paragraph separator, nothing that changes the direction it reads in, no white space at either end. */
export const oneLine = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .refine(
      (value) =>
        !/[\p{Cc}\u2028\u2029]/u.test(value) &&
        readsAsWritten(value) &&
        value === value.trim(),
      { message: 'not one line' },
    );

/** A colour as six hexadecimal digits in lower case. */
export const colour = z
  .string()
  .regex(/^#[0-9a-f]{6}$/, { message: 'not a colour' });

/** A key that refers to something of the data settings: a section, a band scheme. */
export const key = z.string().min(1).max(200);
