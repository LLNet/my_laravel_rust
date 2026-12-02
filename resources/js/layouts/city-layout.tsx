import { usePage } from '@inertiajs/react';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { afterPageTransition } from '@/lib/transitions';
import { cn } from '@/lib/utils';
import type { Pointer } from '@/welcome/city';

import city from '../../images/city.webp';

/**
 * The sketched city behind the public pages. It's a persistent layout, so the city keeps driving from page to
 * page instead of starting over; away from the home page it fades back behind the content.
 */
export function CityLayout({ children }: { children: ReactNode }) {
    const { component } = usePage();
    const pointer = usePointer();

    return (
        <div className="relative isolate">
            <div aria-hidden className="fixed inset-0 -z-10 bg-[#f6f5f1]">
                <div
                    className={cn(
                        'absolute inset-0 transition-opacity duration-1000',
                        component === 'Welcome' ? 'opacity-100' : 'opacity-40',
                    )}
                >
                    <City pointer={pointer} />
                </div>
            </div>
            {children}
        </div>
    );
}

/**
 * Follows the pointer smoothly, from -1 to 1 on each axis: as --px and --py on the document for the logo's
 * tilt, and in the returned object for the city's camera.
 */
function usePointer(): Pointer {
    const [pointer] = useState<Pointer>(() => ({ x: 0, y: 0 }));

    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const target = { x: 0, y: 0 };
        const root = document.documentElement.style;
        let frame = 0;

        function follow(event: PointerEvent) {
            target.x = (event.clientX / window.innerWidth) * 2 - 1;
            target.y = (event.clientY / window.innerHeight) * 2 - 1;
        }

        function step() {
            pointer.x += (target.x - pointer.x) * 0.06;
            pointer.y += (target.y - pointer.y) * 0.06;
            root.setProperty('--px', pointer.x.toFixed(4));
            root.setProperty('--py', pointer.y.toFixed(4));
            frame = requestAnimationFrame(step);
        }

        window.addEventListener('pointermove', follow);
        frame = requestAnimationFrame(step);

        return () => {
            window.removeEventListener('pointermove', follow);
            cancelAnimationFrame(frame);
        };
    }, [pointer]);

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
            <img src={city} alt="" className="pointer-events-none absolute inset-0 size-full object-cover" />
            <canvas
                ref={canvas}
                className={cn(
                    'pointer-events-none absolute inset-0 size-full transition-opacity duration-700',
                    rendering ? 'opacity-100' : 'opacity-0',
                )}
            />
        </>
    );
}
