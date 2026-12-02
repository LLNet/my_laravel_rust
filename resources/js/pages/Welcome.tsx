import { Link } from '@inertiajs/react';
import {
    ArrowDownIcon,
    ArrowLeftIcon,
    ArrowRightIcon,
    ArrowUpIcon,
    HeartIcon,
    PlayIcon,
    RotateCcwIcon,
    StarIcon,
    XIcon,
} from 'lucide-react';
import { useEffect } from 'react';

import { Logo } from '@/components/logo';
import { useCityPlay } from '@/layouts/city-layout';
import type { Game } from '@/welcome/city';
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
    const { ready, playing, setPlaying, game } = useCityPlay();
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

            {playing && <Wanted game={game} />}
            {playing && game.over && <GameOver />}

            {playing && !game.over && (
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

const MAX_STARS = 5;

const MAX_HEALTH = 3;

/** The stars earned by crashing into cars; from three on, the police are coming, and the hearts count their rams. */
function Wanted({ game }: { game: Game }) {
    const { stars, health, over } = game;
    const chased = stars >= 3 || health < MAX_HEALTH;

    return (
        <div className="absolute inset-x-0 top-6 z-10 flex animate-in flex-col items-center gap-2 duration-700 fade-in fill-mode-both delay-1500">
            <div className="flex items-center gap-3 rounded-full border border-zinc-900/80 bg-[#f6f5f1]/85 px-3 py-1.5 shadow-sm">
                <div role="img" aria-label={`${stars} of ${MAX_STARS} stars`} className="flex gap-1">
                    {Array.from({ length: MAX_STARS }, (_, i) => (
                        <StarIcon
                            key={i < stars ? `on-${i}-${stars}` : `off-${i}`}
                            className={cn(
                                'size-5',
                                i < stars
                                    ? 'animate-in fill-[#f53003] text-zinc-900 duration-500 zoom-in-150'
                                    : 'text-zinc-900/30',
                            )}
                        />
                    ))}
                </div>
                {chased && (
                    <div
                        role="img"
                        aria-label={`${health} of ${MAX_HEALTH} hearts`}
                        className="flex animate-in gap-1 border-l border-zinc-900/20 pl-3 duration-500 fade-in"
                    >
                        {Array.from({ length: MAX_HEALTH }, (_, i) => (
                            <HeartIcon
                                key={i < health ? `on-${i}` : `off-${i}-${health}`}
                                className={cn(
                                    'size-5',
                                    i < health
                                        ? 'fill-[#f53003] text-zinc-900'
                                        : 'animate-in text-zinc-900/30 duration-500 zoom-in-150',
                                )}
                            />
                        ))}
                    </div>
                )}
            </div>
            {stars >= 3 && !over && (
                <p className="animate-pulse rounded-full bg-zinc-950/70 px-3 py-1 text-xs font-medium tracking-wide text-zinc-100 uppercase">
                    The police are after you
                </p>
            )}
        </div>
    );
}

/** When the police have wrecked the red car. */
function GameOver() {
    const { game, restart, setPlaying } = useCityPlay();

    return (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
            <div
                data-glass
                role="alertdialog"
                aria-labelledby="game-over"
                className="flex w-full max-w-sm animate-in flex-col items-center gap-5 rounded-3xl border border-white/70 bg-white/45 px-8 py-10 text-center shadow-[0_20px_60px_-20px_rgba(0,0,0,0.35)] duration-700 fade-in zoom-in-95"
            >
                <h2 id="game-over" className="text-4xl font-semibold tracking-tight text-zinc-900">
                    Game over
                </h2>
                <p className="text-zinc-700">The police wrecked your car.</p>
                <dl className="grid grid-cols-2 gap-6 text-sm">
                    <div>
                        <dt className="text-zinc-500">Crashes</dt>
                        <dd className="text-2xl font-semibold text-zinc-900 tabular-nums">{game.crashes}</dd>
                    </div>
                    <div>
                        <dt className="text-zinc-500">On the run</dt>
                        <dd className="text-2xl font-semibold text-zinc-900 tabular-nums">
                            {Math.round(game.seconds)}s
                        </dd>
                    </div>
                </dl>
                <div className="flex flex-wrap justify-center gap-3">
                    <button
                        type="button"
                        autoFocus
                        onClick={restart}
                        className="inline-flex items-center gap-2 rounded-full border border-zinc-900/80 bg-zinc-900 px-5 py-2.5 text-sm font-medium text-[#f6f5f1] hover:bg-[#f53003] hover:border-[#f53003]"
                    >
                        <RotateCcwIcon className="size-4" />
                        Play again
                    </button>
                    <button
                        type="button"
                        onClick={() => setPlaying(false)}
                        className="rounded-full border border-zinc-900/80 bg-[#f6f5f1]/80 px-5 py-2.5 text-sm font-medium text-zinc-900 hover:border-[#f53003]/60 hover:bg-[#f53003]/10"
                    >
                        Fly back up
                    </button>
                </div>
            </div>
        </div>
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
