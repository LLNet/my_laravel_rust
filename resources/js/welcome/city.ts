import { buildings, cars, COUNTS, ground, pencil, sky, trees } from './city-shaders';
import { createRide, type Game, type View } from './drive';

/** What the page controls, kept up to date by it. */
export interface CityControls {
    /** The pointer, from -1 to 1 on each axis. */
    pointer: { x: number; y: number };
    /** Whether the camera chases the red car instead of drifting over the city. */
    playing: boolean;
    /** Driving the red car, from -1 to 1: reverse to forward, and left to right. */
    throttle: number;
    steer: number;
    /** Bumped to start the game over, after the police caught the red car. */
    round: number;
    /** Hears about the game: stars, crashes, and when it's over. */
    onGame?: (game: Game) => void;
}

export type { Game };

const STREET_TO_STREET = 50;
const AVENUE_TO_AVENUE = 120;
const MAX_PIXEL_RATIO = 1.5;
const MAX_GLASS = 4;

type Uniforms = Record<string, number | readonly number[]>;

/**
 * Draws the city into the canvas with WebGL2, which every current browser has (WebGPU is still
 * missing from Firefox and Chrome on Linux). The scene renders into an offscreen multisampled buffer, and a
 * last pass draws it to the canvas as an ink sketch. Throws when WebGL2 isn't there; returns a function that stops
 * drawing and frees the GPU.
 */
export function renderCity(canvas: HTMLCanvasElement, controls: CityControls): () => void {
    // The canvas itself only receives the sketch pass, so it needs neither depth nor antialiasing.
    const gl = canvas.getContext('webgl2', {
        antialias: false,
        depth: false,
        alpha: false,
        powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not available.');

    const programs = [sky, ground, buildings, cars, trees, pencil].map((source) =>
        link(gl, source.vertex, source.fragment),
    );
    const [skyProgram, groundProgram, buildingProgram, carProgram, treeProgram, pencilProgram] = programs;
    const target = offscreen(gl);
    const glass = new Float32Array(MAX_GLASS * 4);
    const glassRadius = new Float32Array(MAX_GLASS);
    const carTexture = createCarTexture(gl);
    let told = '';

    // Every vertex comes from gl_VertexID and gl_InstanceID: no buffers, one empty vertex array.
    const vertexArray = gl.createVertexArray();
    gl.bindVertexArray(vertexArray);
    gl.clearColor(0.965, 0.96, 0.945, 1);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let last = start;
    const ride = createRide();
    let frame = requestAnimationFrame(draw);
    const resizeObserver = reducedMotion ? new ResizeObserver(() => draw(performance.now())) : undefined;
    resizeObserver?.observe(canvas);

    function draw(now: number) {
        if (!reducedMotion) frame = requestAnimationFrame(draw);
        resize();

        // The first frame matches the still image the page shows until the city renders.
        const seconds = reducedMotion ? 0 : Math.max(0, (now - start) / 1000);
        const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
        last = now;

        const view = ride(dt, seconds, controls);
        const { x, z } = view.origin;
        const camBlock = Math.floor(z / STREET_TO_STREET);
        const camBlockX = Math.floor(x / AVENUE_TO_AVENUE);
        const uniforms: Uniforms = {
            time: seconds,
            aspect: canvas.width / canvas.height,
            camX: x,
            camBlockX,
            camOffsetX: x - camBlockX * AVENUE_TO_AVENUE,
            camZ: z,
            camBlock,
            camOffset: z - camBlock * STREET_TO_STREET,
            eye: view.eye,
            yaw: view.yaw,
            pitch: view.pitch,
            highlight: view.highlight,
        };
        carTexture.update(view);

        const game = JSON.stringify(view.game);
        if (game !== told) {
            told = game;
            controls.onGame?.({ ...view.game });
        }

        gl!.bindFramebuffer(gl!.FRAMEBUFFER, target.scene);
        gl!.depthMask(true);
        gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);

        gl!.disable(gl!.DEPTH_TEST);
        gl!.disable(gl!.BLEND);
        use(skyProgram, uniforms);
        gl!.drawArrays(gl!.TRIANGLES, 0, 3);

        gl!.enable(gl!.DEPTH_TEST);
        gl!.depthFunc(gl!.LEQUAL);
        use(groundProgram, uniforms);
        gl!.drawArrays(gl!.TRIANGLES, 0, 6);
        use(buildingProgram, uniforms);
        gl!.drawArraysInstanced(gl!.TRIANGLES, 0, COUNTS.buildingVertices, COUNTS.buildings);

        use(carProgram, uniforms);
        gl!.activeTexture(gl!.TEXTURE1);
        gl!.bindTexture(gl!.TEXTURE_2D, carTexture.texture);
        gl!.uniform1i(gl!.getUniformLocation(carProgram, 'traffic'), 1);
        gl!.activeTexture(gl!.TEXTURE0);
        gl!.drawArraysInstanced(gl!.TRIANGLES, 0, COUNTS.carVertices, COUNTS.cars);

        use(treeProgram, uniforms);
        gl!.drawArraysInstanced(gl!.TRIANGLES, 0, COUNTS.treeVertices, COUNTS.trees);

        target.resolve();

        gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
        gl!.disable(gl!.DEPTH_TEST);
        gl!.bindTexture(gl!.TEXTURE_2D, target.texture);
        gl!.generateMipmap(gl!.TEXTURE_2D);
        const pixelRatio = canvas.width / Math.max(1, canvas.clientWidth);
        use(pencilProgram, { pixelRatio, time: seconds });
        frost(pixelRatio);
        gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }

    function resize() {
        const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
        const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
        const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
        if (canvas.width !== width || canvas.height !== height || !target.sized) {
            canvas.width = width;
            canvas.height = height;
            target.resize(width, height);
        }
        gl!.viewport(0, 0, width, height);
    }

    /** Tells the sketch pass where the page's glass panels (elements marked data-glass) are this frame. */
    function frost(pixelRatio: number) {
        const panes = document.querySelectorAll('[data-glass]');
        const count = Math.min(panes.length, MAX_GLASS);
        for (let i = 0; i < count; i++) {
            const rect = panes[i].getBoundingClientRect();
            glass.set(
                [rect.left, canvas.clientHeight - rect.bottom, rect.width, rect.height].map((v) => v * pixelRatio),
                i * 4,
            );
            glassRadius[i] = parseFloat(getComputedStyle(panes[i]).borderTopLeftRadius) * pixelRatio || 0;
        }
        gl!.uniform4fv(gl!.getUniformLocation(pencilProgram, 'glass'), glass);
        gl!.uniform1fv(gl!.getUniformLocation(pencilProgram, 'glassRadius'), glassRadius);
        gl!.uniform1i(gl!.getUniformLocation(pencilProgram, 'glassCount'), count);
    }

    function use(program: WebGLProgram, uniforms: Uniforms) {
        gl!.useProgram(program);
        for (const [name, value] of Object.entries(uniforms)) {
            const location = gl!.getUniformLocation(program, name);
            if (!location) continue;
            if (typeof value === 'number') gl!.uniform1f(location, value);
            else if (value.length === 3) gl!.uniform3f(location, value[0], value[1], value[2]);
            else gl!.uniform4f(location, value[0], value[1], value[2], value[3]);
        }
    }

    return () => {
        cancelAnimationFrame(frame);
        resizeObserver?.disconnect();
        for (const program of programs) gl.deleteProgram(program);
        gl.deleteVertexArray(vertexArray);
        gl.deleteTexture(carTexture.texture);
        target.dispose();
    };
}

/**
 * Where the cars are, for the car shader: one column per car, in the order traffic, the red car, the police.
 * Row 0 holds x and z from the origin, heading, and whether it's out; row 1 its paint and what it is.
 */
function createCarTexture(gl: WebGL2RenderingContext) {
    const data = new Float32Array(COUNTS.cars * 4 * 2);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, COUNTS.cars, 2, 0, gl.RGBA, gl.FLOAT, null);

    function put(
        i: number,
        car: { x: number; z: number; heading: number } | undefined,
        origin: View['origin'],
        paint: number,
        kind: number,
    ) {
        const row = i * 4;
        const looks = (COUNTS.cars + i) * 4;
        if (!car) {
            data[row + 3] = 0;
            return;
        }
        data.set([car.x - origin.x, car.z - origin.z, car.heading, 1], row);
        data.set([paint, kind, 0, 0], looks);
    }

    return {
        texture,
        update({ origin, traffic, car, police }: View) {
            traffic.forEach((other, i) => put(i, other, origin, other.paint, other.wrecked ? 3 : 0));
            put(traffic.length, car, origin, 0.8, 1);
            for (let i = 0; i < COUNTS.cars - traffic.length - 1; i++) {
                put(traffic.length + 1 + i, police[i], origin, 0, 2);
            }
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COUNTS.cars, 2, gl.RGBA, gl.FLOAT, data);
        },
    };
}

/**
 * Where the scene is drawn: a multisampled color and depth buffer, resolved each frame into a texture that
 * the sketch pass reads.
 */
function offscreen(gl: WebGL2RenderingContext) {
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
    const scene = gl.createFramebuffer();
    const color = gl.createRenderbuffer();
    const depth = gl.createRenderbuffer();
    const resolved = gl.createFramebuffer();
    const texture = gl.createTexture();
    let size: [number, number] = [0, 0];

    return {
        scene,
        texture,
        get sized() {
            return size[0] > 0;
        },
        resize(width: number, height: number) {
            size = [width, height];

            gl.bindRenderbuffer(gl.RENDERBUFFER, color);
            gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, width, height);
            gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
            gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, width, height);
            gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);

            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            // The sketch reads single texels; the glass reads small mip levels, smoothly.
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.bindFramebuffer(gl.FRAMEBUFFER, resolved);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        },
        resolve() {
            const [width, height] = size;
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved);
            gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        },
        dispose() {
            gl.deleteFramebuffer(scene);
            gl.deleteFramebuffer(resolved);
            gl.deleteRenderbuffer(color);
            gl.deleteRenderbuffer(depth);
            gl.deleteTexture(texture);
        },
    };
}

function link(gl: WebGL2RenderingContext, vertexSource: string, fragmentSource: string): WebGLProgram {
    const program = gl.createProgram();
    for (const [type, source] of [
        [gl.VERTEX_SHADER, vertexSource],
        [gl.FRAGMENT_SHADER, fragmentSource],
    ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            throw new Error(`City shader: ${gl.getShaderInfoLog(shader)}`);
        }
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(`City program: ${gl.getProgramInfoLog(program)}`);
    }

    return program;
}
