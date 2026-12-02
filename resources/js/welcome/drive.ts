// The camera, the red car you can drive, and the game around it: crashing into cars earns stars, and from three
// stars on the police come after you. World space as in city-shaders.ts: x across the avenues, z along them.

import type { CityControls } from './city';
import { drivePolice, POLICE_SPEED, type PoliceCar, spawnPolice } from './police';
import { AX, createTraffic, onRoad, type TrafficCar, touching } from './traffic';

const CAMERA_Y = 210;

const DRIFT = 4; // how fast the camera drifts over the city
const CRUISE = 22; // the red car, before anyone takes the wheel
const MAX_SPEED = 42;
const REVERSE = -10;
const ACCELERATE = 14;
const BRAKE = 30;
const COAST = 4;
const TURN = 1.7; // radians a second, once the car is moving
const HALF_LENGTH = 2.3;
const CLEARANCE = 1.2; // half the car's width, and a little more

const LANE = 7.6; // the outer lane of an avenue, where the red car starts
const CAR_START = 120;
const CAR_GONE = 700;
const CHASE = { behind: 10.5, height: 4.2, pitch: 0.13 };
const ZOOM_SECONDS = 2.6;

const MAX_STARS = 5;
const POLICE_STARS = 3;
const CRASH_SPEED = 6; // slower bumps don't count
const COOL_DOWN = 18; // seconds without a crash, and with no police close, to lose a star
const POLICE_CLOSE = 90;
const POLICE_GONE = 320;
const SPAWN_EVERY = 3;
const HEALTH = 3; // police rams the red car can take
const RAM_EVERY = 2.5;

export const POLICE = 3;

/** How the game is going, for the page to show. */
export interface Game {
    stars: number;
    crashes: number;
    /** Rams by the police the red car can still take. */
    health: number;
    /** The police wrecked the red car. */
    over: boolean;
    /** How long the player drove before they were caught. */
    seconds: number;
}

export interface View {
    /** Where the city is laid out around: the shaders draw the 1 km of it nearest this point. */
    origin: { x: number; z: number };
    /** The camera, relative to the origin at CAMERA_Y. */
    eye: [number, number, number];
    yaw: number;
    pitch: number;
    /** Whether the cars should stand out from the city: 0 over it, 1 down in the chase. */
    highlight: number;
    /** The red car, in world space; undefined while it isn't out. */
    car?: { x: number; z: number; heading: number };
    traffic: readonly TrafficCar[];
    police: readonly PoliceCar[];
    game: Game;
}

interface Car {
    x: number;
    z: number;
    heading: number; // 0 drives along +z; it grows turning right, toward +x
    speed: number;
    driven: boolean; // someone took the wheel; until then it cruises down its lane, and nothing hits it
}

/**
 * The ride: over the city, the camera drifts forward; while playing, it dives down behind the red car, which
 * the arrow keys (or WASD, or the touch pedals) then drive. Call it once a frame.
 */
export function createRide() {
    const drift = { x: 0, z: 0 };
    const traffic = createTraffic();
    const police: PoliceCar[] = [];
    const game: Game = { stars: 0, crashes: 0, health: HEALTH, over: false, seconds: 0 };
    let car: Car | undefined;
    let zoom = 0;
    let look = 0;
    let round = 0;
    let started = 0; // when the player took the wheel
    let cool = 0;
    let spawn = 0;

    function newGame() {
        Object.assign(game, { stars: 0, crashes: 0, health: HEALTH, over: false, seconds: 0 });
        police.length = 0;
        cool = 0;
        spawn = 0;
    }

    return function step(dt: number, time: number, controls: CityControls): View {
        const { playing, pointer } = controls;
        if (playing && !car) {
            const avenue = Math.round(drift.x / AX) * AX;
            car = {
                x: avenue + LANE,
                z: drift.z + CAR_START,
                heading: 0,
                speed: CRUISE,
                driven: false,
            };
            look = 0;
        }
        if (controls.round !== round) {
            round = controls.round;
            newGame();
            if (car) car.speed = 0;
            started = time;
        }
        if (!playing && (game.stars > 0 || game.health < HEALTH || game.over)) newGame();

        zoom = clamp(zoom + ((playing ? 1 : -1) * dt) / ZOOM_SECONDS, 0, 1);
        const t = zoom * zoom * (3 - 2 * zoom);

        drift.z += DRIFT * dt;
        let moved: { x: number; z: number } | undefined;
        if (car) {
            const wasDriven = car.driven;
            moved = { x: car.x, z: car.z };
            drive(car, dt, playing && !game.over ? controls : { throttle: 0, steer: 0 }, game.over);
            if (car.driven && !wasDriven) started = time;
            look += angleBetween(look, car.heading) * (1 - Math.exp(-4 * dt));

            // Pulled along by the car while chasing it, so flying back up lands above it.
            const pull = 1 - Math.exp(-3 * t * dt);
            drift.x += (car.x - LANE - drift.x) * pull;
            drift.z += (car.z - CAR_START - drift.z) * pull;

            if (!playing && zoom === 0 && Math.hypot(car.x - drift.x, car.z - drift.z) > CAR_GONE) {
                car = undefined;
                traffic.clearWrecks();
            }
        }
        if (!playing && zoom === 0) police.length = 0;

        const chase = car
            ? {
                  x: car.x - Math.sin(look) * CHASE.behind,
                  y: CHASE.height,
                  z: car.z - Math.cos(look) * CHASE.behind,
              }
            : { x: drift.x, y: CAMERA_Y, z: drift.z };
        const camera = {
            x: mix(drift.x, chase.x, t),
            y: mix(CAMERA_Y, chase.y, t),
            z: mix(drift.z, chase.z, t),
        };
        // Lay the city out mostly ahead of where the camera looks.
        const origin = {
            x: camera.x,
            z: camera.z - t * (450 - 250 * Math.cos(look)),
        };

        traffic.update(time, dt, origin);
        if (car && moved && playing && car.driven) {
            crash(car, moved);
            caught(car, time);
            chasePolice(car, dt);
        } else {
            for (const cop of police) {
                cop.chasing = false;
                drivePolice(cop, dt, cop, 0);
            }
        }

        return {
            origin,
            eye: [camera.x - origin.x, camera.y - CAMERA_Y, camera.z - origin.z],
            yaw: mix(0.24 + pointer.x * 0.11, look + pointer.x * 0.35, t),
            pitch: mix(0.41 + pointer.y * 0.05, CHASE.pitch + pointer.y * 0.06, t),
            highlight: t,
            car,
            traffic: traffic.cars,
            police,
            game,
        };
    };

    /**
     * Running into a car knocks it away as a wreck and, at speed, earns a star. The red car loses most of its
     * speed, or bounces back if it hit head on.
     */
    function crash(car: Car, moved: { x: number; z: number }) {
        for (const other of traffic.cars) {
            if (!touching(car, other)) continue;
            const away = { x: other.x - moved.x, z: other.z - moved.z };
            const distance = Math.hypot(away.x, away.z) || 1;
            // How fast the red car was closing in on it.
            const closing =
                (Math.sin(car.heading) * car.speed * away.x + Math.cos(car.heading) * car.speed * away.z) / distance;
            if (closing <= 0) continue;

            if (!other.wrecked && !game.over && Math.abs(car.speed) >= CRASH_SPEED) {
                game.crashes++;
                game.stars = Math.min(MAX_STARS, game.stars + 1);
                cool = 0;
            }
            const push = closing * 0.9;
            traffic.knock(
                other,
                { x: (away.x / distance) * push, z: (away.z / distance) * push },
                (Math.random() - 0.5) * closing * 0.25,
            );
            car.x = moved.x;
            car.z = moved.z;
            const headOn = Math.cos(car.heading - other.heading) < -0.5 && !other.wrecked;
            car.speed *= headOn ? -0.3 : 0.45;
        }
    }

    /** The police ram the red car, and once it has taken enough of that, it's game over. */
    function caught(car: Car, time: number) {
        if (game.over) return;
        for (const cop of police) {
            if (!cop.chasing || cop.cooldown > 0 || !touching(car, cop, 2.6)) continue;
            // Both bounce back; the police car comes again in a moment.
            game.health--;
            cop.cooldown = RAM_EVERY;
            cop.speed = -8;
            car.speed *= -0.4;
            if (game.health > 0) continue;
            game.over = true;
            game.seconds = time - started;
            car.speed = 0;
            return;
        }
    }

    /** From three stars on, a police car for each star past two; they give up as the stars go back down. */
    function chasePolice(car: Car, dt: number) {
        const wanted = Math.max(0, game.stars - POLICE_STARS + 1);
        spawn -= dt;
        if (!game.over && police.filter((cop) => cop.chasing).length < wanted && spawn <= 0) {
            const parked = police.findIndex((cop) => !cop.chasing);
            if (parked >= 0) police.splice(parked, 1);
            if (police.length < POLICE) police.push(spawnPolice(car, police.length));
            spawn = SPAWN_EVERY;
        }
        police.forEach((cop, i) => {
            cop.chasing = !game.over && i < wanted;
            drivePolice(cop, dt, car, POLICE_SPEED[game.stars] ?? 0);
        });
        for (let i = police.length - 1; i >= 0; i--) {
            const cop = police[i];
            if (!cop.chasing && Math.hypot(cop.x - car.x, cop.z - car.z) > POLICE_GONE) police.splice(i, 1);
        }

        const close = police.some((cop) => Math.hypot(cop.x - car.x, cop.z - car.z) < POLICE_CLOSE);
        if (game.over || game.stars === 0 || close) return;
        cool += dt;
        if (cool >= COOL_DOWN) {
            cool = 0;
            game.stars--;
        }
    }
}

function drive(car: Car, dt: number, { throttle, steer }: { throttle: number; steer: number }, stopped: boolean) {
    if (throttle !== 0 || steer !== 0) car.driven = true;

    if (stopped) {
        car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), BRAKE * dt);
    } else if (!car.driven) {
        car.speed += clamp(CRUISE - car.speed, -ACCELERATE * dt, ACCELERATE * dt);
    } else if (throttle > 0) {
        car.speed += (car.speed < 0 ? BRAKE : ACCELERATE) * throttle * dt;
    } else if (throttle < 0) {
        car.speed += (car.speed > 0 ? BRAKE : ACCELERATE * 0.6) * throttle * dt;
    } else {
        car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), COAST * dt);
    }
    car.speed = clamp(car.speed, REVERSE, MAX_SPEED);

    const heading = car.heading + steer * TURN * clamp(car.speed / 8, -1, 1) * dt;
    if (fits(car.x, car.z, heading)) car.heading = heading;

    const x = car.x + Math.sin(car.heading) * car.speed * dt;
    const z = car.z + Math.cos(car.heading) * car.speed * dt;
    if (fits(x, z, car.heading)) {
        car.x = x;
        car.z = z;
    } else if (fits(x, car.z, car.heading)) {
        car.x = x;
        car.speed *= 0.97;
    } else if (fits(car.x, z, car.heading)) {
        car.z = z;
        car.speed *= 0.97;
    } else {
        car.speed *= -0.3; // a bump against the curb
    }
}

/** Whether the car, front to back, is on the road. */
function fits(x: number, z: number, heading: number) {
    const dx = Math.sin(heading) * HALF_LENGTH;
    const dz = Math.cos(heading) * HALF_LENGTH;
    return onRoad(x, z, CLEARANCE) && onRoad(x + dx, z + dz, CLEARANCE) && onRoad(x - dx, z - dz, CLEARANCE);
}

function angleBetween(from: number, to: number) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, value));
}

function mix(a: number, b: number, t: number) {
    return a + (b - a) * t;
}
