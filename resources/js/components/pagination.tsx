import { Link } from '@inertiajs/react';

import { cn } from '@/lib/utils';

export interface Paginated<T> {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
    from: number | null;
    to: number | null;
    links: { url: string | null; label: string; active: boolean }[];
}

function label(text: string) {
    return text.replace('&laquo;', '«').replace('&raquo;', '»');
}

export function Pagination({ paginator }: { paginator: Paginated<unknown> }) {
    if (paginator.last_page <= 1) return null;

    return (
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p className="text-muted-foreground">
                {paginator.from}–{paginator.to} of {paginator.total}
            </p>
            <div className="flex flex-wrap gap-1">
                {paginator.links.map((link, index) =>
                    link.url ? (
                        <Link
                            key={index}
                            href={link.url}
                            preserveScroll
                            className={cn(
                                'rounded-md border px-3 py-1.5 transition hover:bg-muted',
                                link.active && 'border-primary bg-primary text-primary-foreground hover:bg-primary',
                            )}
                        >
                            {label(link.label)}
                        </Link>
                    ) : (
                        <span key={index} className="px-3 py-1.5 text-muted-foreground">
                            {label(link.label)}
                        </span>
                    ),
                )}
            </div>
        </nav>
    );
}
