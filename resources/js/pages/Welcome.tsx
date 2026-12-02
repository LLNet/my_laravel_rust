import { Link } from '@inertiajs/react';
import { ArrowRightIcon } from 'lucide-react';

import { Logo } from '@/components/logo';
import { pageTransition } from '@/lib/transitions';

import laravel from '../../images/laravel.svg';

interface Props {
    laravelVersion: string;
}

/** The home page. The city behind it comes from CityLayout. */
export default function Welcome({ laravelVersion }: Props) {
    return (
        <div className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden text-zinc-800">
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_50%_40%_at_center,#f6f5f1f2_0%,#f6f5f1c0_42%,transparent_100%)]"
            />

            <main className="relative flex flex-col items-center gap-10 px-6 text-center">
                <div className="lnl-tilt [view-transition-name:lnl-logo]">
                    <Logo className="w-64 overflow-visible sm:w-80" />
                </div>

                <p className="max-w-md animate-in text-lg leading-8 text-zinc-800 duration-1000 fade-in fill-mode-both slide-in-from-bottom-3 delay-1200">
                    Code, servers and the things I build.
                </p>

                <Link
                    href="/blog"
                    viewTransition={pageTransition}
                    className="group inline-flex animate-in items-center gap-2 rounded-full border border-zinc-900/80 bg-[#f6f5f1]/80 px-5 py-2.5 text-sm font-medium text-zinc-900 backdrop-blur transition duration-1000 fade-in fill-mode-both delay-1500 hover:border-[#f53003]/60 hover:bg-[#f53003]/10"
                >
                    Read the blog
                    <ArrowRightIcon className="size-4 transition group-hover:translate-x-0.5" />
                </Link>
            </main>

            <footer className="absolute inset-x-0 bottom-6 mx-auto flex w-fit items-center gap-2 rounded-full bg-zinc-950/65 px-3 py-1 text-[11px] text-zinc-300">
                <img src={laravel} alt="" className="h-4 w-auto opacity-40 invert" />
                Laravel for Rust v{laravelVersion}
            </footer>
        </div>
    );
}
