// The camera, and the red car you can drive. World space as in city-shaders.ts: x across the avenues, z along
// them; avenues are centered on multiples of AX, streets on multiples of SZ.

import type { CityControls } from './city';

const AX = 120;
const AW = 20;
const SZ = 50;
const SW = 12;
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

export interface View {
    /** Where the city is laid out around: the shaders draw the 1 km of it nearest this point. */
    origin: { x: number; z: number };
    /** The camera, relative to the origin at CAMERA_Y. */
    eye: [number, number, number];
    yaw: number;
    pitch: number;
    /** The red car, relative to the origin, and which way it faces; undefined while it isn't out. */
    car?: { x: number; z: number; heading: number };
}

interface Car {
    x: number;
    z: number;
    heading: number; // 0 drives along +z; it grows turning right, toward +x
    speed: number;
    driven: boolean; // someone took the wheel; until then it cruises down its lane
}

/**
 * The ride: over the city, the camera drifts forward; while playing, it dives down behind the red car, which
 * the arrow keys (or WASD, or the touch pedals) then drive. Call it once a frame.
 */
export function createRide() {
    const drift = { x: 0, z: 0 };
    let car: Car | undefined;
    let zoom = 0;
    let look = 0;

    return function step(dt: number, controls: CityControls): View {
        const { playing, pointer } = controls;
        if (playing && !car) {
            const avenue = Math.round(drift.x / AX) * AX;
            car = { x: avenue + LANE, z: drift.z + CAR_START, heading: 0, speed: CRUISE, driven: false };
            look = 0;
        }

        zoom = clamp(zoom + ((playing ? 1 : -1) * dt) / ZOOM_SECONDS, 0, 1);
        const t = zoom * zoom * (3 - 2 * zoom);

        drift.z += DRIFT * dt;
        if (car) {
            drive(car, dt, playing ? controls : { throttle: 0, steer: 0 });
            look += angleBetween(look, car.heading) * (1 - Math.exp(-4 * dt));

            // Pulled along by the car while chasing it, so flying back up lands above it.
            const pull = 1 - Math.exp(-3 * t * dt);
            drift.x += (car.x - LANE - drift.x) * pull;
            drift.z += (car.z - CAR_START - drift.z) * pull;

            if (!playing && zoom === 0 && Math.hypot(car.x - drift.x, car.z - drift.z) > CAR_GONE) car = undefined;
        }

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
        const origin = { x: camera.x, z: camera.z - t * (450 - 250 * Math.cos(look)) };

        return {
            origin,
            eye: [camera.x - origin.x, camera.y - CAMERA_Y, camera.z - origin.z],
            yaw: mix(0.24 + pointer.x * 0.11, look + pointer.x * 0.35, t),
            pitch: mix(0.41 + pointer.y * 0.05, CHASE.pitch + pointer.y * 0.06, t),
            car: car && { x: car.x - origin.x, z: car.z - origin.z, heading: car.heading },
        };
    };
}

function drive(car: Car, dt: number, { throttle, steer }: { throttle: number; steer: number }) {
    if (throttle !== 0 || steer !== 0) car.driven = true;

    if (!car.driven) {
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
    return onRoad(x, z) && onRoad(x + dx, z + dz) && onRoad(x - dx, z - dz);
}

function onRoad(x: number, z: number) {
    const avenue = x - Math.round(x / AX) * AX;
    const street = z - Math.round(z / SZ) * SZ;
    return Math.abs(avenue) <= AW / 2 - CLEARANCE || Math.abs(street) <= SW / 2 - CLEARANCE;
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
