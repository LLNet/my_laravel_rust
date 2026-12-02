import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { LogoMark } from '@/components/logo';
import { pageTransition } from '@/lib/transitions';
import type { SharedProps } from '@/types';

export function SiteLayout({ children }: { children: ReactNode }) {
    const { props } = usePage<SharedProps>();

    return (
        <div className="flex min-h-screen flex-col bg-background">
            <header className="border-b">
                <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
                    <Link href="/" viewTransition={pageTransition} className="text-brand transition hover:opacity-80">
                        <LogoMark className="h-5 w-auto [view-transition-name:lnl-logo]" />
                        <span className="sr-only">{props.name}</span>
                    </Link>
                    <nav className="flex items-center gap-5 text-sm text-muted-foreground">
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

            <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">{children}</main>

            <footer className="border-t py-8 text-center text-sm text-muted-foreground">
                © {new Date().getFullYear()} {props.name}
            </footer>
        </div>
    );
}
