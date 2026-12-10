import { Pipe, PipeTransform } from '@angular/core';
import { formatDate, formatDateOnly, formatDateTime, formatTime, isDateOnly } from './date';

export type DateForm = 'date' | 'time' | 'dateTime';

/**
 * Prints a date or a time in the product's one format (see `date.ts`).
 * A YYYY-MM-DD value is always a date without a time, whatever form is asked for.
 */
@Pipe({ name: 'appDate' })
export class AppDatePipe implements PipeTransform {
  transform(value: string | Date | null | undefined, form: DateForm = 'date'): string {
    if (isDateOnly(value)) return formatDateOnly(value);
    if (form === 'time') return formatTime(value);
    return form === 'dateTime' ? formatDateTime(value) : formatDate(value);
  }
}
