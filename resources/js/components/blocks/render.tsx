import { AlertTriangleIcon, CheckCircle2Icon, InfoIcon, OctagonAlertIcon } from 'lucide-react';

import { CodeBlock } from '@/components/blocks/code';
import { Inline } from '@/components/blocks/inline';
import { cn } from '@/lib/utils';
import type { Block, CalloutTone } from '@/types';

/** Renders a post's blocks in reading order, as on the public blog. */
export function Blocks({ blocks }: { blocks: Block[] }) {
    return (
        <div className="flex flex-col gap-6 text-[17px] leading-8 text-zinc-700">
            {blocks.map((block) => (
                <BlockView key={block.id} block={block} />
            ))}
        </div>
    );
}

export function BlockView({ block }: { block: Block }) {
    switch (block.type) {
        case 'heading': {
            const Heading = `h${Math.min(Math.max(block.level, 2), 4)}` as 'h2' | 'h3' | 'h4';

            return (
                <Heading
                    className={cn(
                        'mt-4 font-semibold tracking-tight text-foreground',
                        block.level === 2 && 'text-3xl',
                        block.level === 3 && 'text-2xl',
                        block.level === 4 && 'text-xl',
                    )}
                >
                    {block.text}
                </Heading>
            );
        }
        case 'paragraph':
            return (
                <p>
                    <Inline text={block.text} />
                </p>
            );
        case 'quote':
            return (
                <figure className="border-l-4 border-brand/60 pl-6">
                    <blockquote className="font-serif text-2xl leading-snug text-foreground italic">
                        <Inline text={block.text} />
                    </blockquote>
                    {block.cite && (
                        <figcaption className="mt-3 text-sm text-muted-foreground">— {block.cite}</figcaption>
                    )}
                </figure>
            );
        case 'list': {
            const List = block.ordered ? 'ol' : 'ul';

            return (
                <List
                    className={cn(
                        'flex flex-col gap-2 pl-6',
                        block.ordered ? 'list-decimal' : 'list-disc',
                        'marker:text-brand',
                    )}
                >
                    {block.items.map((item, index) => (
                        <li key={index} className="pl-1">
                            <Inline text={item} />
                        </li>
                    ))}
                </List>
            );
        }
        case 'image':
            return block.url ? (
                <figure className="flex flex-col gap-3">
                    <img
                        src={block.url}
                        alt={block.alt}
                        loading="lazy"
                        className="w-full rounded-xl border object-cover"
                    />
                    {block.caption && (
                        <figcaption className="text-center text-sm text-muted-foreground">{block.caption}</figcaption>
                    )}
                </figure>
            ) : null;
        case 'gallery':
            return (
                <div
                    className={cn(
                        'grid gap-3',
                        block.images.length > 1 && 'sm:grid-cols-2',
                        block.images.length > 2 && 'md:grid-cols-3',
                    )}
                >
                    {block.images.map((image, index) => (
                        <img
                            key={index}
                            src={image.url}
                            alt={image.alt}
                            loading="lazy"
                            className="aspect-[4/3] w-full rounded-lg border object-cover"
                        />
                    ))}
                </div>
            );
        case 'code':
            return <CodeBlock code={block.code} language={block.language} />;
        case 'callout':
            return <Callout tone={block.tone} title={block.title} text={block.text} />;
        case 'divider':
            return (
                <div className="flex items-center justify-center gap-3 py-4 text-brand/60" aria-hidden>
                    <span className="size-1.5 rounded-full bg-current" />
                    <span className="size-1.5 rounded-full bg-current" />
                    <span className="size-1.5 rounded-full bg-current" />
                </div>
            );
        case 'embed': {
            const src = embedSrc(block.url);

            return src ? (
                <figure className="flex flex-col gap-3">
                    <div className="aspect-video overflow-hidden rounded-xl border bg-black">
                        <iframe
                            src={src}
                            title={block.caption ?? 'Embedded video'}
                            className="size-full"
                            loading="lazy"
                            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                            referrerPolicy="strict-origin-when-cross-origin"
                            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                        />
                    </div>
                    {block.caption && (
                        <figcaption className="text-center text-sm text-muted-foreground">{block.caption}</figcaption>
                    )}
                </figure>
            ) : null;
        }
    }
}

const tones: Record<CalloutTone, { className: string; Icon: typeof InfoIcon }> = {
    info: { className: 'border-sky-200 bg-sky-50 text-sky-900', Icon: InfoIcon },
    success: { className: 'border-emerald-200 bg-emerald-50 text-emerald-900', Icon: CheckCircle2Icon },
    warning: { className: 'border-amber-200 bg-amber-50 text-amber-900', Icon: AlertTriangleIcon },
    danger: { className: 'border-red-200 bg-red-50 text-red-900', Icon: OctagonAlertIcon },
};

function Callout({ tone, title, text }: { tone: CalloutTone; title: string | null; text: string }) {
    const { className, Icon } = tones[tone];

    return (
        <aside className={cn('flex gap-3 rounded-xl border p-4 text-base leading-7', className)}>
            <Icon className="mt-1 size-5 shrink-0" />
            <div>
                {title && <p className="font-semibold">{title}</p>}
                <p>
                    <Inline text={text} />
                </p>
            </div>
        </aside>
    );
}

/** A YouTube or Vimeo page link → its embeddable player URL, or `null` for anything else. */
export function embedSrc(url: string): string | null {
    try {
        const parsed = new URL(url);
        const host = parsed.hostname.replace(/^www\./, '');

        if (host === 'youtube.com' && parsed.searchParams.get('v')) {
            return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(parsed.searchParams.get('v')!)}`;
        }
        if (host === 'youtu.be' && parsed.pathname.length > 1) {
            return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(parsed.pathname.slice(1))}`;
        }
        if (host === 'vimeo.com' && /^\/\d+$/.test(parsed.pathname)) {
            return `https://player.vimeo.com/video${parsed.pathname}`;
        }
    } catch {
        return null;
    }

    return null;
}
