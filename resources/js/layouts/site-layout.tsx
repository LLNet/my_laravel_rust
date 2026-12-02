import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { LogoMark } from '@/components/logo';
import { pageTransition } from '@/lib/transitions';
import type { SharedProps } from '@/types';

/**
 * The public pages: glass panels over the city that CityLayout draws behind them. The city frosts whatever
 * is behind a data-glass element itself, which costs far less than backdrop-filter over a moving canvas.
 */
export function SiteLayout({ children }: { children: ReactNode }) {
    const { props } = usePage<SharedProps>();

    return (
        <div className="flex min-h-screen flex-col">
            <header data-glass className="border-b border-white/60 bg-white/45">
                <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
                    <Link href="/" viewTransition={pageTransition} className="text-brand transition hover:opacity-80">
                        <LogoMark className="h-5 w-auto [view-transition-name:lnl-logo]" />
                        <span className="sr-only">{props.name}</span>
                    </Link>
                    <nav className="flex items-center gap-5 text-sm text-zinc-600">
                        <Link href="/blog" className="transition hover:text-foreground">
                            Blog
                        </Link>
                        {props.auth.user && (
                            <Link href="/admin" className="transition hover:text-foreground">
                                Admin
                            </Link>
                        )}
                    </nav>
                </div>
            </header>

            <main className="mx-auto w-full max-w-3xl flex-1 px-3 py-10 sm:px-6">
                <div
                    data-glass
                    className="rounded-3xl border border-white/70 bg-white/45 px-6 py-10 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.25),inset_0_1px_0_rgb(255_255_255/0.8)] sm:px-12"
                >
                    {children}
                </div>
            </main>

            <footer className="pb-8 text-center text-sm">
                <span data-glass className="rounded-full border border-white/60 bg-white/45 px-4 py-1.5 text-zinc-600">
                    © {new Date().getFullYear()} {props.name}
                </span>
            </footer>
        </div>
    );
}
