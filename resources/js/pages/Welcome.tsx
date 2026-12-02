import { Link } from '@inertiajs/react';
import { ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon, PlayIcon, XIcon } from 'lucide-react';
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
 * On tablets and desktops: zooms down to the red car and chases it through the city, and back up again. The
 * arrow keys or WASD (or the touch pedals) take the wheel; Escape also ends the ride.
 */
function PlayButton() {
    const { ready, playing, setPlaying } = useCityPlay();
    useDrivingKeys();

    // Leaving the page ends the ride.
    useEffect(() => () => setPlaying(false), [setPlaying]);

    if (!ready) return null;

    return (
        <>
            <button
                type="button"
                onClick={() => setPlaying(!playing)}
                aria-pressed={playing}
                className="group absolute top-1/2 left-6 z-10 hidden h-12 -translate-y-1/2 animate-in items-center rounded-full border border-zinc-900/80 bg-[#f6f5f1]/85 px-3.5 text-sm font-medium text-zinc-900 shadow-sm duration-1000 fade-in fill-mode-both slide-in-from-left-4 hover:border-[#f53003]/60 motion-safe:md:flex"
            >
                {playing ? <XIcon className="size-5" /> : <PlayIcon className="size-5 fill-current" />}
                <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 group-hover:ml-2.5 group-hover:max-w-40 group-hover:opacity-100 group-focus-visible:ml-2.5 group-focus-visible:max-w-40 group-focus-visible:opacity-100">
                    {playing ? 'Fly back up' : 'Will you play?'}
                </span>
            </button>

            {playing && (
                <>
                    <p className="absolute inset-x-0 bottom-6 mx-auto hidden w-fit animate-in rounded-full bg-zinc-950/65 px-4 py-1.5 text-xs text-zinc-200 duration-700 fade-in fill-mode-both delay-1500 pointer-fine:md:block">
                        <Key>↑</Key> <Key>↓</Key> drive · <Key>←</Key> <Key>→</Key> steer · <Key>Esc</Key> fly back up
                    </p>
                    <div className="absolute inset-x-6 bottom-6 hidden animate-in justify-between duration-700 fade-in fill-mode-both delay-1500 pointer-coarse:md:flex">
                        <div className="flex gap-3">
                            <Pedal input={{ steer: -1 }} release={{ steer: 0 }} label="Steer left">
                                <ArrowLeftIcon className="size-7" />
                            </Pedal>
                            <Pedal input={{ steer: 1 }} release={{ steer: 0 }} label="Steer right">
                                <ArrowRightIcon className="size-7" />
                            </Pedal>
                        </div>
                        <div className="flex gap-3">
                            <Pedal input={{ throttle: -1 }} release={{ throttle: 0 }} label="Brake and reverse">
                                <ArrowDownIcon className="size-7" />
                            </Pedal>
                            <Pedal input={{ throttle: 1 }} release={{ throttle: 0 }} label="Drive">
                                <ArrowUpIcon className="size-7" />
                            </Pedal>
                        </div>
                    </div>
                </>
            )}
        </>
    );
}

const KEYS: Record<string, 'up' | 'down' | 'left' | 'right'> = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
};

/** While playing, the arrow keys and WASD drive the red car, and Escape ends the ride. */
function useDrivingKeys() {
    const { playing, setPlaying, drive } = useCityPlay();

    useEffect(() => {
        if (!playing) return;
        const held = new Set<string>();

        function update() {
            drive({
                throttle: Number(held.has('up')) - Number(held.has('down')),
                steer: Number(held.has('right')) - Number(held.has('left')),
            });
        }

        function down(event: KeyboardEvent) {
            if (event.key === 'Escape') return setPlaying(false);
            const key = KEYS[event.code];
            if (!key || event.altKey || event.ctrlKey || event.metaKey) return;
            event.preventDefault();
            held.add(key);
            update();
        }

        function up(event: KeyboardEvent) {
            const key = KEYS[event.code];
            if (!key) return;
            held.delete(key);
            update();
        }

        function release() {
            held.clear();
            update();
        }

        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        window.addEventListener('blur', release);
        return () => {
            window.removeEventListener('keydown', down);
            window.removeEventListener('keyup', up);
            window.removeEventListener('blur', release);
            release();
        };
    }, [playing, setPlaying, drive]);
}

/** A touch button that drives while it's held down. */
function Pedal({
    input,
    release,
    label,
    children,
}: {
    input: { throttle?: number; steer?: number };
    release: { throttle?: number; steer?: number };
    label: string;
    children: React.ReactNode;
}) {
    const { drive } = useCityPlay();

    return (
        <button
            type="button"
            aria-label={label}
            onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                drive(input);
            }}
            onPointerUp={() => drive(release)}
            onPointerCancel={() => drive(release)}
            onContextMenu={(event) => event.preventDefault()}
            className="flex size-16 touch-none items-center justify-center rounded-full border border-zinc-900/80 bg-[#f6f5f1]/85 text-zinc-900 shadow-sm select-none active:bg-[#f53003]/15"
        >
            {children}
        </button>
    );
}

function Key({ children }: { children: React.ReactNode }) {
    return <kbd className="rounded border border-white/25 px-1 font-sans">{children}</kbd>;
}
