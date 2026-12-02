import { Link, usePage } from '@inertiajs/react';
import { ExternalLinkIcon, FileTextIcon, LayoutDashboardIcon, LogOutIcon, ShieldIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Toast } from '@/components/toast';
import { cn } from '@/lib/utils';
import type { SharedProps } from '@/types';

const navigation = [
    { href: '/admin', label: 'Dashboard', Icon: LayoutDashboardIcon, exact: true },
    { href: '/admin/posts', label: 'Posts', Icon: FileTextIcon, exact: false },
    { href: '/admin/blocked-ips', label: 'Firewall', Icon: ShieldIcon, exact: false },
];

export function AdminLayout({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
    const { props, url } = usePage<SharedProps>();
    const path = url.split('?')[0];

    return (
        <div className="min-h-screen bg-muted/40 md:grid md:grid-cols-[15rem_1fr]">
            <aside className="flex flex-col gap-6 border-b bg-background p-4 md:sticky md:top-0 md:h-screen md:border-r md:border-b-0">
                <Link href="/admin" className="flex items-center gap-2 px-2 font-semibold">
                    <span className="flex size-7 items-center justify-center rounded-md bg-brand text-sm text-white">
                        {props.name.charAt(0)}
                    </span>
                    {props.name}
                </Link>

                <nav className="flex gap-1 md:flex-col">
                    {navigation.map(({ href, label, Icon, exact }) => {
                        const active = exact ? path === href : path.startsWith(href);

                        return (
                            <Link
                                key={href}
                                href={href}
                                className={cn(
                                    'flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground',
                                    active && 'bg-muted font-medium text-foreground',
                                )}
                            >
                                <Icon className="size-4" />
                                {label}
                            </Link>
                        );
                    })}
                    <a
                        href="/blog"
                        target="_blank"
                        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    >
                        <ExternalLinkIcon className="size-4" />
                        View blog
                    </a>
                </nav>

                <div className="mt-auto hidden flex-col gap-2 border-t pt-4 md:flex">
                    <div className="px-2 text-sm">
                        <p className="font-medium">{props.auth.user?.name}</p>
                        <p className="truncate text-muted-foreground">{props.auth.user?.email}</p>
                    </div>
                    <Link
                        href="/logout"
                        method="post"
                        as="button"
                        className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    >
                        <LogOutIcon className="size-4" />
                        Log out
                    </Link>
                </div>
            </aside>

            <main className="flex min-w-0 flex-col gap-6 p-4 md:p-8">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
                    {actions}
                </header>
                {children}
            </main>

            <Toast />
        </div>
    );
}
