import {
  PEOPLE_BULK_MAX,
  type BulkPerson,
  type UserRole,
} from '@orbit360/contract';

/** A column of a pasted list. */
export type PeopleColumn =
  | 'displayName'
  | 'email'
  | 'role'
  | 'managerEmail'
  | 'jobTitle';

/** The order of the columns where the list has no heading row. */
export const PEOPLE_COLUMNS: readonly PeopleColumn[] = [
  'displayName',
  'email',
  'role',
  'managerEmail',
  'jobTitle',
];

/** One person as read, with the line of the pasted text it came from (from 1). */
export interface ReadPerson extends BulkPerson {
  readonly line: number;
}

/** Something wrong with one row: which row of `people` (from 0), which column, and a sentence. */
export interface ListProblem {
  readonly row: number;
  readonly path: PeopleColumn | '';
  readonly message: string;
}

export interface PeopleList {
  readonly people: readonly ReadPerson[];
  readonly problems: readonly ListProblem[];
}

const HEADINGS: Readonly<Record<string, PeopleColumn>> = {
  name: 'displayName',
  'display name': 'displayName',
  'full name': 'displayName',
  person: 'displayName',
  email: 'email',
  'e-mail': 'email',
  'email address': 'email',
  address: 'email',
  'google address': 'email',
  'google account': 'email',
  role: 'role',
  manager: 'managerEmail',
  'manager email': 'managerEmail',
  "manager's email": 'managerEmail',
  'manager address': 'managerEmail',
  'reports to': 'managerEmail',
  'job title': 'jobTitle',
  title: 'jobTitle',
  job: 'jobTitle',
};

const ROLES: Readonly<Record<string, UserRole>> = {
  staff: 'STAFF',
  manager: 'MANAGER',
  hr: 'HR_ADMIN',
  'hr admin': 'HR_ADMIN',
  'hr administrator': 'HR_ADMIN',
  hr_admin: 'HR_ADMIN',
  'super admin': 'SUPER_ADMIN',
  'super administrator': 'SUPER_ADMIN',
  super_admin: 'SUPER_ADMIN',
};

/** An address as people write one: something, an at sign, a host with a dot. Google decides whether it exists. */
const ADDRESS = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
/** `Name <address>`, as a mail program copies a recipient. */
const NAMED_ADDRESS = /^\s*"?([^"<]*?)"?\s*<\s*([^<>\s]+)\s*>\s*$/;

/** The cells of one line: tabs as a spreadsheet pastes them, else commas, with double quotes round a cell that holds one. */
function cellsOf(line: string): string[] {
  if (line.includes('\t')) {
    return line.split('\t').map((cell) => cell.trim());
  }
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at];
    if (quoted) {
      if (char === '"' && line[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (char === ',' || char === ';') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  return cells;
}

/** The columns a heading row names, or null where the row is not one. */
function headingOf(cells: readonly string[]): (PeopleColumn | null)[] | null {
  const columns = cells.map((cell) => HEADINGS[cell.toLowerCase()] ?? null);
  return columns.includes('email') &&
    cells.every((cell) => !ADDRESS.test(cell))
    ? columns
    : null;
}

const lower = (address: string): string => address.trim().toLowerCase();

/**
 * Reads a pasted list of people, one a line: name, Google address, role,
 * their manager's address and job title, separated by tabs (as a spreadsheet
 * pastes them) or commas. A first line that names the columns sets their
 * order. A line that is only `Name <address>` or an address is read too.
 * Nothing is refused here that the database would accept: the problems are
 * those a person can put right before anything is sent.
 *
 * A person with no role is Staff, unless somebody in the list names them as
 * their manager: they are then a Manager.
 */
export function parsePeopleList(text: string): PeopleList {
  const lines = text
    .split(/\r?\n/)
    .map((content, at) => ({ content, line: at + 1 }))
    .filter(({ content }) => content.trim() !== '');
  let columns: readonly (PeopleColumn | null)[] = PEOPLE_COLUMNS;
  if (lines.length > 0) {
    const heading = headingOf(cellsOf(lines[0].content));
    if (heading) {
      columns = heading;
      lines.shift();
    }
  }

  const problems: ListProblem[] = [];
  const read = lines.map(({ content, line }, row) => {
    const named = NAMED_ADDRESS.exec(content);
    const cells = named ? [named[1].trim(), named[2]] : cellsOf(content);
    const given: Partial<Record<PeopleColumn, string>> = {};
    if (!named && cells.length === 1 && ADDRESS.test(cells[0])) {
      given.email = cells[0];
    } else {
      (named ? PEOPLE_COLUMNS : columns).forEach((column, at) => {
        if (column && cells[at]) {
          given[column] = cells[at];
        }
      });
    }
    const email = lower(given.email ?? '');
    // A line with an address and no name is named by the address, as a start.
    const displayName = (given.displayName ?? '').trim() || email.split('@')[0];
    const roleText = (given.role ?? '').trim().toLowerCase();
    const role = roleText === '' ? null : (ROLES[roleText] ?? undefined);
    const managerEmail = lower(given.managerEmail ?? '');

    if (email === '') {
      problems.push({ row, path: 'email', message: 'Add a Google address' });
    } else if (!ADDRESS.test(email)) {
      problems.push({
        row,
        path: 'email',
        message: 'This does not read as an email address',
      });
    }
    if (displayName === '') {
      problems.push({ row, path: 'displayName', message: 'Add a name' });
    }
    if (role === undefined) {
      problems.push({
        row,
        path: 'role',
        message:
          'Use Staff, Manager, HR administrator or Super administrator',
      });
    }
    if (managerEmail !== '' && !ADDRESS.test(managerEmail)) {
      problems.push({
        row,
        path: 'managerEmail',
        message: 'The manager is given by their email address',
      });
    } else if (managerEmail !== '' && managerEmail === email) {
      problems.push({
        row,
        path: 'managerEmail',
        message: 'Nobody is their own manager',
      });
    }
    return {
      line,
      displayName,
      email,
      role: role ?? null,
      managerEmail,
      jobTitle: (given.jobTitle ?? '').trim(),
    };
  });

  const seen = new Map<string, number>();
  read.forEach(({ email }, row) => {
    if (email === '') {
      return;
    }
    if (seen.has(email)) {
      problems.push({
        row,
        path: 'email',
        message: `The same address is on line ${read[seen.get(email) as number].line}`,
      });
    } else {
      seen.set(email, row);
    }
  });
  if (read.length > PEOPLE_BULK_MAX) {
    problems.push({
      row: PEOPLE_BULK_MAX,
      path: '',
      message: `One list adds at most ${PEOPLE_BULK_MAX} people. Add the rest in a second list`,
    });
  }

  const managers = new Set(read.map(({ managerEmail }) => managerEmail));
  const people = read.map(
    ({ line, displayName, email, role, managerEmail, jobTitle }): ReadPerson => ({
      line,
      displayName,
      email,
      role: role ?? (managers.has(email) && email !== '' ? 'MANAGER' : 'STAFF'),
      ...(managerEmail === '' ? {} : { managerEmail }),
      ...(jobTitle === '' ? {} : { jobTitle }),
    }),
  );
  return {
    people,
    problems: problems.sort((a, b) => a.row - b.row),
  };
}

/** The list as the call takes it: each person without the line they were read from. */
export function bulkPeopleOf(people: readonly ReadPerson[]): BulkPerson[] {
  return people.map(({ line: _line, ...person }) => person);
}
