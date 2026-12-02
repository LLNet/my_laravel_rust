import type { ReactNode } from 'react';

const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

/**
 * Renders the small Markdown subset the editor offers: **bold**, *italic*, `code` and
 * [links](https://…). Builds React elements, never HTML, so post text can't inject markup.
 */
export function Inline({ text }: { text: string }) {
    return (
        <>
            {text
                .split('\n')
                .flatMap((line, index) =>
                    index === 0 ? [render(line, index)] : [<br key={`br${index}`} />, render(line, index)],
                )}
        </>
    );
}

function render(line: string, lineIndex: number): ReactNode {
    return line.split(pattern).map((part, index) => {
        const key = `${lineIndex}-${index}`;

        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return <strong key={key}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return <em key={key}>{part.slice(1, -1)}</em>;
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
            return (
                <code key={key} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em]">
                    {part.slice(1, -1)}
                </code>
            );
        }

        const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
        if (link && isSafeHref(link[2])) {
            const external = /^https?:\/\//.test(link[2]);

            return (
                <a
                    key={key}
                    href={link[2]}
                    className="font-medium text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand"
                    {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                    {link[1]}
                </a>
            );
        }

        return part;
    });
}

function isSafeHref(href: string) {
    return /^(https?:\/\/|\/(?!\/)|#|mailto:)/.test(href);
}
