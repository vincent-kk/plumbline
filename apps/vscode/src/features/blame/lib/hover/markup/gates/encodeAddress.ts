import type { Markup } from '#vscode/features/blame/types/markup';

/** What an address keeps; a bracket or a quote would end the link or the attribute it is in. */
const OTHERS = /[^\w\-.~:/?#@&=%+,;]/gu;
/** A server named by its number has brackets of its own, with nothing in them that could end a link. */
const NUMBERED_SERVER = /^https?:\/\/\[[\da-f:.]{2,45}\]/i;

/** Makes an address safe as the target of a Markdown link and in an attribute of HTML. */
export function encodeAddress(address: string): Markup {
  const [server = ''] = NUMBERED_SERVER.exec(address) ?? [];
  const rest = address.slice(server.length).toWellFormed();
  return (server +
    rest.replace(OTHERS, (sign) => {
      const encoded = encodeURIComponent(sign);
      return encoded === sign
        ? `%${sign.charCodeAt(0).toString(16).toUpperCase()}`
        : encoded;
    })) as Markup;
}
