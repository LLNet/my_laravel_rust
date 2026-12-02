import { Link } from '@inertiajs/react';
import { ArrowRightIcon, PlayIcon, XIcon } from 'lucide-react';
import { useEffect } from 'react';

import { Logo } from '@/components/logo';
import { useCityPlay } from '@/layouts/city-layout';
import { pageTransition } from '@/lib/transitions';
import { cn } from '@/lib/utils';

import laravel from '../../images/laravel.svg';

interface Props {
    laravelVersion: string;
}

/** The home page. The city behind it comes from CityLayout. */
export default function Welcome({ laravelVersion }: Props) {
    const { playing } = useCityPlay();

    return (
        <div className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden text-zinc-800">
            <PlayButton />

            <div
                className={cn(
                    'contents [&>*]:transition-opacity [&>*]:duration-700',
                    playing && '[&>*]:pointer-events-none [&>*]:opacity-0',
                )}
            >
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
        </div>
    );
}

/**
 * On tablets and desktops: zooms down to the red car and chases it through the city, and back up again.
 * Escape also ends the ride.
 */
function PlayButton() {
    const { ready, playing, setPlaying } = useCityPlay();

    useEffect(() => {
        if (!playing) return;
        const stop = (event: KeyboardEvent) => event.key === 'Escape' && setPlaying(false);
        window.addEventListener('keydown', stop);
        return () => window.removeEventListener('keydown', stop);
    }, [playing, setPlaying]);

    // Leaving the page ends the ride.
    useEffect(() => () => setPlaying(false), [setPlaying]);

    if (!ready) return null;

    return (
        <button
            type="button"
            onClick={() => setPlaying(!playing)}
            aria-pressed={playing}
            className="group absolute top-1/2 left-6 z-10 hidden h-12 -translate-y-1/2 animate-in items-center rounded-full border border-zinc-900/80 bg-[#f6f5f1]/85 px-3.5 text-sm font-medium text-zinc-900 shadow-sm duration-1000 fade-in fill-mode-both slide-in-from-left-4 hover:border-[#f53003]/60 md:flex"
        >
            {playing ? <XIcon className="size-5" /> : <PlayIcon className="size-5 fill-current" />}
            <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 group-hover:ml-2.5 group-hover:max-w-40 group-hover:opacity-100 group-focus-visible:ml-2.5 group-focus-visible:max-w-40 group-focus-visible:opacity-100">
                {playing ? 'Fly back up' : 'Will you play?'}
            </span>
        </button>
    );
}
