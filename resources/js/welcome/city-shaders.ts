// World space: x crosses the avenues, y is up, and z follows the avenues.
// Geometry is positioned relative to an origin near the camera (camX, camZ), so the city can scroll forever
// both ways: the 1 km of it around the origin is drawn.

const common = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

uniform float time;
uniform float aspect;
uniform float camX;
uniform float camBlockX; // floor(camX / AX)
uniform float camOffsetX;
uniform float camZ;
uniform float camBlock; // floor(camZ / SZ)
uniform float camOffset;
// The camera: where it is, from the origin at CAMERA_Y, and which way it looks.
uniform vec3 eye;
uniform float yaw;
uniform float pitch;

const float AX = 120.0; // avenue to avenue
const float AW = 20.0; // avenue width
const float SZ = 50.0; // street to street
const float SW = 12.0; // street width
const float LW = 25.0; // lot width: (AX - AW) / 4
const float LD = 19.0; // lot depth: (SZ - SW) / 2
const int COLUMNS = 32; // 8 blocks of 4 lots across
const float BLOCKS_X = 8.0;


const float CAMERA_Y = 210.0;
const float FOCAL = 1.85;
const float NEAR = 1.0;
const float FAR = 1400.0;
const float FOG_DENSITY = 0.00072;

const vec3 SKY = vec3(0.52, 0.68, 0.78);
const vec3 HAZE = vec3(0.76, 0.81, 0.81);
const vec3 SUN = vec3(-0.49, 0.78, -0.39);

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

// From an offset to the origin to view space: x right, y up, z forward.
vec3 toView(vec3 offset) {
    offset -= eye;
    float a = yaw;
    float p = pitch;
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
    float zone; // 0 masonry row buildings, 1 mid-rise, 2 towers, 3 park
    float seed;
};

Building building(int instance) {
    int column = instance % COLUMNS;
    int row = instance / COLUMNS;
    float blockX = float(column / 4) - BLOCKS_X * 0.5;
    float lotX = float(column % 4);
    float blockZ = float(row / 2) - 1.0; // one block behind the camera
    float lotZ = float(row % 2);
    float worldBlockX = camBlockX + blockX;
    float worldBlock = camBlock + blockZ;
    vec2 id = vec2(worldBlockX * 4.0 + lotX, worldBlock * 2.0 + lotZ);

    float r1 = hash(id);
    float r2 = hash(id + 17.3);
    float r3 = hash(id + 41.9);
    float r4 = hash(id + 73.1);

    Building b;
    b.center = vec2(
        blockX * AX + AW * 0.5 + (lotX + 0.5) * LW - camOffsetX,
        blockZ * SZ + SW * 0.5 + (lotZ + 0.5) * LD - camOffset
    );

    float district = noise(vec2(worldBlock * 0.11, worldBlockX * 0.62) + vec2(3.0, 7.0));
    bool mainAvenue = abs(worldBlockX * AX + AW * 0.5 + (lotX + 0.5) * LW) < 70.0;
    b.zone = district + r3 * 0.32 > 0.57 ? 2.0 : (r2 > 0.28 ? 1.0 : 0.0);
    if (r3 < 0.075) b.zone = 3.0;

    b.center += vec2(r4 - 0.5, r2 - 0.5) * 2.0;
    float height = 13.0 + r2 * 13.0;
    b.size = vec2(19.0 + r1 * 4.0, 14.0 + r4 * 3.0);
    if (b.zone == 1.0) {
        height = 25.0 + pow(r2, 1.4) * 58.0;
    } else if (b.zone == 2.0) {
        height = 62.0 + pow(r2, 1.65) * 138.0;
        if (r4 > 0.84) height += 90.0 + 100.0 * r1;
        if (mainAvenue) height = min(height, 118.0 + 48.0 * r1);
        b.size = vec2(17.0 + r1 * 6.0, 13.0 + r4 * 4.0);
    } else if (b.zone == 3.0) {
        height = 0.0;
    }

    b.height = height;
    b.seed = hash(id + 5.7);
    b.base = b.zone == 2.0 ? height * mix(0.52, 0.91, r4) : height;
    return b;
}
`;

const vertex = (body: string) => `${common}\n${body}`;
const fragment = (body: string) => `${common}\nout vec4 outColor;\n${body}`;

// Sky gradient behind the city.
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
    float p = pitch;
    float up = ray.y * cos(p) - ray.z * sin(p);

    vec3 color = mix(HAZE, SKY, smoothstep(-0.05, 0.32, up));
    outColor = vec4(color, 1.0);
}
`),
};

// Ground: asphalt, sidewalks, lane markings, and lit intersections.
export const ground = {
    vertex: vertex(/* glsl */ `
out vec2 position;

void main() {
    vec2 corners[6] = vec2[6](
        vec2(-1.0, 0.0), vec2(1.0, 0.0), vec2(-1.0, 1.0),
        vec2(-1.0, 1.0), vec2(1.0, 0.0), vec2(1.0, 1.0)
    );
    vec2 c = corners[gl_VertexID];
    position = vec2(c.x * 480.0, mix(-80.0, 1000.0, c.y));
    gl_Position = project(toView(vec3(position.x, -CAMERA_Y, position.y)));
}
`),
    fragment: fragment(/* glsl */ `
in vec2 position;

float line(float offset, float width) {
    return 1.0 - smoothstep(width, width + max(fwidth(offset), 0.02), abs(offset));
}

void main() {
    float x = position.x + camOffsetX; // relative to an avenue, and
    float z = position.y + camOffset; // to a street, so the grid stays exact

    float avenue = x - round(x / AX) * AX;
    float street = z - round(z / SZ) * SZ;
    float onAvenue = 1.0 - smoothstep(AW * 0.5 - 1.0, AW * 0.5, abs(avenue));
    float onStreet = 1.0 - smoothstep(SW * 0.5 - 1.0, SW * 0.5, abs(street));

    float road = max(onAvenue, onStreet);
    float verge = max(line(abs(avenue) - 11.1, 1.2), line(abs(street) - 7.1, 1.2));
    vec3 lawn = mix(vec3(0.26, 0.39, 0.22), vec3(0.43, 0.51, 0.31), noise(position * 0.09 + vec2(camOffsetX * 0.09, camOffset)));
    vec2 lot = vec2((camBlockX + floor((x - AW * 0.5) / AX)) * 4.0 + floor((mod(x - AW * 0.5, AX)) / LW),
        (camBlock + floor((z - SW * 0.5) / SZ)) * 2.0 + floor(mod(z - SW * 0.5, SZ) / LD));
    vec3 pavement = vec3(0.46, 0.45, 0.43) + vec3(0.09) * hash(lot + 8.7);
    vec3 lotColor = mix(hash(lot + 41.9) < 0.075 ? lawn : pavement, vec3(0.61, 0.60, 0.57), verge);
    vec3 color = mix(lotColor, vec3(0.23, 0.24, 0.25), road);
    float avenueDashes = line(avenue, 0.12) * step(0.55, fract(z / 5.0)) * (1.0 - onStreet);
    float streetDashes = line(street, 0.12) * step(0.55, fract(x / 5.0)) * (1.0 - onAvenue);
    color += vec3(0.28, 0.26, 0.22) * max(avenueDashes, streetDashes);
    color += vec3(0.16, 0.15, 0.13) * (
        line(abs(avenue) - 9.2, 0.15) * (1.0 - onStreet)
        + line(abs(street) - 5.3, 0.15) * (1.0 - onAvenue)
    );
    float crossing = line(abs(street) - 7.0, 0.85) * step(0.48, fract(avenue / 1.35));
    color += vec3(0.22) * crossing * onAvenue;

    outColor = vec4(fogged(color, length(position - eye.xz), 0.0), 1.0);
}
`),
};

const boxGeometry = /* glsl */ `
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

vec3 boxVertex(int side) {
    vec2 uv = QUAD[gl_VertexID % 6];
    return NORMALS[side] * 0.5 + (uv.x - 0.5) * TANGENTS[side] + (uv.y - 0.5) * BITANGENTS[side];
}
`;

// Buildings have a main volume, optional upper floor or roof, and rooftop equipment.
export const buildings = {
    vertex: vertex(`${boxGeometry}

out vec2 face; // across the face and up it, in meters
out vec3 normal;
out vec3 offset; // from the camera
flat out float seed;
flat out float part;
flat out float zone;

void main() {
    Building b = building(gl_InstanceID);
    int box = gl_VertexID / 36;
    int side = (gl_VertexID % 36) / 6;

    vec3 size = vec3(b.size.x, b.base, b.size.y);
    float bottom = 0.0;
    if (box == 1) {
        float setback = mix(0.59, 0.90, b.seed);
        size = vec3(b.size.x * setback, b.height - b.base, b.size.y * setback);
        bottom = b.base;
    } else if (box == 2) {
        float crown = b.height > 125.0 ? min(b.height * 0.13, 26.0) : min(2.4, b.height * 0.1);
        float width = b.height > 125.0 && b.seed > 0.74 ? 0.09 : 0.36;
        size = vec3(b.size.x * width, crown, b.size.y * width);
        bottom = b.height;
    }

    vec3 n = NORMALS[side];
    vec3 unit = boxVertex(side);
    vec3 local = vec3(unit.x * size.x, (unit.y + 0.5) * size.y + bottom, unit.z * size.z);
    offset = vec3(b.center.x + local.x, local.y - CAMERA_Y, b.center.y + local.z);

    face = vec2(dot(local, TANGENTS[side]) + 50.0, local.y);
    normal = n;
    seed = b.seed;
    part = float(box);
    zone = b.zone;
    gl_Position = size.y <= 0.01 ? vec4(0.0, 0.0, 2.0, 1.0) : project(toView(offset));
}
`),
    fragment: fragment(/* glsl */ `
in vec2 face;
in vec3 normal;
in vec3 offset;
flat in float seed;
flat in float part;
flat in float zone;

void main() {
    float height = offset.y + CAMERA_Y;
    float wall = 1.0 - abs(normal.y);
    float glazed = step(0.44, seed) * step(1.5, zone);
    vec2 cell = face / vec2(mix(2.75, 1.70, glazed), 3.25);
    vec2 bay = abs(fract(cell) - 0.5);
    vec2 edge = 1.0 - smoothstep(vec2(mix(0.24, 0.43, glazed), mix(0.32, 0.40, glazed)),
        vec2(mix(0.31, 0.47, glazed), mix(0.39, 0.46, glazed)) + fwidth(cell), bay);
    float detail = 1.0 - smoothstep(0.22, 0.70, max(fwidth(cell.x), fwidth(cell.y)));
    float windows = mix(mix(0.27, 0.64, glazed), edge.x * edge.y, detail) * wall;
    float glassVariation = mix(0.5, hash(floor(cell) + seed * 67.0), detail);
    float reflectedSky = 0.45 + 0.55 * smoothstep(12.0, 160.0, height);

    vec3 brick = mix(vec3(0.46, 0.32, 0.27), vec3(0.69, 0.65, 0.55), seed);
    vec3 glass = mix(vec3(0.19, 0.25, 0.29), vec3(0.42, 0.53, 0.60), reflectedSky);
    vec3 color = mix(brick, vec3(0.37, 0.43, 0.46), glazed);
    color = mix(color, glass * (0.77 + glassVariation * 0.39), windows);
    float cornice = 1.0 - smoothstep(0.055, 0.085 + fwidth(cell.y), bay.y);
    color += vec3(0.09) * cornice * wall * (1.0 - glazed) * detail;
    color = mix(color, vec3(0.39, 0.39, 0.37) + vec3(0.13) * seed, max(normal.y, 0.0));
    color = mix(color, vec3(0.49, 0.48, 0.44), step(1.5, part) * 0.55);
    color *= 0.64 + 0.36 * max(dot(normal, SUN), 0.0);
    color *= mix(0.70, 1.0, smoothstep(0.0, 27.0, height));

    outColor = vec4(fogged(color, length(offset - eye), height), 1.0);
}
`),
};

// Two tapered boxes make each car, with lamp pairs drawn on the bumpers. Where each car is comes from
// traffic.ts, in a texture: row 0 holds x and z from the origin, heading, and 1 if it's out; row 1 its paint and
// what it is: 0 traffic, 1 the red car, 2 police, 3 a wreck.
export const cars = {
    vertex: vertex(`${boxGeometry}
uniform highp sampler2D traffic;
out vec3 local;
out vec3 offset;
flat out vec3 normal;
flat out float cabin;
flat out float paint;
flat out int kind;

void main() {
    vec4 place = texelFetch(traffic, ivec2(gl_InstanceID, 0), 0);
    vec4 looks = texelFetch(traffic, ivec2(gl_InstanceID, 1), 0);
    vec2 center = place.xy;
    vec2 forward = vec2(sin(place.z), cos(place.z));
    paint = looks.x;
    kind = int(looks.y + 0.5);

    int side = (gl_VertexID % 36) / 6;
    cabin = float(gl_VertexID / 36);
    normal = NORMALS[side];
    local = boxVertex(side);

    vec3 size = mix(vec3(2.2, 0.88, 5.0), vec3(1.94, 0.68, 2.95), cabin);
    vec3 point = local * size;
    point.xz *= 1.0 - cabin * (local.y + 0.5) * 0.24;
    point.y += mix(0.64, 1.42, cabin);
    vec2 right = vec2(forward.y, -forward.x);
    vec2 groundPosition = center + right * point.x + forward * point.z;
    offset = vec3(groundPosition.x, point.y - CAMERA_Y, groundPosition.y);
    gl_Position = place.w < 0.5 ? vec4(0.0, 0.0, 2.0, 1.0) : project(toView(offset));
}
`),
    fragment: fragment(/* glsl */ `
// How much the traffic stands out: 0 over the city, 1 down in the chase.
uniform float highlight;
in vec3 local;
in vec3 offset;
flat in vec3 normal;
flat in float cabin;
flat in float paint;
flat in int kind;

void main() {
    vec3 color = mix(vec3(0.12, 0.42, 0.61), vec3(0.85, 0.23, 0.11), smoothstep(0.32, 0.74, paint));
    color = mix(color, vec3(0.65, 0.71, 0.78), step(0.75, paint));
    if (kind == 2) color = vec3(0.92);
    if (kind == 3) color *= 0.4;
    color *= 0.60 + 0.40 * max(normal.y, 0.0);

    bool roof = cabin > 0.5 && normal.y > 0.5;
    if (cabin > 0.5 && abs(normal.y) < 0.5) {
        color = vec3(0.075, 0.16, 0.23) + vec3(0.18, 0.29, 0.35) * (local.y + 0.5);
    }
    if (cabin < 0.5 && abs(normal.z) > 0.5 && kind != 3) {
        vec2 lamp = abs(vec2(abs(local.x) - 0.32, local.y - 0.10));
        vec2 edge = 1.0 - smoothstep(vec2(0.10, 0.15), vec2(0.15, 0.23), lamp);
        vec3 emissive = normal.z > 0.0 ? vec3(1.35, 1.54, 1.68) : vec3(1.65, 0.10, 0.07);
        color += emissive * edge.x * edge.y;
    }

    // Alpha marks the cars, so the sketch pass can colour them (see marker() there): traffic amber, the red
    // car red, and the police blue, with a light bar flashing red and blue.
    float mark = 0.25 * highlight;
    if (kind == 1) mark = 1.0;
    if (kind == 2) {
        mark = 0.5;
        if (roof) mark = local.x * sign(sin(time * 14.0)) > 0.0 ? 1.0 : 0.75;
    }
    outColor = vec4(fogged(color, length(offset - eye), offset.y + CAMERA_Y), 1.0 - mark);
}
`),
};

// Each park lot has two trees made from a trunk and a tapered canopy.
export const trees = {
    vertex: vertex(`${boxGeometry}
out vec3 offset;
flat out vec3 normal;
flat out float canopy;
flat out float seed;

void main() {
    Building b = building(gl_InstanceID / 2);
    int tree = gl_InstanceID % 2;
    int side = (gl_VertexID % 36) / 6;
    canopy = float(gl_VertexID / 36);
    seed = hash(vec2(b.seed * 100.0, float(tree)));
    normal = NORMALS[side];
    vec3 unit = boxVertex(side);
    float scale = 0.77 + seed * 0.42;
    vec3 point = unit * mix(vec3(0.54, 2.9, 0.54), vec3(5.2, 4.2, 5.2), canopy);
    point.xz *= mix(1.0, 1.0 - (unit.y + 0.5) * 0.70, canopy);
    point.y += mix(1.45, 4.15, canopy);
    vec2 position = b.center + vec2(float(tree) - 0.5, float(tree) - 0.5) * vec2(12.0, 8.7);
    offset = vec3(position.x + point.x * scale, point.y * scale - CAMERA_Y, position.y + point.z * scale);
    gl_Position = b.zone == 3.0 ? project(toView(offset)) : vec4(0.0, 0.0, 2.0, 1.0);
}
`),
    fragment: fragment(/* glsl */ `
in vec3 offset;
flat in vec3 normal;
flat in float canopy;
flat in float seed;

void main() {
    vec3 leaf = mix(vec3(0.24, 0.42, 0.24), vec3(0.42, 0.55, 0.27), seed);
    vec3 color = mix(vec3(0.39, 0.32, 0.25), leaf, canopy);
    color *= 0.72 + 0.28 * max(dot(normal, SUN), 0.0);
    outColor = vec4(fogged(color, length(offset - eye), offset.y + CAMERA_Y), 1.0);
}
`),
};

// The ink-sketch look, applied to the finished frame: white paper, wobbly ink outlines from a Sobel filter,
// and pencil hatching that crosses over itself as the tone gets darker. Lines are measured in CSS pixels so
// the strokes look the same on every screen. It runs on the GPU instead of as a CSS/SVG filter on the
// canvas, which browsers (Firefox above all) redo on the CPU for every frame. For the same reason the
// page's glass panels are frosted here, not with backdrop-filter: inside each one the city is drawn from a
// small mip level of the scene, as soft shapes under frosted glass.
export const pencil = {
    vertex: /* glsl */ `#version 300 es
void main() {
    vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
    gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}
`,
    fragment: /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D scene;
uniform float pixelRatio;
uniform float time;
// The glass panels, in canvas pixels from the bottom left: x, y, width, height, and corner radius.
uniform vec4 glass[4];
uniform float glassRadius[4];
uniform int glassCount;
out vec4 outColor;

const vec3 PAPER = vec3(0.965, 0.96, 0.945);
const vec3 INK = vec3(0.07, 0.07, 0.08);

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

float luma(vec2 p) {
    ivec2 last = textureSize(scene, 0) - 1;
    vec3 c = texelFetch(scene, clamp(ivec2(p), ivec2(0), last), 0).rgb;
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// One set of parallel strokes at the given angle, spacing and width (CSS pixels). The strokes waver and
// break up along their length, like lines drawn by hand.
float hatch(vec2 q, float angle, float spacing, float width) {
    vec2 across = vec2(cos(angle), sin(angle));
    vec2 along = vec2(-across.y, across.x);
    float t = dot(q, across) / spacing + (noise(q * 0.045) - 0.5) * 0.6;
    float stroke = floor(t);
    float d = abs(fract(t) - 0.5) * spacing;
    float line = 1.0 - smoothstep(width * 0.5, width * 0.5 + 0.9, d);
    float gaps = smoothstep(0.18, 0.4, noise(vec2(dot(q, along) * 0.05, stroke * 7.13)));
    return line * gaps;
}

// How strongly a car marked this pixel (see the cars' fragment shader), from its alpha.
float carMark(vec2 p) {
    ivec2 last = textureSize(scene, 0) - 1;
    return 1.0 - texelFetch(scene, clamp(ivec2(p), ivec2(0), last), 0).a;
}

// The colour each car mark stands for: traffic at 0.25, police at 0.5, their light bar at 0.75 and 1, and the
// red car at 1.
vec3 marker(float code) {
    const vec3 AMBER = vec3(1.0, 0.74, 0.16);
    const vec3 BLUE = vec3(0.36, 0.56, 1.0);
    const vec3 LIGHT = vec3(0.12, 0.4, 1.0);
    const vec3 RED = vec3(1.0, 0.24, 0.06);
    if (code < 0.25) return mix(vec3(1.0), AMBER, code / 0.25);
    if (code < 0.5) return mix(AMBER, BLUE, (code - 0.25) / 0.25);
    if (code < 0.75) return mix(BLUE, LIGHT, (code - 0.5) / 0.25);
    return mix(LIGHT, RED, (code - 0.75) / 0.25);
}

float roundedBox(vec2 p, vec4 box, float radius) {
    vec2 half_ = box.zw * 0.5;
    radius = min(radius, min(half_.x, half_.y));
    vec2 d = abs(p - box.xy - half_) - half_ + radius;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - radius;
}

// The city seen through frosted glass: a blurred scene, in soft graphite tones.
vec3 frosted(vec2 p) {
    vec2 size = vec2(textureSize(scene, 0));
    float lod = log2(14.0 * pixelRatio);
    float r = 6.0 * pixelRatio;
    vec3 c = textureLod(scene, p / size, lod).rgb * 0.4;
    c += textureLod(scene, (p + vec2(r, r)) / size, lod).rgb * 0.15;
    c += textureLod(scene, (p + vec2(-r, r)) / size, lod).rgb * 0.15;
    c += textureLod(scene, (p + vec2(r, -r)) / size, lod).rgb * 0.15;
    c += textureLod(scene, (p + vec2(-r, -r)) / size, lod).rgb * 0.15;
    float tone = smoothstep(0.1, 0.75, dot(c, vec3(0.2126, 0.7152, 0.0722)));
    return mix(PAPER, INK, (1.0 - tone) * 0.8);
}

void main() {
    vec2 p = gl_FragCoord.xy;
    vec2 q = p / pixelRatio;

    // The outlines boil a little, a few times a second, like an animated sketch.
    float boil = floor(time * 5.0);
    vec2 wobble = (vec2(noise(q * 0.06 + boil * 3.1), noise(q * 0.06 - boil * 1.7)) - 0.5) * 2.4 * pixelRatio;
    vec2 e = p + wobble;
    float o = pixelRatio;
    float tl = luma(e + vec2(-o, o)), t = luma(e + vec2(0.0, o)), tr = luma(e + vec2(o, o));
    float l = luma(e + vec2(-o, 0.0)), r = luma(e + vec2(o, 0.0));
    float bl = luma(e + vec2(-o, -o)), b = luma(e + vec2(0.0, -o)), br = luma(e + vec2(o, -o));
    float gx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
    float gy = (tl + 2.0 * t + tr) - (bl + 2.0 * b + br);
    float edge = smoothstep(0.16, 0.42, length(vec2(gx, gy)));
    edge *= 0.6 + 0.4 * noise(q * 0.2 + boil);

    // Tone: 1 is bare paper, 0 the darkest shadow. Only the darker half of the scene gets strokes.
    float tone = smoothstep(0.1, 0.75, luma(p));
    float shade = 0.0;
    shade = max(shade, hatch(q, 0.785, 7.0, mix(1.1, 0.5, tone)) * (1.0 - smoothstep(0.45, 0.6, tone)));
    shade = max(shade, hatch(q, -0.785, 7.0, 0.8) * (1.0 - smoothstep(0.22, 0.36, tone)));
    shade = max(shade, hatch(q, 0.2, 4.5, 0.9) * (1.0 - smoothstep(0.06, 0.16, tone)));
    shade *= 0.6;

    // Paper grain.
    float grain = noise(q * 0.75) * 0.67 + noise(q * 1.5 + 17.0) * 0.33;

    // Cars are coloured in rather than hatched.
    float mark = carMark(p);
    float ink = max(edge, shade * (1.0 - 0.7 * smoothstep(0.02, 0.2, mark)));
    vec3 color = mix(PAPER, INK, ink);
    color *= 1.0 - 0.06 * grain;

    // The cars are coloured in, like the logo is: paper takes the colour, the ink stays ink. The code comes
    // from the strongest mark around, so antialiased edges keep their car's colour instead of a neighbour's.
    float code = max(max(mark, max(carMark(p + vec2(1.0, 0.0)), carMark(p - vec2(1.0, 0.0)))),
        max(carMark(p + vec2(0.0, 1.0)), carMark(p - vec2(0.0, 1.0))));
    if (code > 0.01) color *= mix(vec3(1.0), marker(code), clamp(mark / code, 0.0, 1.0));

    float pane = 0.0;
    for (int i = 0; i < 4; i++) {
        if (i >= glassCount) break;
        pane = max(pane, 1.0 - smoothstep(-0.75, 0.75, roundedBox(p, glass[i], glassRadius[i])));
    }
    if (pane > 0.0) color = mix(color, frosted(p) * (1.0 - 0.04 * grain), pane);

    outColor = vec4(color, 1.0);
}
`,
};

export const COUNTS = {
    buildings: 32 * 40,
    buildingVertices: 3 * 36,
    cars: 324 + 120 + 1 + 3, // traffic, the red car, the police
    carVertices: 2 * 36,
    trees: 32 * 40 * 2,
    treeVertices: 2 * 36,
};
