/**
 * A value read from storage that is outside the set the contract gives its
 * field. It is a fault, not a refusal: the operation ends as
 * `INTERNAL_ERROR`, and the error record names the field and, where one is
 * given, the record. The message never holds the value.
 */
export class StoredValueFault extends Error {
  constructor(
    readonly field: string,
    readonly recordId?: string,
  ) {
    super(
      recordId === undefined
        ? `A stored value of ${field} is outside its set.`
        : `The stored value of ${field} in record ${recordId} is outside its set.`,
    );
    this.name = 'StoredValueFault';
  }
}

/**
 * The one way a value read from storage becomes a contract type: through the
 * contract's own guard, never a cast.
 *
 *   role: narrow(isUserRole, row.role, 'users.role', row.id)
 *   id: narrow(isId<UserId>, row.id, 'users.id', row.id)
 *
 * `field` is the table and the column. `recordId` is the record's own
 * identifier; leave it out where naming the record would point at a rater
 * (an assignment, an answer).
 */
export function narrow<T>(
  guard: (value: unknown) => value is T,
  value: unknown,
  field: string,
  recordId?: string,
): T {
  if (!guard(value)) {
    throw new StoredValueFault(field, recordId);
  }
  return value;
}
