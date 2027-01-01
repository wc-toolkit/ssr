interface CssDeclaration {
  name: string;
  value: string;
  priority: string;
}

interface CssStyleDeclaration {
  readonly cssText: string;
  readonly length: number;
  item(index: number): string;
  getPropertyValue(name: string): string;
  getPropertyPriority(name: string): string;
}

interface CssStyleRule {
  readonly type: number;
  readonly cssText: string;
  readonly selectorText: string;
  readonly style: CssStyleDeclaration;
}

type CssRuleList = CssStyleRule[] & { item(index: number): CssStyleRule | null };

/** A lightweight CSSOM subset for full-tier style-sheet inspection. */
export function parse(text: string): { cssRules: CssRuleList } {
  const cssRules = [] as unknown as CssRuleList;
  cssRules.item = (index) => cssRules[index] ?? null;

  let cursor = 0;
  while (cursor < text.length) {
    cursor = skipWhitespaceAndComments(text, cursor);
    if (cursor >= text.length) break;

    if (text[cursor] === "@") {
      cursor = skipAtRule(text, cursor);
      continue;
    }

    const boundary = findTopLevel(text, cursor, ["{", ";"]);
    if (boundary < 0) break;
    if (text[boundary] === ";") {
      cursor = boundary + 1;
      continue;
    }

    const close = findMatchingBrace(text, boundary);
    if (close < 0) break;

    const selectorText = stripComments(text.slice(cursor, boundary)).trim();
    if (selectorText) {
      const style = parseDeclarations(text.slice(boundary + 1, close));
      cssRules.push({
        type: 1,
        selectorText,
        style,
        cssText: `${selectorText} { ${style.cssText} }`,
      });
    }
    cursor = close + 1;
  }

  return { cssRules };
}

function normalizePropertyName(name: string): string {
  return name.startsWith("--") ? name : name.toLowerCase();
}

function parseDeclarations(source: string): CssStyleDeclaration {
  const declarations: CssDeclaration[] = [];
  for (const raw of splitTopLevel(source, ";")) {
    const declaration = stripComments(raw).trim();
    const colon = findTopLevel(declaration, 0, [":"]);
    if (colon <= 0) continue;

    const name = normalizePropertyName(declaration.slice(0, colon).trim());
    let value = declaration.slice(colon + 1).trim();
    if (!name) continue;

    let priority = "";
    const important = /\s*!\s*important\s*$/i.exec(value);
    if (important) {
      priority = "important";
      value = value.slice(0, important.index).trim();
    }
    declarations.push({ name, value, priority });
  }

  const cssText = declarations.map(({ name, value, priority }) => `${name}: ${value}${priority ? ` !${priority}` : ""};`).join(" ");
  return {
    cssText,
    length: declarations.length,
    item(index) {
      return declarations[index]?.name ?? "";
    },
    getPropertyValue(name) {
      const normalized = normalizePropertyName(name);
      for (let i = declarations.length - 1; i >= 0; i--) {
        if (declarations[i].name === normalized) return declarations[i].value;
      }
      return "";
    },
    getPropertyPriority(name) {
      const normalized = normalizePropertyName(name);
      for (let i = declarations.length - 1; i >= 0; i--) {
        if (declarations[i].name === normalized) return declarations[i].priority;
      }
      return "";
    },
  };
}

function splitTopLevel(source: string, delimiter: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let quote = "";
  let parentheses = 0;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      if (end < 0) break;
      i = end + 1;
      continue;
    }
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "\"" || char === "'") quote = char;
    else if (char === "(") parentheses++;
    else if (char === ")" && parentheses > 0) parentheses--;
    else if (char === delimiter && parentheses === 0) {
      parts.push(source.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(source.slice(start));
  return parts;
}

function findTopLevel(source: string, start: number, delimiters: string[]): number {
  let quote = "";
  let parentheses = 0;
  for (let i = start; i < source.length; i++) {
    const char = source[i];
    if (char === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      if (end < 0) return -1;
      i = end + 1;
      continue;
    }
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "\"" || char === "'") quote = char;
    else if (char === "(") parentheses++;
    else if (char === ")" && parentheses > 0) parentheses--;
    else if (parentheses === 0 && delimiters.includes(char)) return i;
  }
  return -1;
}

function findMatchingBrace(source: string, open: number): number {
  let depth = 1;
  let quote = "";
  for (let i = open + 1; i < source.length; i++) {
    const char = source[i];
    if (char === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      if (end < 0) return -1;
      i = end + 1;
      continue;
    }
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "\"" || char === "'") quote = char;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return i;
  }
  return -1;
}

function skipAtRule(source: string, start: number): number {
  const boundary = findTopLevel(source, start, ["{", ";"]);
  if (boundary < 0) return source.length;
  if (source[boundary] === ";") return boundary + 1;
  const close = findMatchingBrace(source, boundary);
  return close < 0 ? source.length : close + 1;
}

function skipWhitespaceAndComments(source: string, start: number): number {
  let cursor = start;
  while (cursor < source.length) {
    if (/\s/.test(source[cursor])) {
      cursor++;
    } else if (source[cursor] === "/" && source[cursor + 1] === "*") {
      const end = source.indexOf("*/", cursor + 2);
      return end < 0 ? source.length : skipWhitespaceAndComments(source, end + 2);
    } else {
      break;
    }
  }
  return cursor;
}

function stripComments(source: string): string {
  let result = "";
  let quote = "";
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      result += char;
      if (char === "\\" && i + 1 < source.length) result += source[++i];
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "\"" || char === "'") {
      quote = char;
      result += char;
    } else if (char === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      if (end < 0) break;
      result += " ";
      i = end + 1;
    } else {
      result += char;
    }
  }
  return result;
}
