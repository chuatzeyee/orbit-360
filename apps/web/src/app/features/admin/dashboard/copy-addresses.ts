// Copying e-mail addresses for a message of the administrator's own.
// Nothing is read from the clipboard, and nothing about a copy is sent or kept.

/** What stands between two addresses: accepted by the Bcc line of a mail program (assumption 6). */
const SEPARATOR = '; ';

/** The addresses as they are copied: as sent by the server, each once, in its order, and nothing else. */
export function addressLine(addresses: readonly string[]): string {
  return addresses.join(SEPARATOR);
}

/**
 * Writes text to the clipboard. The answer is whether it was written: a browser may
 * refuse, or have no clipboard to give, and the page must then claim nothing.
 */
export async function copyText(
  text: string,
  clipboard: Pick<Clipboard, 'writeText'> | undefined = navigator.clipboard,
): Promise<boolean> {
  if (!clipboard) {
    return false;
  }
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
