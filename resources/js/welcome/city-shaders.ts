// GLSL ES 3.0 (WebGL2) for the night city: a Manhattan-like grid of long avenues running away from
// the camera and short cross streets, towers with setbacks and spires, lit windows, and traffic.
// Four programs share the common part: the sky, the ground, the buildings, and the lights.
//
// World space: x across the avenues, y up, z along them. The camera rides above the avenue at x = 0,
// moving toward +z. Positions are built relative to the camera (camBlock and camOffset come from
// JavaScript in double precision), so the city stays exact however long the page is open.

const common = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

uniform vec2 resolution;
uniform float time;
uniform float intro;
uniform float aspect;
uniform float pixelRatio;
uniform float camZ;
uniform float camBlock;
uniform float camOffset;
uniform vec2 pointer;

const float AX = 120.0; // avenue to avenue
const float AW = 20.0; // avenue width
const float SZ = 50.0; // street to street
const float SW = 12.0; // street width
const float LW = 25.0; // lot width: (AX - AW) / 4
const float LD = 19.0; // lot depth: (SZ - SW) / 2
const int COLUMNS = 32; // 8 blocks of 4 lots across
const float BLOCKS_X = 8.0;

const int CARS_PER_LANE = 36;
const int AVENUE_CARS = 648; // 9 avenues * 2 directions * CARS_PER_LANE
const int CARS_PER_STREET = 6;
const int STREET_CARS = 120; // 20 streets * CARS_PER_STREET
const float CAR_LOOP = 1000.0;

const float CAMERA_Y = 150.0;
const float PITCH = 0.36;
const float FOCAL = 1.8;
const float NEAR = 1.0;
const float FAR = 1400.0;
const float FOG_DENSITY = 0.0024;

const vec3 SKY = vec3(0.043, 0.043, 0.039); // the page's #0b0b0a
const vec3 HAZE = vec3(0.085, 0.032, 0.022);
const vec3 EMBER = vec3(0.961, 0.188, 0.012);

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
    );
}

float pitch() {
    return PITCH + pointer.y * 0.05;
}

// From an offset to the camera to view space: x right, y up, z forward.
vec3 toView(vec3 offset) {
    float a = pointer.x * 0.12;
    float p = pitch();
    vec3 turned = vec3(offset.x * cos(a) - offset.z * sin(a), offset.y, offset.x * sin(a) + offset.z * cos(a));
    return vec3(turned.x, turned.y * cos(p) + turned.z * sin(p), turned.z * cos(p) - turned.y * sin(p));
}

vec4 project(vec3 v) {
    float depth = (v.z - NEAR) * FAR / (FAR - NEAR);
    return vec4(v.x * FOCAL / aspect, v.y * FOCAL, 2.0 * depth - v.z, v.z);
}

vec3 fogged(vec3 color, float distance, float height) {
    float amount = (1.0 - exp(-distance * FOG_DENSITY)) * (0.75 + 0.35 * exp(-height / 80.0));
    return mix(color, HAZE, clamp(amount, 0.0, 1.0));
}

struct Building {
    vec2 center; // x, and z relative to the camera
    vec2 size;
    float height;
    float base; // height of the lower block; the crown sits above it
    float spire;
    float seed;
};

Building building(int instance) {
    int column = instance % COLUMNS;
    int row = instance / COLUMNS;
    float blockX = float(column / 4) - BLOCKS_X * 0.5;
    float lotX = float(column % 4);
    float blockZ = float(row / 2) - 1.0; // one block behind the camera
    float lotZ = float(row % 2);
    float worldBlock = camBlock + blockZ;
    vec2 id = vec2(blockX * 4.0 + lotX, worldBlock * 2.0 + lotZ);

    float r1 = hash(id);
    float r2 = hash(id + 17.3);
    float r3 = hash(id + 41.9);
    float r4 = hash(id + 73.1);

    Building b;
    b.center = vec2(
        blockX * AX + AW * 0.5 + (lotX + 0.5) * LW,
        blockZ * SZ + SW * 0.5 + (lotZ + 0.5) * LD - camOffset
    );

    // Neighbourhoods: some stretches of the avenue are midtown, some are low-rise.
    float district = 0.45 + noise(vec2(worldBlock * 0.09, blockX * 0.4)) * 1.1;
    float height = (14.0 + 46.0 * pow(r2, 2.2)) * district;
    if (r3 > 0.94) {
        height = (110.0 + 170.0 * r4) * (0.65 + 0.45 * district);
    }
    if (r4 < 0.04) {
        height = 0.0; // a plaza
    }
    // The camera flies along the middle avenue: the blocks beside it stay below it.
    if (abs(b.center.x) < AX) {
        height = min(height, CAMERA_Y * 0.7);
    }

    float grow = clamp(intro * 1.8 - r1 * 0.8, 0.0, 1.0);
    grow = 1.0 - pow(1.0 - grow, 3.0);
    height *= grow;

    b.size = vec2(LW, LD) - (1.0 + r1 * 2.5) * 2.0;
    b.height = height;
    b.base = height > 70.0 ? height * 0.62 : height;
    b.spire = height > 170.0 ? 28.0 * grow : 0.0;
    b.seed = hash(id + 5.7);
    return b;
}
`;

const vertex = (body: string) => `${common}\n${body}`;
const fragment = (body: string) => `${common}\nout vec4 outColor;\n${body}`;

// Sky: a fullscreen triangle behind everything, dark above and ember haze at the horizon.
export const sky = {
    vertex: vertex(/* glsl */ `
out vec2 ndc;

void main() {
    vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
    ndc = corners[gl_VertexID];
    gl_Position = vec4(ndc, 0.0, 1.0);
}
`),
    fragment: fragment(/* glsl */ `
in vec2 ndc;

void main() {
    // Back from screen to world: the height of the view ray.
    vec3 ray = normalize(vec3(ndc.x * aspect / FOCAL, ndc.y / FOCAL, 1.0));
    float p = pitch();
    float up = ray.y * cos(p) - ray.z * sin(p);

    vec3 color = mix(HAZE, SKY, smoothstep(-0.05, 0.32, up));
    color += EMBER * 0.07 * exp(-max(up, 0.0) * 22.0);
    outColor = vec4(color, 1.0);
}
`),
};

// Ground: asphalt with the long-exposure trails of traffic along the avenues and streets.
export const ground = {
    vertex: vertex(/* glsl */ `
out vec2 position;

void main() {
    vec2 corners[6] = vec2[6](
        vec2(-1.0, 0.0), vec2(1.0, 0.0), vec2(-1.0, 1.0),
        vec2(-1.0, 1.0), vec2(1.0, 0.0), vec2(1.0, 1.0)
    );
    vec2 c = corners[gl_VertexID];
    position = vec2(c.x * 600.0, mix(-80.0, 1100.0, c.y));
    gl_Position = project(toView(vec3(position.x, -CAMERA_Y, position.y)));
}
`),
    fragment: fragment(/* glsl */ `
in vec2 position;

float trail(float offset, float width) {
    return exp(-offset * offset / (width * width));
}

void main() {
    float x = position.x;
    float z = position.y + camOffset; // relative to a street, so the street grid stays exact
    float worldZ = z + camBlock * SZ;

    float avenue = x - round(x / AX) * AX;
    float street = z - round(z / SZ) * SZ;
    float onAvenue = 1.0 - smoothstep(AW * 0.5 - 1.0, AW * 0.5, abs(avenue));
    float onStreet = 1.0 - smoothstep(SW * 0.5 - 1.0, SW * 0.5, abs(street));

    vec3 color = vec3(0.018, 0.018, 0.02) + vec3(0.012) * max(onAvenue, onStreet);

    // Traffic flows in pulses along each lane.
    float away = 0.55 + 0.45 * sin(worldZ * 0.045 - time * 0.9 + round(x / AX) * 2.1);
    float toward = 0.55 + 0.45 * sin(worldZ * 0.05 + time * 1.1 + round(x / AX) * 1.3);
    color += vec3(1.0, 0.1, 0.03) * 0.22 * trail(avenue - 4.5, 1.6) * away * onAvenue;
    color += vec3(1.0, 0.8, 0.55) * 0.16 * trail(avenue + 4.5, 1.6) * toward * onAvenue;
    color += vec3(1.0, 0.45, 0.15) * 0.08 * trail(street, 1.8) * onStreet;

    // Street lamps light the crossings.
    float crossing = length(vec2(avenue, street));
    color += vec3(1.0, 0.55, 0.25) * 0.12 * exp(-crossing * crossing / 90.0);

    outColor = vec4(fogged(color, length(position), 0.0), 1.0);
}
`),
};

// Buildings: three boxes each (the block, a setback crown, a spire), 36 vertices a box.
export const buildings = {
    vertex: vertex(/* glsl */ `
out vec2 face; // across the face and up it, in meters
out vec3 normal;
out vec3 offset; // from the camera
flat out float seed;
flat out float part; // 0 block, 1 crown, 2 spire
flat out float top; // roof height of this box

const vec2 QUAD[6] = vec2[6](
    vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(1.0, 1.0),
    vec2(0.0, 0.0), vec2(1.0, 1.0), vec2(0.0, 1.0)
);
const vec3 NORMALS[6] = vec3[6](
    vec3(1.0, 0.0, 0.0), vec3(-1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0),
    vec3(0.0, 0.0, -1.0), vec3(0.0, 1.0, 0.0), vec3(0.0, -1.0, 0.0)
);
const vec3 TANGENTS[6] = vec3[6](
    vec3(0.0, 0.0, 1.0), vec3(0.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0),
    vec3(1.0, 0.0, 0.0), vec3(1.0, 0.0, 0.0), vec3(1.0, 0.0, 0.0)
);
const vec3 BITANGENTS[6] = vec3[6](
    vec3(0.0, 1.0, 0.0), vec3(0.0, 1.0, 0.0), vec3(0.0, 1.0, 0.0),
    vec3(0.0, 1.0, 0.0), vec3(0.0, 0.0, 1.0), vec3(0.0, 0.0, 1.0)
);

void main() {
    Building b = building(gl_InstanceID);
    int box = gl_VertexID / 36;
    int side = (gl_VertexID % 36) / 6;

    vec3 size = vec3(b.size.x, b.base, b.size.y);
    float bottom = 0.0;
    if (box == 1) {
        size = vec3(b.size.x * 0.68, b.height - b.base, b.size.y * 0.68);
        bottom = b.base;
    } else if (box == 2) {
        size = vec3(1.4, b.spire, 1.4);
        bottom = b.height;
    }

    vec2 uv = QUAD[gl_VertexID % 6];
    vec3 n = NORMALS[side];
    vec3 unit = n * 0.5 + (uv.x - 0.5) * TANGENTS[side] + (uv.y - 0.5) * BITANGENTS[side];
    vec3 local = vec3(unit.x * size.x, (unit.y + 0.5) * size.y + bottom, unit.z * size.z);
    offset = vec3(b.center.x + local.x, local.y - CAMERA_Y, b.center.y + local.z);

    face = vec2(dot(local, TANGENTS[side]) + 50.0, local.y);
    normal = n;
    seed = b.seed;
    part = float(box);
    top = bottom + size.y;
    gl_Position = size.y <= 0.01 ? vec4(0.0, 0.0, 2.0, 1.0) : project(toView(offset));
}
`),
    fragment: fragment(/* glsl */ `
in vec2 face;
in vec3 normal;
in vec3 offset;
flat in float seed;
flat in float part;
flat in float top;

void main() {
    float height = offset.y + CAMERA_Y;

    // Windows: a grid of floors and bays. Far away, where a window is smaller than a pixel, the
    // grid fades to its average glow instead of shimmering.
    vec2 cell = vec2(face.x / 3.0, face.y / 3.6);
    vec2 id = floor(cell);
    vec2 f = fract(cell);
    vec2 fw = max(fwidth(cell), vec2(1e-4));
    float across = smoothstep(0.18 - fw.x, 0.18 + fw.x, f.x) * (1.0 - smoothstep(0.82 - fw.x, 0.82 + fw.x, f.x));
    float up = smoothstep(0.28 - fw.y, 0.28 + fw.y, f.y) * (1.0 - smoothstep(0.82 - fw.y, 0.82 + fw.y, f.y));

    float density = 0.12 + seed * 0.26;
    float lit = step(hash(id + seed * 91.0), density);
    float cool = step(0.86, hash(id.yx + seed * 13.0));
    vec3 warmth = mix(vec3(1.0, 0.62, 0.3), vec3(0.55, 0.65, 0.8), cool);
    float detail = clamp(max(fw.x, fw.y) * 1.5 - 0.3, 0.0, 1.0);
    float windows = mix(across * up * lit, density * 0.36, detail);

    float wall = 1.0 - abs(normal.y);
    vec3 color = vec3(0.03, 0.032, 0.042);
    color *= 0.7 + 0.3 * abs(normal.x); // the two façade directions differ a little
    color += vec3(0.3, 0.09, 0.03) * 0.25 * exp(-height / 14.0) * wall; // street glow on the lower floors
    color += warmth * windows * 0.75 * wall * (part > 1.5 ? 0.0 : 1.0);

    // Floodlit crowns on the towers.
    float crown = smoothstep(top - 5.0, top, height) * wall * step(0.5, part) * step(part, 1.5);
    color += EMBER * crown * 0.55;

    outColor = vec4(fogged(color, length(offset), height), 1.0);
}
`),
};

// Lights: cars on the avenues and streets, and the red aviation lights on the towers.
export const lights = {
    vertex: vertex(/* glsl */ `
out vec2 local;
out vec3 color;

void hide() {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    local = vec2(0.0);
    color = vec3(0.0);
}

void main() {
    vec2 corners[6] = vec2[6](
        vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(-1.0, 1.0),
        vec2(-1.0, 1.0), vec2(1.0, -1.0), vec2(1.0, 1.0)
    );
    vec2 corner = corners[gl_VertexID];
    int instance = gl_InstanceID;

    vec3 position;
    vec3 tint;
    vec2 radius = vec2(1.6, 0.9);

    if (instance < AVENUE_CARS) {
        int avenue = instance / (2 * CARS_PER_LANE);
        bool away = (instance / CARS_PER_LANE) % 2 == 0;
        vec2 s = vec2(float(avenue), float(instance % (2 * CARS_PER_LANE)));
        float speed = 9.0 + 7.0 * hash(s);
        float lane = hash(s + 3.1) > 0.5 ? 6.5 : 3.0;
        float start = hash(s + 7.7) * CAR_LOOP;
        float travel = away ? start + speed * time : start - speed * time;
        float z = fract((travel - camZ) / CAR_LOOP) * CAR_LOOP - 60.0;
        float x = (float(avenue) - 4.0) * AX + (away ? lane : -lane);

        position = vec3(x, 0.9 - CAMERA_Y, z);
        tint = away ? vec3(1.0, 0.09, 0.03) * 1.9 : vec3(1.0, 0.86, 0.62) * 1.6;
    } else if (instance < AVENUE_CARS + STREET_CARS) {
        int i = instance - AVENUE_CARS;
        float street = float(i / CARS_PER_STREET);
        vec2 s = vec2(camBlock + street - 1.0, float(i % CARS_PER_STREET));
        bool east = hash(s + 2.2) > 0.5;
        float speed = 7.0 + 6.0 * hash(s);
        float span = BLOCKS_X * AX;
        float travel = hash(s + 9.4) * span + (east ? speed : -speed) * time;
        float x = fract(travel / span) * span - span * 0.5;

        position = vec3(x, 0.9 - CAMERA_Y, (street - 1.0) * SZ - camOffset + (east ? 3.0 : -3.0));
        tint = hash(s + 5.5) > 0.5 ? vec3(1.0, 0.86, 0.62) * 1.4 : vec3(1.0, 0.09, 0.03) * 1.7;
        radius = vec2(1.1, 0.8);
    } else {
        Building b = building(instance - AVENUE_CARS - STREET_CARS);
        if (b.height < 90.0) {
            hide();
            return;
        }
        float blink = pow(0.5 + 0.5 * sin(time * 2.2 + b.seed * 40.0), 6.0);
        position = vec3(b.center.x, b.height + b.spire + 0.8 - CAMERA_Y, b.center.y);
        tint = vec3(1.0, 0.05, 0.02) * (0.3 + 2.2 * blink);
        radius = vec2(1.6);
    }

    vec3 v = toView(position);
    if (v.z < NEAR + 1.0) {
        hide();
        return;
    }

    // Keep every light at least a couple of pixels across. A light grown to stay visible is dimmed
    // by the same amount, so far traffic reads as a soft glow instead of flickering points.
    float pixelsPerMeter = FOCAL * resolution.y * 0.5 / v.z;
    vec2 grown = max(radius, vec2(1.8 * pixelRatio / pixelsPerMeter));
    float dim = (radius.x * radius.y) / (grown.x * grown.y);
    float fade = exp(-v.z * FOG_DENSITY * 0.8) * smoothstep(0.0, 0.6, intro - 0.3);

    gl_Position = project(v + vec3(corner * grown * 2.5, 0.0));
    local = corner * 2.5;
    color = tint * dim * fade;
}
`),
    fragment: fragment(/* glsl */ `
in vec2 local;
in vec3 color;

void main() {
    float d = dot(local, local);
    float glow = exp(-d * 3.0) + exp(-d * 0.45) * 0.18;
    outColor = vec4(color * glow, 0.0);
}
`),
};

export const COUNTS = {
    buildings: 32 * 40,
    buildingVertices: 3 * 36,
    lights: 648 + 120 + 32 * 40,
};
