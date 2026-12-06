/**
 * @filedesc XSS and inline markdown sanitization tests for `renderSanitizedMarkdown`.
 */
import { describe, expect, it } from 'vitest';
import { renderSanitizedMarkdown } from '../src/node-renderer-display';

const ALLOWED_TAGS = new Set(['EM', 'STRONG', 'A', 'CODE', 'BR', 'SPAN']);
const ALLOWED_ATTRS: Record<string, Set<string>> = {
    A: new Set(['href', 'title']),
    SPAN: new Set(),
    CODE: new Set(),
    EM: new Set(),
    STRONG: new Set(),
    BR: new Set(),
};

function assertDomSafe(html: string): HTMLElement {
    const host = document.createElement('div');
    host.innerHTML = html;
    for (const el of Array.from(host.querySelectorAll('*'))) {
        expect(ALLOWED_TAGS.has(el.tagName), `disallowed tag <${el.tagName}> in ${html}`).toBe(true);
        const allowed = ALLOWED_ATTRS[el.tagName] ?? new Set();
        for (const attr of Array.from(el.attributes)) {
            expect(allowed.has(attr.name.toLowerCase()), `disallowed attr ${attr.name} on <${el.tagName}>`).toBe(true);
            if (attr.name.toLowerCase() === 'href') {
                expect(attr.value).not.toMatch(/^\s*(javascript|data|vbscript):/i);
                expect(attr.value.startsWith('//')).toBe(false);
            }
        }
    }
    return host;
}

describe('renderSanitizedMarkdown — allowed inline markdown', () => {
    it('returns empty string for empty input', () => {
        expect(renderSanitizedMarkdown('')).toBe('');
    });

    it('renders bold, italic, code, line breaks, and titled links', () => {
        const html = renderSanitizedMarkdown('Hello **world**, *italic*, `code`\n[Site](https://example.com "Example")');
        const host = assertDomSafe(html);
        expect(host.querySelector('strong')?.textContent).toBe('world');
        expect(host.querySelector('em')?.textContent).toBe('italic');
        expect(host.querySelector('code')?.textContent).toBe('code');
        expect(host.querySelector('br')).toBeTruthy();
        const a = host.querySelector('a');
        expect(a?.getAttribute('href')).toBe('https://example.com');
        expect(a?.getAttribute('title')).toBe('Example');
        expect(a?.textContent).toBe('Site');
    });

    it('allows http, https, mailto, tel, and relative links', () => {
        for (const [md, expected] of [
            ['[a](https://example.com/a?b=1&c=2)', 'https://example.com/a?b=1&c=2'],
            ['[a](http://example.com)', 'http://example.com'],
            ['[a](mailto:help@example.org)', 'mailto:help@example.org'],
            ['[a](tel:+1-555-0100)', 'tel:+1-555-0100'],
            ['[a](/docs/guide)', '/docs/guide'],
            ['[a](#section-2)', '#section-2'],
            ['[a](./local)', './local'],
            ['[a](../parent)', '../parent'],
        ] as const) {
            const host = assertDomSafe(renderSanitizedMarkdown(md));
            expect(host.querySelector('a')?.getAttribute('href')).toBe(expected);
        }
    });

    it('preserves HTML inside inline code spans without executing it', () => {
        const html = renderSanitizedMarkdown('Use `<div>&amp;</div>`');
        const host = assertDomSafe(html);
        expect(host.querySelector('div')).toBeNull();
        expect(host.querySelector('code')?.textContent).toBe('<div>&amp;</div>');
    });

    it('matches the Node SSR consumer-probe contract', () => {
        expect(renderSanitizedMarkdown('**ok** <script>x</script>')).toBe(
            '<strong>ok</strong> &lt;script&gt;x&lt;/script&gt;',
        );
    });
});

describe('renderSanitizedMarkdown — XSS and injection resistance', () => {
    const DANGEROUS_LINKS = [
        '[xss](javascript:alert(1))',
        '[xss](  JAVASCRIPT:alert(1))',
        '[xss](&#x6a;avascript:alert(1))',
        '[xss](&#106;avascript:alert(1))',
        '[xss](java&#x09;script:alert(1))',
        '[xss](javascript&colon;alert(1))',
        '[xss](data:text/html,<script>alert(1)</script>)',
        '[xss](vbscript:MsgBox(1))',
        '[xss](//evil.example/phish)',
        '[xss]()',
    ];

    it.each(DANGEROUS_LINKS)('downgrades unsafe link %s to a bare span', (md) => {
        const html = renderSanitizedMarkdown(md);
        const host = assertDomSafe(html);
        expect(host.querySelector('a')).toBeNull();
        expect(host.querySelector('span')?.textContent).toBe('xss');
    });

    const XSS_VECTORS = [
        '<script>alert(1)</script>',
        '**<script>alert(1)</script>Bold**',
        '*<img src=x onerror=alert(1)>Italic*',
        '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
        '<svg onload=alert(1)><script>alert(2)</script></svg>',
        '<a href="javascript:alert(1)" onclick="alert(2)">click</a>',
        '<span onclick="alert(1)" style="background:url(javascript:alert(1))">hi</span>',
        '![img](https://example.com/a.png)',
        '[Safe](https://example.com" onmouseover="alert(1))',
        '<math><mtext><img src=x onerror=alert(1)></mtext></math>',
        '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
        '<!-- <script>alert(1)</script> -->',
    ];

    it.each(XSS_VECTORS)('neutralizes vector %s with zero disallowed DOM tags or attributes', (vector) => {
        const html = renderSanitizedMarkdown(vector);
        const host = assertDomSafe(html);
        expect(host.querySelector('script,iframe,img,svg,math,noscript')).toBeNull();
        for (const el of Array.from(host.querySelectorAll('*'))) {
            for (const attr of Array.from(el.attributes)) {
                expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
                expect(attr.name.toLowerCase()).not.toBe('style');
            }
        }
    });
});
