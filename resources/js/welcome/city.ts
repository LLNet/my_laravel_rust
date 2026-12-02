import { buildings, COUNTS, ground, lights, sky } from './city-shaders';

/** Where the pointer is, from -1 to 1 on each axis; the page keeps it up to date. */
export interface Pointer {
    x: number;
    y: number;
}

const STREET_TO_STREET = 50;
const SPEED = 6;
const INTRO_SECONDS = 3;
const MAX_PIXEL_RATIO = 1.5;

type Uniforms = Record<string, number | readonly number[]>;

/**
 * Draws the night city into the canvas with WebGL2, which every current browser has (WebGPU is still
 * missing from Firefox and Chrome on Linux). Throws when WebGL2 isn't there; returns a function that stops
 * drawing and frees the GPU.
 */
export function renderCity(canvas: HTMLCanvasElement, pointer: Pointer): () => void {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available.');

    const programs = [sky, ground, buildings, lights].map((source) => link(gl, source.vertex, source.fragment));
    const [skyProgram, groundProgram, buildingProgram, lightProgram] = programs;

    // Every vertex comes from gl_VertexID and gl_InstanceID: no buffers, one empty vertex array.
    gl.bindVertexArray(gl.createVertexArray());
    gl.clearColor(0.043, 0.043, 0.039, 1);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let frame = requestAnimationFrame(draw);

    function draw(now: number) {
        frame = requestAnimationFrame(draw);
        resize();

        const elapsed = (now - start) / 1000;
        const seconds = reducedMotion ? 30 : elapsed;
        const camZ = seconds * SPEED;
        const camBlock = Math.floor(camZ / STREET_TO_STREET);
        const uniforms: Uniforms = {
            resolution: [canvas.width, canvas.height],
            time: seconds,
            intro: reducedMotion ? 1 : Math.min(1, elapsed / INTRO_SECONDS),
            aspect: canvas.width / canvas.height,
            pixelRatio: canvas.width / Math.max(1, canvas.clientWidth),
            camZ,
            camBlock,
            camOffset: camZ - camBlock * STREET_TO_STREET,
            pointer: reducedMotion ? [0, 0] : [pointer.x, pointer.y],
        };

        gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);

        gl!.disable(gl!.DEPTH_TEST);
        gl!.disable(gl!.BLEND);
        use(skyProgram, uniforms);
        gl!.drawArrays(gl!.TRIANGLES, 0, 3);

        gl!.enable(gl!.DEPTH_TEST);
        gl!.depthFunc(gl!.LEQUAL);
        gl!.depthMask(true);
        use(groundProgram, uniforms);
        gl!.drawArrays(gl!.TRIANGLES, 0, 6);
        use(buildingProgram, uniforms);
        gl!.drawArraysInstanced(gl!.TRIANGLES, 0, COUNTS.buildingVertices, COUNTS.buildings);

        gl!.depthMask(false);
        gl!.enable(gl!.BLEND);
        gl!.blendFunc(gl!.ONE, gl!.ONE);
        use(lightProgram, uniforms);
        gl!.drawArraysInstanced(gl!.TRIANGLES, 0, 6, COUNTS.lights);
    }

    function resize() {
        const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
        const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
        const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        gl!.viewport(0, 0, width, height);
    }

    function use(program: WebGLProgram, uniforms: Uniforms) {
        gl!.useProgram(program);
        for (const [name, value] of Object.entries(uniforms)) {
            const location = gl!.getUniformLocation(program, name);
            if (!location) continue;
            if (typeof value === 'number') gl!.uniform1f(location, value);
            else gl!.uniform2f(location, value[0], value[1]);
        }
    }

    return () => {
        cancelAnimationFrame(frame);
        for (const program of programs) gl.deleteProgram(program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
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
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(`City program: ${gl.getProgramInfoLog(program)}`);
    }

    return program;
}
