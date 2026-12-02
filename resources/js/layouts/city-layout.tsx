import { usePage } from '@inertiajs/react';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { afterPageTransition } from '@/lib/transitions';
import { cn } from '@/lib/utils';
import type { CityControls, Game } from '@/welcome/city';

import city from '../../images/city.webp';

/**
 * The sketched city behind the public pages. It's a persistent layout, so the city keeps driving from page to
 * page instead of starting over; away from the home page it fades back behind the content.
 */
export function CityLayout({ children }: { children: ReactNode }) {
    const { component } = usePage();
    const [controls] = useState<CityControls>(() => ({
        pointer: { x: 0, y: 0 },
        playing: false,
        throttle: 0,
        steer: 0,
        round: 0,
    }));
    const [playing, setPlaying] = useState(false);
    const [ready, setReady] = useState(false);
    const [game, setGame] = useState<Game>(NO_GAME);
    const play = useMemo(
        () => ({
            ready,
            playing,
            setPlaying,
            drive: (input: Partial<Pick<CityControls, 'throttle' | 'steer'>>) => Object.assign(controls, input),
            game,
            restart: () => controls.round++,
        }),
        [controls, ready, playing, game],
    );
    usePointer(controls);

    useEffect(() => {
        controls.onGame = setGame;
        return () => {
            controls.onGame = undefined;
        };
    }, [controls]);

    useEffect(() => {
        controls.playing = playing;
    }, [controls, playing]);

    return (
        <CityPlay.Provider value={play}>
            <div className="relative isolate">
                <div aria-hidden className="fixed inset-0 -z-10 bg-[#f6f5f1]">
                    <div
                        className={cn(
                            'absolute inset-0 transition-opacity duration-1000',
                            component === 'Welcome' ? 'opacity-100' : 'opacity-40',
                        )}
                    >
                        <City controls={controls} ready={ready} onReady={setReady} />
                    </div>
                </div>
                {children}
            </div>
        </CityPlay.Provider>
    );
}

interface Play {
    /** Whether the city is drawing, so it can be played with. */
    ready: boolean;
    /** Whether the camera is chasing the red car. */
    playing: boolean;
    setPlaying: (playing: boolean) => void;
    /** Drives the red car, from -1 to 1: reverse to forward, and left to right. */
    drive: (input: Partial<Pick<CityControls, 'throttle' | 'steer'>>) => void;
    /** Stars for crashes, and whether the police caught the red car. */
    game: Game;
    /** Starts over after a game over, from where the red car stands. */
    restart: () => void;
}

const NO_GAME: Game = { stars: 0, crashes: 0, health: 3, over: false, seconds: 0 };

const CityPlay = createContext<Play>({
    ready: false,
    playing: false,
    setPlaying: () => undefined,
    drive: () => undefined,
    game: NO_GAME,
    restart: () => undefined,
});

/** Play with the city behind the page: zoom down to the red car, chase it, and drive it. */
export function useCityPlay(): Play {
    return useContext(CityPlay);
}

/**
 * Follows the pointer smoothly, from -1 to 1 on each axis: as --px and --py on the document for the logo's
 * tilt, and in the controls for the city's camera.
 */
function usePointer(controls: CityControls) {
    useEffect(() => {
        const { pointer } = controls;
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
    }, [controls]);
}

/**
 * Draws the city with WebGL2 as an ink sketch. Until it renders, and wherever it can't (no JavaScript, no
 * WebGL2), a still of its first frame stands in; the canvas fades in over it.
 */
function City({
    controls,
    ready,
    onReady,
}: {
    controls: CityControls;
    ready: boolean;
    onReady: (ready: boolean) => void;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        let stop: (() => void) | undefined;
        let cancelled = false;

        afterPageTransition()
            .then(() => import('../welcome/city'))
            .then(({ renderCity }) => (cancelled ? () => undefined : renderCity(canvas.current!, controls)))
            .then((dispose) => {
                if (cancelled) return dispose();
                stop = dispose;
                onReady(true);
            })
            .catch((error: unknown) => {
                if (import.meta.env.DEV) console.error(error);
            });

        return () => {
            cancelled = true;
            stop?.();
        };
    }, [controls, onReady]);

    return (
        <>
            <img src={city} alt="" className="pointer-events-none absolute inset-0 size-full object-cover" />
            <canvas
                ref={canvas}
                className={cn(
                    'pointer-events-none absolute inset-0 size-full transition-opacity duration-700',
                    ready ? 'opacity-100' : 'opacity-0',
                )}
            />
        </>
    );
}
