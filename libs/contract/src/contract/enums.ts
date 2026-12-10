/**
 * Orbit wire contract: every enumerated value of the product, defined once.
 *
 * An enumerated value is an UPPER_SNAKE string. It is the same string in the
 * database, inside a survey version, on the wire and in the web application. Nothing converts its casing anywhere, and the interface turns it
 * into a label in one place only. For that reason
 * no file of the catalogue holds labels.
 *
 * Each enumeration is three things and nothing more:
 *   - a read-only array of its values, in the order the product gives
 *     them, which is the order they are listed on screen where one is fixed;
 *   - the string-literal union derived from that array;
 *   - a type guard, for narrowing a value read from storage or from a request: a value outside the set is a fault, never passed on.
 *
 * A narrowing of an enumeration, such as the identified and the anonymous
 * rater groups, sits beside it. It adds no value and is not a new enumeration.
 *
 * "Stored" marks an enumeration held in a database column, whose values the
 * column's check constraint must equal (the data model).
 * "Derived" marks one the server works out for an answer and never stores.
 *
 * Not here, by design: the error codes (common.ts for the platform's, each
 * feature's contract file for its own); the closed sets of reasons that
 * explain a refusal, inside a success or in an error's details, which are
 * declared with the error codes of the feature that gives them; and the
 * keywords of the query syntax (`asc`, `desc`), which are not enumerated
 * values and stay lower case.
 *
 * The enumerations are kept in the folder enums/, one file for each area of
 * the product, and this file re-exports every one of them, so that the
 * catalogue is still imported from one place. A value is added or changed in
 * its area's file and nowhere else, after the description that owns it has
 * been amended; a new area gets a new file, re-exported here.
 */

export * from './enums/identity';
export * from './enums/survey';
export * from './enums/cycle';
export * from './enums/response';
export * from './enums/reporting';
export * from './enums/report-template';
export * from './enums/report-design';
export * from './enums/export';
export * from './enums/audit';
export * from './enums/stored';
