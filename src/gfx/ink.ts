/* The living paper: one full-screen quad that composites the painted map with an ink reveal, mist, region glow and bleeding blots. */
import type { Country } from '../game/data'

export const STAGE = { w: 1920, h: 1080 }
export const MAP = { x: -420, y: -190, w: 2760, h: 1460 }
export type RGB = [number, number, number]
export const viewport = { scale: 1, ox: 0, oy: 0 }
export function layout() {
  const s = Math.min(innerWidth / STAGE.w, innerHeight / STAGE.h)
  viewport.scale = s; viewport.ox = (innerWidth - STAGE.w * s) / 2; viewport.oy = (innerHeight - STAGE.h * s) / 2
  return viewport
}
export const toStage = (x: number, y: number) => [(x - viewport.ox) / viewport.scale, (y - viewport.oy) / viewport.scale] as const

const N = 14
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uMap,uReg,uNoise; uniform vec2 uRes,uOff; uniform float uScale,uT,uReveal,uDim; uniform vec4 uHot;
uniform vec4 uB[${N}]; uniform vec4 uC[${N}];
out vec4 o;
float n(vec2 p){ return texture(uNoise,p).r; }
float f(vec2 p){ return n(p)*.5+n(p*2.07+.31)*.27+n(p*4.3+.77)*.15+n(p*8.9+.13)*.08; }
void main(){
  vec2 q=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y); vec2 p=(q-uOff)/uScale;
  vec2 uv=clamp((p-vec2(${MAP.x}.,${MAP.y}.))/vec2(${MAP.w}.,${MAP.h}.),.0015,.9985);
  float a=f(p/900.), b=f(p/230.+.4);
  vec3 c=texture(uMap,uv).rgb;
  vec3 paper=vec3(.945,.912,.838)*(1.+(a-.5)*.16+(n(p/163.+a)-.5)*.02);
  if(uHot.x+uHot.y+uHot.z+uHot.w>.003){
    vec3 r1=texture(uReg,vec2(uv.x,clamp(uv.y*.5,.0,.497))).rgb; float r2=texture(uReg,vec2(uv.x,clamp(.5+uv.y*.5,.503,1.))).r;
    vec4 m=smoothstep(.42,.62,vec4(r1,r2)), e=smoothstep(.0,.5,vec4(r1,r2))*(1.-m);
    float pulse=.86+.14*sin(uT*3.);
    c=mix(c,c*c*vec3(1.34,.96,.92)*1.12,uHot.x*m.x*.75*pulse); c=mix(c,c*c*vec3(.93,1.06,1.36)*1.12,uHot.y*m.y*.75*pulse);
    c=mix(c,c*c*vec3(1.30,1.10,.84)*1.10,uHot.z*m.z*.75*pulse); c=mix(c,c*c*vec3(.98,1.26,.98)*1.12,uHot.w*m.w*.75*pulse);
    c*=1.-dot(uHot,e)*.42*(.5+b);
  }
  float mist=smoothstep(.47,.74,f(p/1500.+vec2(uT*.0045,uT*.0011))*.62+f(p/620.-vec2(uT*.007,-uT*.002))*.38);
  c=mix(c,paper*1.015,mist*.40);
  for(int i=0;i<${N};i++){ vec4 B=uB[i]; if(B.w<=0.) continue; vec2 d=p-B.xy; float R=B.z; if(abs(d.x)>R*1.6||abs(d.y)>R*1.6) continue;
    float t=B.w, g=1.-pow(1.-min(t*1.7,1.),4.); float w=length(d)+(f(p/300.+B.xy*.013)-.5)*R*1.05+(b-.5)*R*.3; float r=R*g;
    float body=smoothstep(r,r-R*.16,w), rim=body*exp(-max(0.,r-w)/(R*.085)), life=1.-smoothstep(.32,1.,t);
    float k=clamp(body*(.42+.3*b)*life+rim*.62*life,0.,1.)*uC[i].a;
    c=mix(c,c*mix(vec3(1.),uC[i].rgb,.96)*1.02,k); }
  if(uReveal<1.){ float fr=length((p-vec2(880.,440.))/vec2(1.25,1.))/1500.+(a-.5)*.75+(b-.5)*.22, t=uReveal*1.55-.3, m=smoothstep(t+.015,t-.05,fr), wet=smoothstep(t+.02,t-.01,fr)*smoothstep(t-.22,t-.02,fr);
    c=mix(paper,c,m); c=mix(c,vec3(.10,.10,.13),wet*.78*(1.-smoothstep(.8,1.,uReveal))); }
  c=mix(c,c*vec3(.50,.47,.45),uDim);
  o=vec4(c,1.);
}`
interface Blot { x: number; y: number; r: number; c: RGB; a: number; t0: number; life: number }

export class InkStage {
  ok = false
  private gl!: WebGL2RenderingContext; private u: Record<string, WebGLUniformLocation | null> = {}
  private blots: Blot[] = []; private hot = [0, 0, 0, 0]; private want = [0, 0, 0, 0]
  private revealAt = Infinity; private dim = 0; private dimTo = 0; private raf = 0; private last = 0; private ready = 0; private t = 0; private dead = false
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(private cv: HTMLCanvasElement) {
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return
    this.gl = gl
    try { this.setup() } catch (e) { console.warn('Ink renderer unavailable, using the still map.', e); return }
    this.ok = true
    cv.addEventListener('webglcontextlost', this.lost); cv.addEventListener('webglcontextrestored', this.restored)
    addEventListener('resize', this.resize); this.resize(); this.raf = requestAnimationFrame(this.frame)
  }
  private lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(this.raf) }
  private restored = () => { this.ready = 0; this.setup(); this.resize(); this.raf = requestAnimationFrame(this.frame) }
  private setup() {
    const gl = this.gl, sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(x) ?? 'shader'); return x }
    const pr = gl.createProgram()!; gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr)
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(pr) ?? 'link')
    gl.useProgram(pr); for (const k of ['uMap', 'uReg', 'uNoise', 'uRes', 'uOff', 'uScale', 'uT', 'uReveal', 'uDim', 'uHot', 'uB', 'uC']) this.u[k] = gl.getUniformLocation(pr, k)
    gl.uniform1i(this.u.uMap, 0); gl.uniform1i(this.u.uReg, 1); gl.uniform1i(this.u.uNoise, 2)
    const tex = (unit: number, wrap: number, mip = false) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR) }
    const img = (unit: number, src: string) => { const im = new Image(); im.onload = () => { if (this.dead) return; tex(unit, gl.CLAMP_TO_EDGE, unit === 0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); if (unit === 0) gl.generateMipmap(gl.TEXTURE_2D); this.ready++ }; im.src = src }
    img(0, './ink/map.webp'); img(1, './ink/regions.png')
    // tiling smooth noise, 8 cells across 128px
    const S = 128, C = 8, g = Float32Array.from({ length: C * C }, () => Math.random()), d = new Uint8Array(S * S), sm = (t: number) => t * t * (3 - 2 * t)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const fx = x / S * C, fy = y / S * C, a = fx | 0, b = fy | 0, u = sm(fx - a), v = sm(fy - b), G = (i: number, j: number) => g[(j % C) * C + (i % C)]; d[y * S + x] = 255 * ((G(a, b) * (1 - u) + G(a + 1, b) * u) * (1 - v) + (G(a, b + 1) * (1 - u) + G(a + 1, b + 1) * u) * v) }
    tex(2, gl.REPEAT); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, S, S, 0, gl.RED, gl.UNSIGNED_BYTE, d)
  }
  private resize = () => {
    const v = layout(), dpr = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr)
    this.cv.width = w; this.cv.height = h; this.gl.viewport(0, 0, w, h)
    this.gl.uniform2f(this.u.uRes, w, h); this.gl.uniform2f(this.u.uOff, v.ox * dpr, v.oy * dpr); this.gl.uniform1f(this.u.uScale, v.scale * dpr); this.last = 0
  }
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    if (this.ready < 2) return
    if (this.revealAt === Infinity) this.revealAt = now
    const rv = this.calm ? 1 : Math.min(1, (now - this.revealAt) / 2600)
    this.blots = this.blots.filter(b => now - b.t0 < b.life)
    const moving = rv < 1 || this.blots.length > 0 || Math.abs(this.dim - this.dimTo) > .004 || this.hot.some((h, i) => Math.abs(h - this.want[i]) > .004 || h > .01)
    if (!moving && now - this.last < (this.calm ? 1e9 : 48) && this.last) return // the idle mist only needs ~20fps
    const dt = Math.min(.1, (now - this.last) / 1000); this.last = now; if (!this.calm) this.t += dt
    const k = 1 - Math.exp(-dt * 13); this.dim += (this.dimTo - this.dim) * k; for (let i = 0; i < 4; i++) this.hot[i] += (this.want[i] - this.hot[i]) * k
    const B = new Float32Array(N * 4), C = new Float32Array(N * 4)
    this.blots.slice(-N).forEach((b, i) => { B.set([b.x, b.y, b.r, Math.max(.001, (now - b.t0) / b.life)], i * 4); C.set([...b.c, b.a], i * 4) })
    const gl = this.gl, u = this.u
    gl.uniform1f(u.uT, this.t); gl.uniform1f(u.uReveal, rv); gl.uniform1f(u.uDim, this.dim); gl.uniform4f(u.uHot, this.hot[0], this.hot[1], this.hot[2], this.hot[3]); gl.uniform4fv(u.uB, B); gl.uniform4fv(u.uC, C)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  /** Ink bleeds into the paper at a stage coordinate. */
  bloom(x: number, y: number, c: RGB, r = 150, life = 2400, a = 1) { if (!this.calm) this.blots.push({ x, y, r, c, a, t0: performance.now(), life }) }
  highlight(c: Country | null) { const o: Country[] = ['britain', 'france', 'spain', 'german']; this.want = o.map(k => (k === c ? 1 : 0)) }
  shade(v: number) { this.dimTo = v }
  replay() { this.revealAt = performance.now() }
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); removeEventListener('resize', this.resize); this.cv.removeEventListener('webglcontextlost', this.lost); this.cv.removeEventListener('webglcontextrestored', this.restored) }
}
