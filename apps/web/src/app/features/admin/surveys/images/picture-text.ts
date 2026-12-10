import { SURVEY_IMAGE_TEXT_MAX } from '@orbit360/contract';

const figure = (value: number): string => value.toLocaleString('en-GB');

/** The counter beneath a picture's text field: "12 of 300 characters.". */
export function countOf(text: string): string {
  return `${figure(text.length)} of ${figure(SURVEY_IMAGE_TEXT_MAX)} characters.`;
}

/** What is wrong with a picture's alternative text, or nothing. */
export function altTextProblem(altText: string): string {
  if (!altText.trim()) {
    return 'Describe the picture for people who cannot see it.';
  }
  return altText.trim().length > SURVEY_IMAGE_TEXT_MAX
    ? `Shorten the alternative text to ${figure(SURVEY_IMAGE_TEXT_MAX)} characters or fewer.`
    : '';
}

/** What is wrong with a picture's caption, or nothing: it may be left empty. */
export function captionProblem(caption: string): string {
  return caption.trim().length > SURVEY_IMAGE_TEXT_MAX
    ? `Shorten the caption to ${figure(SURVEY_IMAGE_TEXT_MAX)} characters or fewer.`
    : '';
}

/** The value of the text field an event came from. */
export function valueOf(event: Event): string {
  return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
}
