// linkedom uses cssomnom only for `<style>.sheet`. Replacing it keeps the CSS parser out of the
// bundle. On the server, `sheet` is an empty sheet, so `cssRules` is always empty.
export function parse(_text: string): { cssRules: unknown[] } {
  return { cssRules: [] };
}
