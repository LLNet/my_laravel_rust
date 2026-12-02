import { Link } from '@inertiajs/react';
import { ArrowRightIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Logo } from '@/components/logo';
import { afterPageTransition, pageTransition } from '@/lib/transitions';

import city from '../../images/city.webp';
import laravel from '../../images/laravel.svg';
import type { Pointer } from '../welcome/city';

interface Props {
    laravelVersion: string;
}

export default function Welcome({ laravelVersion }: Props) {
    const page = useRef<HTMLDivElement>(null);
    const pointer = usePointer(page);

    return (
        <div
            ref={page}
            className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden bg-[#f6f5f1] text-zinc-800"
        >
            <City pointer={pointer} />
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

/**
 * Follows the pointer smoothly, from -1 to 1 on each axis: as --px and --py on the element for the logo's
 * tilt, and in the returned object for the city's camera.
 */
function usePointer(element: React.RefObject<HTMLElement | null>): Pointer {
    const [pointer] = useState<Pointer>(() => ({ x: 0, y: 0 }));

    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const target = { x: 0, y: 0 };
        let frame = 0;

        function follow(event: PointerEvent) {
            target.x = (event.clientX / window.innerWidth) * 2 - 1;
            target.y = (event.clientY / window.innerHeight) * 2 - 1;
        }

        function step() {
            pointer.x += (target.x - pointer.x) * 0.06;
            pointer.y += (target.y - pointer.y) * 0.06;
            element.current?.style.setProperty('--px', pointer.x.toFixed(4));
            element.current?.style.setProperty('--py', pointer.y.toFixed(4));
            frame = requestAnimationFrame(step);
        }

        window.addEventListener('pointermove', follow);
        frame = requestAnimationFrame(step);

        return () => {
            window.removeEventListener('pointermove', follow);
            cancelAnimationFrame(frame);
        };
    }, [element, pointer]);

    return pointer;
}

/**
 * Draws the city with WebGL2 as an ink sketch. Until it renders, and wherever it can't (no JavaScript, no
 * WebGL2), a still of its first frame stands in; the canvas fades in over it.
 */
function City({ pointer }: { pointer: Pointer }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const [rendering, setRendering] = useState(false);

    useEffect(() => {
        let stop: (() => void) | undefined;
        let cancelled = false;

        afterPageTransition()
            .then(() => import('../welcome/city'))
            .then(({ renderCity }) => (cancelled ? () => undefined : renderCity(canvas.current!, pointer)))
            .then((dispose) => {
                if (cancelled) return dispose();
                stop = dispose;
                setRendering(true);
            })
            .catch((error: unknown) => {
                if (import.meta.env.DEV) console.error(error);
            });

        return () => {
            cancelled = true;
            stop?.();
        };
    }, [pointer]);

    return (
        <>
            <img
                src={city}
                alt=""
                aria-hidden
                className="pointer-events-none absolute inset-0 size-full object-cover"
            />
            <canvas
                ref={canvas}
                aria-hidden
                className={`pointer-events-none absolute inset-0 size-full transition-opacity duration-700 ${rendering ? 'opacity-100' : 'opacity-0'}`}
            />
        </>
    );
}
