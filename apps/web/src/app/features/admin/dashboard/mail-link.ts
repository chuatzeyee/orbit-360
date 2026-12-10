// The link that opens the administrator's own mail program.
// The product sends nothing: the link hands one address and one subject to the device.

/** A line break or other control character, which would start a new line in the head of a message. */
const CONTROL_CHARACTERS = /\p{Cc}+/gu;

/** The address with everything but its "@" written so that it stays one recipient. */
function recipient(address: string): string {
  const at = address.lastIndexOf('@');
  return at < 0
    ? encodeURIComponent(address)
    : `${encodeURIComponent(address.slice(0, at))}@${encodeURIComponent(address.slice(at + 1))}`;
}

/**
 * A new message to one person, with the subject "Orbit: {name of the cycle}" and
 * no text. It names no reviewee and nothing about any assignment. The
 * address and the cycle's name are both written so that neither can add a recipient,
 * a field or text to the message.
 */
export function mailLink(address: string, cycleName: string): string {
  const subject = `Orbit: ${cycleName.replace(CONTROL_CHARACTERS, ' ')}`;
  return `mailto:${recipient(address)}?subject=${encodeURIComponent(subject)}`;
}
