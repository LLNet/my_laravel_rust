// The police: they come out at three stars, drive the grid toward the red car, and ram it once they can see
// it down the road.

import { AW, AX, onRoad, SZ } from './traffic';

const ACCELERATE = 20;
const TURN = 5; // radians a second
const SIGHT = 45; // how close they have to be to drive straight at the red car
const SPAWN_DISTANCE = 220;
const BACK_OFF = 1.6; // after a ram, it reverses until its cooldown is down to this

/** How fast they drive at three, four and five stars. The red car tops out at 42. */
export const POLICE_SPEED = [0, 0, 0, 34, 38, 41];

export interface PoliceCar {
    x: number;
    z: number;
    heading: number;
    speed: number;
    /** The intersection it's driving to, or undefined while it drives straight at the red car. */
    target?: { x: number; z: number };
    from?: { x: number; z: number };
    /** Whether it's still after the red car; once the stars go down it slows to a stop. */
    chasing: boolean;
    /** Seconds until it can ram the red car again. */
    cooldown: number;
}

type Point = { x: number; z: number; heading: number };

/** A police car at an intersection a couple of blocks away: the first ahead, where it can be seen coming. */
export function spawnPolice(player: Point, index: number): PoliceCar {
    const angle = player.heading + [0, Math.PI, 0.6][index % 3];
    const x = Math.round((player.x + Math.sin(angle) * SPAWN_DISTANCE) / AX) * AX;
    const z = Math.round((player.z + Math.cos(angle) * SPAWN_DISTANCE) / SZ) * SZ;
    return {
        x,
        z,
        heading: Math.atan2(player.x - x, player.z - z),
        speed: 18,
        chasing: true,
        cooldown: 0,
    };
}

export function drivePolice(car: PoliceCar, dt: number, player: Point, topSpeed: number) {
    car.cooldown = Math.max(0, car.cooldown - dt);
    if (!car.chasing) {
        car.speed = Math.max(0, car.speed - 12 * dt);
        move(car, car.heading, dt);
        return;
    }

    const distance = Math.hypot(player.x - car.x, player.z - car.z);

    if (distance < SIGHT && clearRoad(car, player)) {
        car.target = undefined;
        const direction = Math.atan2(player.x - car.x, player.z - car.z);
        const off = Math.abs(Math.atan2(Math.sin(direction - car.heading), Math.cos(direction - car.heading)));
        // Backs off after a ram before coming again, and slows down to turn, so it doesn't circle round.
        const want = car.cooldown > BACK_OFF ? -6 : off > 0.4 ? Math.min(topSpeed, 4 + distance * 0.8) : topSpeed;
        car.speed += Math.max(-ACCELERATE * 1.5 * dt, Math.min(ACCELERATE * dt, want - car.speed));
        turn(car, direction, dt);
        move(car, car.heading, dt);
        return;
    }

    car.speed = Math.min(topSpeed, car.speed + ACCELERATE * dt);
    car.target ??= nearestIntersection(car, player);
    let left = Math.hypot(car.target.x - car.x, car.target.z - car.z);
    if (left <= car.speed * dt + 0.5) {
        car.x = car.target.x;
        car.z = car.target.z;
        const next = nextIntersection(car.target, car.from, player);
        car.from = car.target;
        car.target = next;
        left = Math.hypot(next.x - car.x, next.z - car.z);
    }
    const direction = Math.atan2(car.target.x - car.x, car.target.z - car.z);
    turn(car, direction, dt);
    // Along the road toward the intersection, so it never cuts a corner through a building.
    const step = Math.min(left, car.speed * dt);
    car.x += Math.sin(direction) * step;
    car.z += Math.cos(direction) * step;
}

function turn(car: PoliceCar, direction: number, dt: number) {
    const delta = Math.atan2(Math.sin(direction - car.heading), Math.cos(direction - car.heading));
    car.heading += Math.max(-TURN * dt, Math.min(TURN * dt, delta));
}

function move(car: PoliceCar, heading: number, dt: number) {
    const x = car.x + Math.sin(heading) * car.speed * dt;
    const z = car.z + Math.cos(heading) * car.speed * dt;
    if (onRoad(x, z, 1.2)) {
        car.x = x;
        car.z = z;
    } else if (onRoad(x, car.z, 1.2)) {
        car.x = x;
    } else if (onRoad(car.x, z, 1.2)) {
        car.z = z;
    } else {
        car.speed *= 0.5;
    }
}

/** Whether the road runs straight from the police car to the red car. */
function clearRoad(from: { x: number; z: number }, to: { x: number; z: number }) {
    for (let i = 1; i < 8; i++) {
        const t = i / 8;
        if (!onRoad(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, 1)) return false;
    }
    return true;
}

/** Of the two intersections at either end of the road the car is on, the one nearer the red car. */
function nearestIntersection(car: { x: number; z: number }, player: { x: number; z: number }) {
    const avenue = Math.round(car.x / AX) * AX;
    const ends =
        Math.abs(car.x - avenue) <= AW / 2
            ? [
                  { x: avenue, z: Math.floor(car.z / SZ) * SZ },
                  { x: avenue, z: Math.ceil(car.z / SZ) * SZ },
              ]
            : [
                  { x: Math.floor(car.x / AX) * AX, z: Math.round(car.z / SZ) * SZ },
                  { x: Math.ceil(car.x / AX) * AX, z: Math.round(car.z / SZ) * SZ },
              ];
    return closest(ends, player);
}

/** The next intersection along, toward the red car; turning back only when that's much better. */
function nextIntersection(at: { x: number; z: number }, from: { x: number; z: number } | undefined, player: Point) {
    const options = [
        { x: at.x + AX, z: at.z },
        { x: at.x - AX, z: at.z },
        { x: at.x, z: at.z + SZ },
        { x: at.x, z: at.z - SZ },
    ];
    return closest(options, player, from);
}

function closest(points: { x: number; z: number }[], to: { x: number; z: number }, avoid?: { x: number; z: number }) {
    let best = points[0];
    let bestScore = Infinity;
    for (const point of points) {
        const back = avoid && point.x === avoid.x && point.z === avoid.z ? 40 : 0;
        const score = Math.hypot(point.x - to.x, point.z - to.z) + back;
        if (score < bestScore) {
            best = point;
            bestScore = score;
        }
    }
    return best;
}
