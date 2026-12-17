/**
 * A template's picture as the window shows it (B1460): base64 from main as a `data:` address,
 * since the window allows no `blob:` pictures. Its own tiny module, so the Add dialog's group
 * does not pull in the card's words.
 *
 * @packageDocumentation
 */

/** A PNG as base64, as a `data:` address. */
export const pictureAddress = (base64: string): string => `data:image/png;base64,${base64}`;
