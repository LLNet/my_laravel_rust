// The city's traffic, worked out here rather than on the GPU so the red car can run into it. World space as in
// city-shaders.ts: x across the avenues, z along them; a heading of 0 drives along +z, and π/2 along +x.

export const AX = 120; // avenue to avenue
export const AW = 20; // avenue width
export const SZ = 50; // street to street
export const SW = 12; // street width

const AVENUE_LANES = 18; // 9 avenues, both ways
const CARS_PER_LANE = 18;
const LOOP = 1000;
const STREETS = 20;
const CARS_PER_STREET = 6;
const STREET_SPEED = 12;
const SPAN = 8 * AX; // the stretch of each street that has cars on it, around the origin
const MAX_WRECKS = 64;
const FRICTION = 14; // how fast a knocked car slides to a stop

export const TRAFFIC = AVENUE_LANES * CARS_PER_LANE + STREETS * CARS_PER_STREET;

export interface TrafficCar {
    /** Which car this is, wherever it has driven to. */
    key: number;
    x: number;
    z: number;
    heading: number;
    speed: number;
    paint: number;
    wrecked: boolean;
}

/**
 * Cars down every avenue and along every street near the origin. The ones the red car hits are wrecks: knocked
 * away, they slide to a stop and stay there.
 */
export function createTraffic() {
    const cars: TrafficCar[] = Array.from({ length: TRAFFIC }, () => ({
        key: 0,
        x: 0,
        z: 0,
        heading: 0,
        speed: 0,
        paint: 0,
        wrecked: false,
    }));
    const wrecks = new Map<number, Wreck>();

    function place(car: TrafficCar, key: number, x: number, z: number, heading: number, speed: number, paint: number) {
        const wreck = wrecks.get(key);
        car.key = key;
        car.x = wreck?.x ?? x;
        car.z = wreck?.z ?? z;
        car.heading = wreck?.heading ?? heading;
        car.speed = wreck ? 0 : speed;
        car.paint = paint;
        car.wrecked = Boolean(wreck);
    }

    return {
        cars,

        /** Moves every car to where it is at this time, around the origin. */
        update(time: number, dt: number, origin: { x: number; z: number }) {
            for (const wreck of wrecks.values()) slide(wreck, dt);
            const blockX = Math.floor(origin.x / AX);
            const block = Math.floor(origin.z / SZ);
            let i = 0;

            for (let lane = 0; lane < AVENUE_LANES; lane++) {
                const direction = lane % 2 === 0 ? 1 : -1;
                const avenue = blockX + Math.floor(lane / 2) - 4;
                const worldLane = lane + 2 * blockX;
                const speed = 16 + 2 * hash(worldLane, 8, 1);
                for (let slot = 0; slot < CARS_PER_LANE; slot++) {
                    const start = ((slot + hash(worldLane, slot, 2) * 0.65) * LOOP) / CARS_PER_LANE;
                    const z = origin.z + mod(start + direction * speed * time - origin.z + 60, LOOP) - 60;
                    place(
                        cars[i++],
                        (worldLane * 64 + slot) * 2,
                        avenue * AX + direction * 4.1,
                        z,
                        direction > 0 ? 0 : Math.PI,
                        speed,
                        hash(worldLane, slot, 3),
                    );
                }
            }

            for (let s = 0; s < STREETS; s++) {
                const street = block + s - 1;
                for (let slot = 0; slot < CARS_PER_STREET; slot++) {
                    const direction = slot % 2 === 0 ? 1 : -1;
                    const start = ((slot + hash(street, slot, 4) * 0.6) * SPAN) / CARS_PER_STREET;
                    const x = origin.x + mod(start + direction * STREET_SPEED * time - origin.x, SPAN) - SPAN / 2;
                    place(
                        cars[i++],
                        (street * 64 + slot) * 2 + 1,
                        x,
                        street * SZ - direction * 2.8,
                        (direction * Math.PI) / 2,
                        STREET_SPEED,
                        hash(street, slot, 5),
                    );
                }
            }
        },

        /** Knocks a car with a push, in metres a second; it's a wreck from then on. */
        knock(car: TrafficCar, push: { x: number; z: number }, spin = 0) {
            let wreck = wrecks.get(car.key);
            if (!wreck) {
                if (wrecks.size >= MAX_WRECKS) wrecks.delete(wrecks.keys().next().value!);
                wreck = { x: car.x, z: car.z, heading: car.heading, vx: 0, vz: 0, spin: 0 };
                wrecks.set(car.key, wreck);
            }
            wreck.vx += push.x;
            wreck.vz += push.z;
            wreck.spin += spin;
            car.wrecked = true;
            car.speed = 0;
        },

        clearWrecks() {
            wrecks.clear();
        },
    };
}

interface Wreck {
    x: number;
    z: number;
    heading: number;
    vx: number;
    vz: number;
    spin: number;
}

function slide(wreck: Wreck, dt: number) {
    const speed = Math.hypot(wreck.vx, wreck.vz);
    if (speed === 0 && wreck.spin === 0) return;
    const slower = speed > 0 ? Math.max(0, speed - FRICTION * dt) / speed : 0;
    wreck.vx *= slower;
    wreck.vz *= slower;
    wreck.heading += wreck.spin * dt;
    wreck.spin = Math.abs(wreck.spin) < 0.05 ? 0 : wreck.spin * Math.exp(-3 * dt);

    const x = wreck.x + wreck.vx * dt;
    const z = wreck.z + wreck.vz * dt;
    if (onRoad(x, z, 1.2)) {
        wreck.x = x;
        wreck.z = z;
    } else {
        // Into the curb, where it stops.
        wreck.vx = 0;
        wreck.vz = 0;
    }
}

/** Whether two cars touch: each is two overlapping circles, front and back. */
export function touching(
    a: { x: number; z: number; heading: number },
    b: { x: number; z: number; heading: number },
    reach = 2.3,
) {
    if (Math.abs(a.x - b.x) > 8 || Math.abs(a.z - b.z) > 8) return false;
    for (const ea of [-1.4, 1.4]) {
        const ax = a.x + Math.sin(a.heading) * ea;
        const az = a.z + Math.cos(a.heading) * ea;
        for (const eb of [-1.4, 1.4]) {
            const bx = b.x + Math.sin(b.heading) * eb;
            const bz = b.z + Math.cos(b.heading) * eb;
            if (Math.hypot(ax - bx, az - bz) < reach) return true;
        }
    }
    return false;
}

/** Whether a point is on an avenue or a street, at least `margin` from the curb. */
export function onRoad(x: number, z: number, margin = 0) {
    const avenue = x - Math.round(x / AX) * AX;
    const street = z - Math.round(z / SZ) * SZ;
    return Math.abs(avenue) <= AW / 2 - margin || Math.abs(street) <= SW / 2 - margin;
}

/** A number from 0 to 1 that only depends on its integer arguments. */
function hash(a: number, b: number, c: number) {
    let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x3c6ef372, 0x165667b1) ^ Math.imul(c + 1, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function mod(a: number, n: number) {
    return a - Math.floor(a / n) * n;
}
