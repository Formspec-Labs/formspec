/**
 * @filedesc Comprehensive XSS and inline markdown sanitization tests for sanitizeInlineHtml and renderSanitizedMarkdown.
 */
import { describe, it, expect } from 'vitest';
import { sanitizeInlineHtml } from '../src/sanitize-inline-html';
import { renderSanitizedMarkdown } from '../src/node-renderer-display';

const ALLOWED_TAGS = new Set(['EM', 'STRONG', 'A', 'CODE', 'BR', 'SPAN', 'P']);
const ALLOWED_ATTRS: Record<string, Set<string>> = {
    A: new Set(['href', 'title', 'target', 'rel']),
    SPAN: new Set(['class']),
    CODE: new Set(['class']),
};

/** Parses sanitized HTML into a real DOM container and verifies every node satisfies the allowlist. */
function assertSafeDom(html: string): HTMLElement {
    const container = document.createElement('div');
    container.innerHTML = html;

    const all = container.querySelectorAll('*');
    for (const el of all) {
        expect(ALLOWED_TAGS.has(el.tagName), `disallowed tag <${el.tagName}> in output: ${html}`).toBe(true);
        const allowedForEl = ALLOWED_ATTRS[el.tagName] ?? new Set<string>();
        for (const attr of Array.from(el.attributes)) {
            const name = attr.name.toLowerCase();
            expect(name.startsWith('on'), `event handler attribute ${name} in output: ${html}`).toBe(false);
            expect(allowedForEl.has(name), `disallowed attribute ${name} on <${el.tagName}> in output: ${html}`).toBe(true);
        }
        if (el.tagName === 'A') {
            const href = el.getAttribute('href') ?? '';
            expect(href.length, `<a> without href in output: ${html}`).toBeGreaterThan(0);
            const collapsed = href.replace(/[\u0000-\u0020\u007F]+/g, '').toLowerCase();
            expect(collapsed.startsWith('javascript:'), `javascript: href in output: ${html}`).toBe(false);
            expect(collapsed.startsWith('data:'), `data: href in output: ${html}`).toBe(false);
            expect(collapsed.startsWith('vbscript:'), `vbscript: href in output: ${html}`).toBe(false);
        }
    }
    return container;
}

describe('renderSanitizedMarkdown — allowed inline markdown', () => {
    it('returns empty string for empty input', () => {
        expect(renderSanitizedMarkdown('')).toBe('');
        expect(sanitizeInlineHtml('')).toBe('');
    });

    it('renders bold, italic, code, line breaks, and safe links', () => {
        const html = renderSanitizedMarkdown('Hello **world**, *italic*, `code`\n[Site](https://example.com "Example")');
        expect(html).toBe(
            'Hello <strong>world</strong>, <em>italic</em>, <code>code</code><br /><a href="https://example.com" title="Example">Site</a>',
        );
        const dom = assertSafeDom(html);
        expect(dom.querySelector('strong')?.textContent).toBe('world');
        expect(dom.querySelector('em')?.textContent).toBe('italic');
        expect(dom.querySelector('code')?.textContent).toBe('code');
        expect(dom.querySelector('br')).toBeTruthy();
        const a = dom.querySelector('a');
        expect(a?.getAttribute('href')).toBe('https://example.com');
        expect(a?.getAttribute('title')).toBe('Example');
    });

    it('preserves allowed attributes and strips disallowed attributes on allowed tags', () => {
        const html = sanitizeInlineHtml(
            '<a href="https://example.com?a=1&b=2" title="Go" target="_blank" rel="noopener" onclick="alert(1)" style="color:red">ok</a>'
            + '<span class="badge" onclick="x()" data-x="1">s</span>'
            + '<code class="lang-ts" id="c1">x</code>'
            + '<strong class="nope" onclick="x()">b</strong>'
            + '<em style="x">i</em>'
            + '<p id="p1">para</p>'
            + '<br class="x">',
        );
        expect(html).toBe(
            '<a href="https://example.com?a=1&amp;b=2" title="Go" target="_blank" rel="noopener">ok</a>'
            + '<span class="badge">s</span>'
            + '<code class="lang-ts">x</code>'
            + '<strong>b</strong>'
            + '<em>i</em>'
            + '<p>para</p>'
            + '<br />',
        );
        const dom = assertSafeDom(html);
        expect(dom.querySelector('a')?.getAttribute('href')).toBe('https://example.com?a=1&b=2');
    });

    it('allows http, https, mailto, tel, and relative hrefs', () => {
        const safeUrls = [
            'http://example.com/path',
            'https://example.com/path?a=1&b=2#hash',
            'HTTPS://EXAMPLE.COM',
            '  https://example.com  ',
            'mailto:hello@example.com',
            'tel:+15551234567',
            '/home',
            '/path/with:colon',
            '#section-id',
            '#sec:1',
            '?query=1&k=v:2',
            'docs/guide.html',
            './local',
            '../parent',
        ];
        for (const url of safeUrls) {
            const html = sanitizeInlineHtml(`<a href="${url}">link</a>`);
            const dom = assertSafeDom(html);
            const a = dom.querySelector('a');
            expect(a, `expected safe <a> for ${url}`).toBeTruthy();
            expect(a!.getAttribute('href')).toBe(url.trim());
        }
    });

    it('preserves code-escaped HTML entities without double-escaping', () => {
        const html = renderSanitizedMarkdown('Use `<div>&amp;</div>`');
        expect(html).toBe('Use <code>&lt;div&gt;&amp;amp;&lt;/div&gt;</code>');
        const dom = assertSafeDom(html);
        expect(dom.querySelector('code')?.textContent).toBe('<div>&amp;</div>');
    });

    it('escapes bare comparison operators and ampersands in text', () => {
        const html = sanitizeInlineHtml('Price: $5 & $10 (1 < 2 && 3 > 2)');
        expect(html).toBe('Price: $5 &amp; $10 (1 &lt; 2 &amp;&amp; 3 &gt; 2)');
        const dom = assertSafeDom(html);
        expect(dom.textContent).toBe('Price: $5 & $10 (1 < 2 && 3 > 2)');
    });
});

describe('sanitizeInlineHtml — anchor href scheme sanitization', () => {
    const blockedHrefs = [
        'javascript:alert(1)',
        'JAVASCRIPT:alert(1)',
        '  javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
        'vbscript:MsgBox(1)',
        'ftp://example.com/file',
        'file:///etc/passwd',
        'blob:https://example.com/uuid',
        'about:blank',
        'java\tscript:alert(1)',
        'java\nscript:alert(1)',
        'java\rscript:alert(1)',
        '\u0000javascript:alert(1)',
        '\u0001javascript:alert(1)',
        'java script:alert(1)',
        '&#x6a;avascript:alert(1)',
        '&#106;avascript:alert(1)',
        '&#106avascript:alert(1)',
        '&#0000106;avascript:alert(1)',
        '&#x000006A;avascript:alert(1)',
        'java&#x09;script:alert(1)',
        'java&#10;script:alert(1)',
        'java&#13;script:alert(1)',
        '&#x00;javascript:alert(1)',
        'javascript&colon;alert(1)',
        'javascript&#58;alert(1)',
        'javascript&#58alert(1)',
        'javascript&#x3a;alert(1)',
        'javascript://%0aalert(1)',
        '',
        '   ',
    ];

    it.each(blockedHrefs)('converts <a href=%j> into a bare <span> with no attributes', (href) => {
        const html = sanitizeInlineHtml(`<a href="${href}" title="t" target="_blank" rel="noopener">Click <strong>now</strong></a>`);
        expect(html).toBe('<span>Click <strong>now</strong></span>');
        const dom = assertSafeDom(html);
        expect(dom.querySelector('a')).toBeNull();
        const span = dom.querySelector('span');
        expect(span).toBeTruthy();
        expect(span!.attributes.length).toBe(0);
        expect(span!.textContent).toBe('Click now');
    });

    it('converts <a> with missing href into a bare <span>', () => {
        const html = sanitizeInlineHtml('<a title="no-href" target="_blank">text</a>');
        expect(html).toBe('<span>text</span>');
        assertSafeDom(html);
    });

    it('handles unquoted, backtick, slash-separated, and duplicate href attacks', () => {
        const cases = [
            '<a href=javascript:alert(1)>unquoted</a>',
            '<a href=`javascript:alert(1)`>backtick</a>',
            '<a/href=javascript:alert(1)>slash</a>',
            '<a href="javascript:alert(1)" href="https://safe.com">dup-first-bad</a>',
            "<a href='&#x6a;avascript:alert(1)'>single-quote</a>",
        ];
        for (const input of cases) {
            const html = sanitizeInlineHtml(input);
            const dom = assertSafeDom(html);
            expect(dom.querySelector('a'), `expected no <a> for ${input}`).toBeNull();
            expect(dom.querySelector('span')).toBeTruthy();
        }

        const dupFirstGood = sanitizeInlineHtml('<a href="https://safe.com" href="javascript:alert(1)">ok</a>');
        expect(dupFirstGood).toBe('<a href="https://safe.com">ok</a>');
        assertSafeDom(dupFirstGood);
    });
});

describe('sanitizeInlineHtml — XSS, disallowed tags, comments, and mXSS vectors', () => {
    it('escapes <script> matching the SSR consumer probe contract', () => {
        expect(renderSanitizedMarkdown('**ok** <script>x</script>')).toBe(
            '<strong>ok</strong> &lt;script&gt;x&lt;/script&gt;',
        );
    });

    const xssVectors = [
        '<script>alert(1)</script>',
        '<SCRIPT TYPE="text/javascript">alert(1)</SCRIPT>',
        '<script>var s = "<b>hi</b>";</script>',
        '<script>var s = "</scripty>"; alert(1);</script>',
        '<script>unclosed',
        '<script/>alert(1)</script>',
        '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
        '<iframe src="javascript:alert(1)">fallback</iframe>',
        '<img src="x" onerror="alert(1)">',
        '<img src=x onerror=alert(1)>',
        '<img/onerror=alert(1)/src=x>',
        '<svg onload=alert(1)><script>alert(2)</script></svg>',
        '<svg/onload=alert(1)>',
        '<style>body{background:url(javascript:alert(1))}</style>',
        '<textarea><img src=x onerror=alert(1)></textarea>',
        '<title><img src=x onerror=alert(1)></title>',
        '<xmp><img src=x onerror=alert(1)></xmp>',
        '<noscript><p title="</noscript><img src=x onerror=alert(1)>">hi</noscript>',
        '<math><mtext><table><mglyph><style><!--</style><img src=x onerror=alert(1)>',
        '<object data="javascript:alert(1)"></object>',
        '<embed src="javascript:alert(1)">',
        '<form action="javascript:alert(1)"><input type="submit"></form>',
        '<plaintext><script>alert(1)</script>',
        '<!-- comment -->hi',
        '<!--><script>alert(1)</script>',
        '<!---><script>alert(1)</script>',
        '<!-- foo --!><script>alert(1)</script>',
        '<!-- unclosed <script>alert(1)</script>',
        '<!DOCTYPE html><script>alert(1)</script>',
        '<?xml version="1.0"?><script>alert(1)</script>',
        '<![CDATA[<script>alert(1)</script>]]>',
        '<a href="https://example.com" title="a&quot; onmouseover=&quot;alert(1)">link</a>',
        '<a href="https://example.com" <script>alert(1)</script>>link</a>',
        '<a<script>alert(1)</script>',
        '<img src=x onerror=alert(1)',
        '</123><script>alert(1)</script>',
        '<>test</>',
        '**<script>alert("bold-xss")</script>Bold**',
        '*<img src="x" onerror="alert(1)">Italic*',
        '[Safe Link](https://example.com" onmouseover="alert(1))',
        '[XSS](&#x6a;avascript:alert(1))',
    ];

    it.each(xssVectors)('neutralizes vector in both direct and markdown paths: %s', (vector) => {
        const directOut = sanitizeInlineHtml(vector);
        assertSafeDom(directOut);
        expect(directOut.toLowerCase()).not.toContain('<script');
        expect(directOut.toLowerCase()).not.toContain('<iframe');
        expect(directOut.toLowerCase()).not.toContain('<img');
        expect(directOut.toLowerCase()).not.toContain('<svg');

        const mdOut = renderSanitizedMarkdown(vector);
        assertSafeDom(mdOut);
        expect(mdOut.toLowerCase()).not.toContain('<script');
        expect(mdOut.toLowerCase()).not.toContain('<iframe');
        expect(mdOut.toLowerCase()).not.toContain('<img');
        expect(mdOut.toLowerCase()).not.toContain('<svg');
    });

    it('balances unclosed, orphan, misnested, and nested anchor/paragraph tags', () => {
        expect(sanitizeInlineHtml('<em>unclosed')).toBe('<em>unclosed</em>');
        expect(sanitizeInlineHtml('orphan</em>text')).toBe('orphantext');
        expect(sanitizeInlineHtml('<p><em><strong>hello</em>world</p>')).toBe(
            '<p><em><strong>hello</strong></em>world</p>',
        );
        expect(sanitizeInlineHtml('<a href="https://a.com">outer<a href="https://b.com">inner</a></a>')).toBe(
            '<a href="https://a.com">outer</a><a href="https://b.com">inner</a>',
        );
        expect(sanitizeInlineHtml('<p>one<p>two</p>')).toBe('<p>one</p><p>two</p>');
    });

    it('handles Unicode case-expansion chars before raw-text tags without index drift', () => {
        const html = sanitizeInlineHtml('İİstanbul <SCRIPT>alert(1)</SCRIPT> **ok**');
        expect(html).toBe('İİstanbul &lt;script&gt;alert(1)&lt;/script&gt; **ok**');
        assertSafeDom(html);
    });

    it('runs in linear time on pathological unclosed tag and ampersand inputs', () => {
        const hostileTags = '<a'.repeat(10_000);
        const startTags = performance.now();
        const outTags = sanitizeInlineHtml(hostileTags);
        expect(performance.now() - startTags).toBeLessThan(200);
        expect(outTags).not.toContain('<a');
        assertSafeDom(outTags);

        const hostileAmps = '&'.repeat(20_000);
        const startAmps = performance.now();
        const outAmps = sanitizeInlineHtml(hostileAmps);
        expect(performance.now() - startAmps).toBeLessThan(200);
        expect(outAmps).toBe('&amp;'.repeat(20_000));
    });
});
