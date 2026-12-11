/** Saves text as a file on the device, as a download the browser offers. Nothing is sent anywhere. */
export function saveAsFile(
  name: string,
  text: string,
  type = 'application/json',
): void {
  const link = document.createElement('a');
  const address = URL.createObjectURL(new Blob([text], { type }));
  link.href = address;
  link.download = name;
  link.click();
  URL.revokeObjectURL(address);
}
