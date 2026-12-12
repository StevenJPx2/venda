import { isRichTextDoc, renderHtml } from '@venda/richtext';
import type { Schema } from 'effect';

/** The entry's rich-text body as safe HTML, for sites that do not render documents; null without one. */
export function bodyHtml(data: Readonly<Record<string, Schema.Json>>) {
  for (const value of Object.values(data))
    if (isRichTextDoc(value)) return renderHtml(value);

  return null;
}
