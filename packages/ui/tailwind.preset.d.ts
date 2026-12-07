/** Types for tailwind.preset.js, which tests and TypeScript hosts import. */
type FontSizes = Record<
  string,
  [size: string, extra: { lineHeight: string; letterSpacing?: string; fontWeight?: string }]
>;
export declare const FONT_SIZE_SCALE: FontSizes;
/** The new interface's scale (apps/web/src/next/). */
export declare const NEXT_FONT_SIZE_SCALE: FontSizes;
/** The new interface's control sizes, as spacing names. */
export declare const NEXT_SPACING: Record<string, string>;

declare const preset: {
  theme: { extend: { fontSize: FontSizes; spacing: Record<string, string> } };
};
export default preset;
