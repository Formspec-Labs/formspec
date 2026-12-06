/**
 * @filedesc Zero-dependency allowlist HTML sanitizer for inline markdown output.
 *
 * Runs identically in browser, happy-dom, and Node/SSR environments with strict
 * O(n) tokenization, balanced tag emission, entity-aware URL scheme validation,
 * and escaped disallowed tags (`disallowedTagsMode: 'escape'`).
 */

const ALLOWED_TAGS = new Set(['em', 'strong', 'a', 'code', 'br', 'span', 'p']);
const ALLOWED_VOID_TAGS = new Set(['br']);
const ALLOWED_ATTRIBUTES: Readonly<Record<string, ReadonlySet<string>>> = {
    a: new Set(['href', 'title', 'target', 'rel']),
    span: new Set(['class']),
    code: new Set(['class']),
};
const ALLOWED_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);

const HTML_VOID_TAGS = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img',
    'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const RAW_TEXT_TAGS = new Set([
    'script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes',
]);

const NAMED_ASCII_ENTITIES: Readonly<Record<string, string>> = {
    tab: '\t',
    newline: '\n',
    excl: '!',
    quot: '"',
    num: '#',
    dollar: '$',
    percnt: '%',
    amp: '&',
    apos: "'",
    lpar: '(',
    rpar: ')',
    ast: '*',
    midast: '*',
    plus: '+',
    comma: ',',
    period: '.',
    sol: '/',
    colon: ':',
    semi: ';',
    lt: '<',
    equals: '=',
    gt: '>',
    quest: '?',
    commat: '@',
    lsqb: '[',
    lbrack: '[',
    bsol: '\\',
    rsqb: ']',
    rbrack: ']',
    hat: '^',
    lowbar: '_',
    underbar: '_',
    grave: '`',
    diacriticalgrave: '`',
    lcub: '{',
    lbrace: '{',
    verbar: '|',
    vert: '|',
    verticalline: '|',
    rcub: '}',
    rbrace: '}',
    nbsp: '\u00A0',
};

const VALID_ENTITY_PREFIX = /^&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,31});/;

function isAsciiAlpha(code: number): boolean {
    return (code >= 0x41 && code <= 0x5A) || (code >= 0x61 && code <= 0x7A);
}

function isAsciiWhitespace(code: number): boolean {
    return code === 0x20 || code === 0x09 || code === 0x0A || code === 0x0D || code === 0x0C;
}

function decodeNumericCodePoint(cp: number): string {
    if (!Number.isFinite(cp) || cp < 0) return '\uFFFD';
    if (cp === 0) return '\u0000';
    if (cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF)) return '\uFFFD';
    return String.fromCodePoint(cp);
}

/**
 * Decodes numeric character references (with or without trailing semicolon, per HTML5)
 * and named ASCII character references before validating URL schemes or re-escaping attributes.
 */
function decodeHtmlEntities(value: string): string {
    if (!value.includes('&')) return value;
    return value.replace(
        /&(?:#([0-9]+);?|#[xX]([0-9a-fA-F]+);?|([a-zA-Z][a-zA-Z0-9]*);)/g,
        (match, dec: string | undefined, hex: string | undefined, named: string | undefined) => {
            if (dec !== undefined) {
                return decodeNumericCodePoint(Number.parseInt(dec, 10));
            }
            if (hex !== undefined) {
                return decodeNumericCodePoint(Number.parseInt(hex, 16));
            }
            if (named !== undefined) {
                const mapped = NAMED_ASCII_ENTITIES[named.toLowerCase()];
                if (mapped !== undefined) return mapped;
            }
            return match;
        },
    );
}

/** Strictly escapes raw text where HTML entities must not be preserved (e.g. raw-text elements). */
function escapeRawText(text: string): string {
    return text.replace(/[&<>\u0000]/g, (ch) => {
        switch (ch) {
            case '&': return '&amp;';
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '\u0000': return '\uFFFD';
            default: return ch;
        }
    });
}

/**
 * Escapes HTML text runs while preserving already-valid character references
 * emitted by markdown rendering (e.g. `&amp;`, `&lt;`, `&#39;`, `&copy;`).
 */
function escapeTextPreservingEntities(text: string): string {
    let out = '';
    for (let i = 0; i < text.length; i++) {
        const ch = text[i]!;
        if (ch === '<') {
            out += '&lt;';
        } else if (ch === '>') {
            out += '&gt;';
        } else if (ch === '\u0000') {
            out += '\uFFFD';
        } else if (ch === '&') {
            const entityMatch = VALID_ENTITY_PREFIX.exec(text.slice(i, i + 36));
            if (entityMatch) {
                out += entityMatch[0];
                i += entityMatch[0].length - 1;
            } else {
                out += '&amp;';
            }
        } else {
            out += ch;
        }
    }
    return out;
}

/** Escapes a decoded attribute value for safe double-quoted serialization. */
function escapeAttrValue(value: string): string {
    return value.replace(/[&"<>\u0000]/g, (ch) => {
        switch (ch) {
            case '&': return '&amp;';
            case '"': return '&quot;';
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '\u0000': return '\uFFFD';
            default: return ch;
        }
    });
}

/**
 * Validates and normalizes an anchor `href` attribute value.
 * Returns the decoded, trimmed URL when allowed (http, https, mailto, tel, or relative),
 * or `null` when empty, containing ASCII control characters, or using a disallowed scheme.
 */
function sanitizeHref(rawValue: string): string | null {
    const decoded = decodeHtmlEntities(rawValue);
    const trimmed = decoded.replace(/^[ \t\n\r\f]+|[ \t\n\r\f]+$/g, '');
    if (!trimmed) return null;
    // Reject embedded ASCII control chars (tabs, newlines, NUL, DEL, etc.)
    // that browsers strip when resolving URL schemes.
    if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
    // Any colon before '/', '?', '#', or '\' denotes a scheme prefix.
    const schemeMatch = /^([^/?#\\]*):/.exec(trimmed);
    if (schemeMatch) {
        const scheme = schemeMatch[1]!.toLowerCase();
        if (!ALLOWED_SCHEMES.has(scheme)) {
            return null;
        }
    }
    return trimmed;
}

function matchesAsciiLowerAt(str: string, offset: number, lowerNeedle: string): boolean {
    if (offset + lowerNeedle.length > str.length) return false;
    for (let k = 0; k < lowerNeedle.length; k++) {
        let code = str.charCodeAt(offset + k);
        if (code >= 0x41 && code <= 0x5A) code += 0x20;
        if (code !== lowerNeedle.charCodeAt(k)) return false;
    }
    return true;
}

/**
 * Finds the matching closing tag `</tagName` (ASCII case-insensitive) for a raw-text element.
 * Scans `html` directly without `.toLowerCase()` to avoid Unicode length shifts and O(n^2) copies.
 * Returns `{ contentEnd, tagEnd }` if found, or `null` if unclosed before EOF.
 */
function findRawTextCloseTag(
    html: string,
    from: number,
    tagName: string,
): { contentEnd: number; tagEnd: number } | null {
    const needle = `</${tagName}`;
    let searchFrom = from;
    while (searchFrom < html.length) {
        const idx = html.indexOf('</', searchFrom);
        if (idx === -1) return null;
        if (matchesAsciiLowerAt(html, idx, needle)) {
            const afterName = idx + needle.length;
            if (afterName < html.length) {
                const boundary = html.charCodeAt(afterName);
                if (isAsciiWhitespace(boundary) || boundary === 0x2F /* '/' */ || boundary === 0x3E /* '>' */) {
                    const gt = html.indexOf('>', afterName);
                    if (gt === -1) return null;
                    return { contentEnd: idx, tagEnd: gt + 1 };
                }
            }
        }
        searchFrom = idx + 2;
    }
    return null;
}

interface OpenTagEntry {
    sourceTag: string;
    outputTag: string;
}

/**
 * Sanitizes an HTML string using the strict inline-markdown allowlist:
 * - Allowed tags: `em`, `strong`, `a`, `code`, `br`, `span`, `p`
 * - Allowed attributes: `a[href, title, target, rel]`, `span[class]`, `code[class]`
 * - Allowed `href` schemes: `http`, `https`, `mailto`, `tel`, plus relative URLs
 * - Anchor tags with missing or disallowed `href` become `<span>...</span>` with no attributes
 * - Disallowed tags are HTML-escaped (with attributes stripped); comments/PIs/CDATA are stripped
 */
export function sanitizeInlineHtml(html: string): string {
    if (!html) return '';

    const len = html.length;
    const openStack: OpenTagEntry[] = [];
    let out = '';
    let i = 0;

    const closeOpenTagTo = (matchIndex: number): void => {
        while (openStack.length > matchIndex) {
            const entry = openStack.pop()!;
            out += `</${entry.outputTag}>`;
        }
    };

    const findLastOpenIndex = (predicate: (entry: OpenTagEntry) => boolean): number => {
        for (let idx = openStack.length - 1; idx >= 0; idx--) {
            if (predicate(openStack[idx]!)) return idx;
        }
        return -1;
    };

    while (i < len) {
        const lt = html.indexOf('<', i);
        if (lt === -1) {
            out += escapeTextPreservingEntities(html.slice(i));
            break;
        }
        if (lt > i) {
            out += escapeTextPreservingEntities(html.slice(i, lt));
        }

        i = lt;
        if (i + 1 >= len) {
            out += '&lt;';
            break;
        }

        const next = html.charCodeAt(i + 1);

        // Comments, CDATA, DOCTYPE, and declarations: `<!...`
        if (next === 0x21 /* '!' */) {
            if (html.startsWith('<!--', i)) {
                if (html.startsWith('<!-->', i)) {
                    i += 5;
                } else if (html.startsWith('<!--->', i)) {
                    i += 6;
                } else {
                    const closeStd = html.indexOf('-->', i + 4);
                    const closeBang = html.indexOf('--!>', i + 4);
                    if (closeStd !== -1 && (closeBang === -1 || closeStd < closeBang)) {
                        i = closeStd + 3;
                    } else if (closeBang !== -1) {
                        i = closeBang + 4;
                    } else {
                        i = len;
                    }
                }
                continue;
            }
            if (html.slice(i, i + 9).toUpperCase() === '<![CDATA[') {
                const cdataEnd = html.indexOf(']]>', i + 9);
                i = cdataEnd === -1 ? len : cdataEnd + 3;
                continue;
            }
            const gt = html.indexOf('>', i + 2);
            i = gt === -1 ? len : gt + 1;
            continue;
        }

        // Processing instructions / bogus comments: `<?...>`
        if (next === 0x3F /* '?' */) {
            const gt = html.indexOf('>', i + 2);
            i = gt === -1 ? len : gt + 1;
            continue;
        }

        // End tags: `</...>`
        if (next === 0x2F /* '/' */) {
            if (i + 2 >= len) {
                out += '&lt;/';
                break;
            }
            const afterSlash = html.charCodeAt(i + 2);
            if (afterSlash === 0x3E /* '>' */) {
                i += 3;
                continue;
            }
            if (!isAsciiAlpha(afterSlash)) {
                // HTML5 bogus comment: consume through '>' (or EOF) and drop.
                const gt = html.indexOf('>', i + 2);
                i = gt === -1 ? len : gt + 1;
                continue;
            }

            let pos = i + 2;
            while (pos < len) {
                const c = html.charCodeAt(pos);
                if (isAsciiWhitespace(c) || c === 0x2F /* '/' */ || c === 0x3E /* '>' */) break;
                pos++;
            }
            const rawName = html.slice(i + 2, pos);
            const gt = html.indexOf('>', pos);
            if (gt === -1) {
                out += escapeTextPreservingEntities(html.slice(i));
                break;
            }
            i = gt + 1;

            const tagName = rawName.toLowerCase();
            if (ALLOWED_TAGS.has(tagName)) {
                if (!ALLOWED_VOID_TAGS.has(tagName)) {
                    const matchIdx = findLastOpenIndex((entry) => entry.sourceTag === tagName);
                    if (matchIdx !== -1) {
                        closeOpenTagTo(matchIdx);
                    }
                }
            } else {
                out += `&lt;/${escapeRawText(tagName)}&gt;`;
            }
            continue;
        }

        // Start tags: `<alpha...>`
        if (isAsciiAlpha(next)) {
            let pos = i + 1;
            while (pos < len) {
                const c = html.charCodeAt(pos);
                if (isAsciiWhitespace(c) || c === 0x2F /* '/' */ || c === 0x3E /* '>' */) break;
                pos++;
            }
            const tagName = html.slice(i + 1, pos).toLowerCase();

            const attrs = new Map<string, string>();
            let selfClosing = false;
            let closed = false;

            while (pos < len) {
                while (pos < len && isAsciiWhitespace(html.charCodeAt(pos))) pos++;
                if (pos >= len) break;

                const ch = html.charCodeAt(pos);
                if (ch === 0x3E /* '>' */) {
                    pos++;
                    closed = true;
                    break;
                }
                if (ch === 0x2F /* '/' */) {
                    pos++;
                    if (pos < len && html.charCodeAt(pos) === 0x3E /* '>' */) {
                        selfClosing = true;
                        pos++;
                        closed = true;
                        break;
                    }
                    // Stray '/' inside tag acts as an attribute separator (HTML5 §13.2.5.40).
                    continue;
                }

                const nameStart = pos;
                while (pos < len) {
                    const c = html.charCodeAt(pos);
                    if (isAsciiWhitespace(c) || c === 0x3D /* '=' */ || c === 0x2F /* '/' */ || c === 0x3E /* '>' */) {
                        break;
                    }
                    pos++;
                }
                const attrName = html.slice(nameStart, pos).toLowerCase();
                if (!attrName) {
                    pos++;
                    continue;
                }

                while (pos < len && isAsciiWhitespace(html.charCodeAt(pos))) pos++;

                let attrValue = '';
                if (pos < len && html.charCodeAt(pos) === 0x3D /* '=' */) {
                    pos++;
                    while (pos < len && isAsciiWhitespace(html.charCodeAt(pos))) pos++;
                    if (pos < len) {
                        const quote = html.charCodeAt(pos);
                        if (quote === 0x22 /* '"' */ || quote === 0x27 /* "'" */) {
                            pos++;
                            const valStart = pos;
                            while (pos < len && html.charCodeAt(pos) !== quote) pos++;
                            attrValue = html.slice(valStart, pos);
                            if (pos < len) pos++;
                        } else {
                            const valStart = pos;
                            while (pos < len) {
                                const c = html.charCodeAt(pos);
                                if (isAsciiWhitespace(c) || c === 0x3E /* '>' */) break;
                                pos++;
                            }
                            attrValue = html.slice(valStart, pos);
                        }
                    }
                }

                if (!attrs.has(attrName)) {
                    attrs.set(attrName, attrValue);
                }
            }

            if (!closed) {
                // Unclosed start tag reaching EOF: escape the remaining tail in O(n).
                out += escapeTextPreservingEntities(html.slice(i));
                break;
            }

            i = pos;

            if (ALLOWED_TAGS.has(tagName)) {
                if (ALLOWED_VOID_TAGS.has(tagName)) {
                    out += `<${tagName} />`;
                    continue;
                }

                if (tagName === 'a') {
                    const rawHref = attrs.get('href');
                    const safeHref = rawHref !== undefined ? sanitizeHref(rawHref) : null;
                    if (safeHref === null) {
                        out += '<span>';
                        openStack.push({ sourceTag: 'a', outputTag: 'span' });
                        continue;
                    }
                    // HTML5 forbids nested <a> elements; close an open <a> if one is active.
                    const openAIdx = findLastOpenIndex((entry) => entry.outputTag === 'a');
                    if (openAIdx !== -1) {
                        closeOpenTagTo(openAIdx);
                    }
                    const allowedForA = ALLOWED_ATTRIBUTES.a!;
                    let attrStr = '';
                    for (const [name, rawVal] of attrs) {
                        if (!allowedForA.has(name)) continue;
                        const val = name === 'href' ? safeHref : decodeHtmlEntities(rawVal);
                        attrStr += ` ${name}="${escapeAttrValue(val)}"`;
                    }
                    out += `<a${attrStr}>`;
                    openStack.push({ sourceTag: 'a', outputTag: 'a' });
                    continue;
                }

                if (tagName === 'p') {
                    // HTML5 auto-closes an open <p> before starting a new <p>.
                    const openPIdx = findLastOpenIndex((entry) => entry.outputTag === 'p');
                    if (openPIdx !== -1) {
                        closeOpenTagTo(openPIdx);
                    }
                }

                const allowedForTag = ALLOWED_ATTRIBUTES[tagName];
                let attrStr = '';
                if (allowedForTag) {
                    for (const [name, rawVal] of attrs) {
                        if (!allowedForTag.has(name)) continue;
                        attrStr += ` ${name}="${escapeAttrValue(decodeHtmlEntities(rawVal))}"`;
                    }
                }
                out += `<${tagName}${attrStr}>`;
                openStack.push({ sourceTag: tagName, outputTag: tagName });
                continue;
            }

            // Disallowed start tag: escape tag name and strip all attributes (`disallowedTagsMode: 'escape'`).
            const escapedTagName = escapeRawText(tagName);

            if (tagName === 'plaintext') {
                out += `&lt;${escapedTagName}&gt;`;
                out += escapeRawText(html.slice(i));
                break;
            }

            if (RAW_TEXT_TAGS.has(tagName)) {
                out += `&lt;${escapedTagName}&gt;`;
                const closeMatch = findRawTextCloseTag(html, i, tagName);
                if (closeMatch) {
                    out += escapeRawText(html.slice(i, closeMatch.contentEnd));
                    out += `&lt;/${escapedTagName}&gt;`;
                    i = closeMatch.tagEnd;
                } else {
                    out += escapeRawText(html.slice(i));
                    break;
                }
                continue;
            }

            if (selfClosing || HTML_VOID_TAGS.has(tagName)) {
                out += `&lt;${escapedTagName} /&gt;`;
            } else {
                out += `&lt;${escapedTagName}&gt;`;
            }
            continue;
        }

        // Bare '<' not starting a tag/comment/declaration: escape as text.
        out += '&lt;';
        i++;
    }

    // Balance any remaining unclosed allowed tags.
    closeOpenTagTo(0);

    return out;
}
