// Reads the command tape that Slime writes (packages/wire) and carries it out with WebGL 2.
// There is no game knowledge here: pipelines come from shaders/pipes.json, everything else from the tape.
export function device(canvas, bundle) {
  const gl = canvas.getContext('webgl2', {alpha:false, depth:false, antialias:false, powerPreference:'high-performance', preserveDrawingBuffer:bundle.harness})
  if (!gl) throw Error('Slimefall needs WebGL 2. Turn on hardware acceleration and open this page again.')
  // Many phones can draw into half floats but not into the small format with eleven bits: it then gets the next larger one. Whole floats are only read, to the nearest.
  const small = gl.getExtension('EXT_color_buffer_float')
  if (!small && !gl.getExtension('EXT_color_buffer_half_float')) throw Error('This graphics card cannot draw Slimefall. Try another browser or another ' + (bundle.light ? 'device.' : 'computer.'))
  const crisp = gl.getExtension('EXT_texture_filter_anisotropic')
  const aside = gl.getExtension('KHR_parallel_shader_compile')
  const {programs, layouts, pipes} = bundle
  const F = gl.FLOAT, B = gl.UNSIGNED_BYTE, S = gl.BYTE
  const kinds = {f:[F,4,false,false], n:[B,1,true,false], s:[S,1,true,false], i:[B,1,false,true]}
  const T = gl.TEXTURE_2D
  const formats = [
    [gl.RGBA8, gl.RGBA, B, 4], [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, 8], small ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT, 4] : [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, 8],
    [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, 4], [gl.RGBA32F, gl.RGBA, F, 16], [gl.R8, gl.RED, B, 1],
    [gl.SRGB8_ALPHA8, gl.RGBA, B, 4], [gl.R32F, gl.RED, F, 4], [gl.RG16F, gl.RG, gl.HALF_FLOAT, 4],
  ]
  const textures = [], targets = [], buffers = [], meshes = [], taps = [], blocks = []
  const stats = {draws:0, triangles:0, instances:0}
  const bare = gl.createVertexArray()

  function shader(kind, name) {
    const entry = programs[name]
    if (!entry) throw Error('No shader called ' + name)
    const s = gl.createShader(kind)
    gl.shaderSource(s, entry.code)
    gl.compileShader(s)
    return [s, entry]
  }
  // Compiling is started for all of them before anything is asked about one, so the driver can work on them side by side. While the forge is at
  // work only the few that draw the glass are waited for, and the others follow the first picture: a phone may need seconds for them all.
  const pipelines = pipes.map(p => ({...p}))
  function make(p) {
    if (p.program) return
    p.program = gl.createProgram()
    p.parts = [shader(gl.VERTEX_SHADER, p.vertex), shader(gl.FRAGMENT_SHADER, p.fragment)]
    for (const [s] of p.parts) gl.attachShader(p.program, s)
    gl.linkProgram(p.program)
  }
  let checked = false
  function check(p) {
    if (p.slots) return
    make(p)
    if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) throw Error(p.name + ': ' + (p.parts.map(([s]) => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p.program)))
    gl.useProgram(p.program)
    now = null
    const slots = new Set()
    for (const [s, entry] of p.parts) {
      for (const {name, binding} of entry.uniform_blocks) {
        const at = gl.getUniformBlockIndex(p.program, name)
        if (at !== gl.INVALID_INDEX) gl.uniformBlockBinding(p.program, at, binding)
      }
      for (const {name, binding} of entry.textures) {
        const at = gl.getUniformLocation(p.program, name)
        if (at) { gl.uniform1i(at, binding); slots.add(binding) }
      }
      gl.deleteShader(s)
    }
    p.slots = [...slots]
  }
  /// Takes what the driver has compiled by now, for a few milliseconds; `wait` also takes what it cannot tell about. Whether all is there.
  function warm(wait) {
    pipelines.forEach(make)
    const began = performance.now()
    for (const p of pipelines) {
      if (p.slots) continue
      if (performance.now() - began > 6 || !(aside ? gl.getProgramParameter(p.program, aside.COMPLETION_STATUS_KHR) : wait)) return false
      check(p)
    }
    return true
  }

  // Attributes of one buffer: a list like ["f3","s4","n4"], starting at shader location `loc`.
  function attributes(buffer, list, loc, stride, divisor, first) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    let at = first * stride
    for (const a of list) {
      const [type, size, norm, whole] = kinds[a[0]], n = +a[1]
      gl.enableVertexAttribArray(loc)
      if (whole) gl.vertexAttribIPointer(loc, n, type, stride, at)
      else gl.vertexAttribPointer(loc, n, type, norm, stride, at)
      gl.vertexAttribDivisor(loc, divisor)
      loc++; at += n * size
    }
    return loc
  }
  const width = list => list.reduce((n, a) => n + kinds[a[0]][1] * +a[1], 0)
  for (const l of Object.values(layouts)) { l.vertexBytes = width(l.vertex); l.instanceBytes = width(l.instance) }

  function buffer(id) { return buffers[id] ??= {gl:gl.createBuffer(), size:0} }
  function upload(id, data) {
    const b = buffer(id)
    gl.bindBuffer(gl.ARRAY_BUFFER, b.gl)
    if (data.byteLength > b.size) { b.size = Math.ceil(data.byteLength * 1.5); gl.bufferData(gl.ARRAY_BUFFER, b.size, gl.DYNAMIC_DRAW) }
    else gl.bufferData(gl.ARRAY_BUFFER, b.size, gl.DYNAMIC_DRAW) // fresh storage, so nothing waits for the last frame
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data)
  }
  // `cuts`: how many indices a plain mesh number draws, then where each piece begins, and where the last one ends.
  function mesh(id, corners, indices, cuts = [indices.length]) {
    const m = meshes[id] ??= {v:gl.createBuffer(), i:gl.createBuffer(), arrays:new Map()}
    m.cuts = cuts
    m.wide = corners.length > 8 * 65535
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ARRAY_BUFFER, m.v)
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.wide ? indices : new Uint16Array(indices), gl.STATIC_DRAW)
  }
  function texture(id, format, w, h, levels, traits) {
    const old = textures[id]
    if (old && old.w === w && old.h === h && old.format === format && old.traits === traits) return old
    if (old) gl.deleteTexture(old.gl)
    const t = {gl:gl.createTexture(), w, h, format, traits}
    gl.activeTexture(gl.TEXTURE15)
    gl.bindTexture(T, t.gl)
    const smooth = traits & 1, wrap = traits & 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE
    const n = levels || 1 + Math.floor(Math.log2(Math.max(w, h)))
    gl.texStorage2D(T, n, formats[format][0], w, h)
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(T, gl.TEXTURE_WRAP_T, wrap)
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST)
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, n > 1 ? gl.LINEAR_MIPMAP_LINEAR : smooth ? gl.LINEAR : gl.NEAREST)
    if (traits & 4) { gl.texParameteri(T, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(T, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL) }
    if (traits & 8 && crisp) gl.texParameterf(T, crisp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(bundle.light ? 2 : 4, gl.getParameter(crisp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
    textures[id] = t
    taps.fill(-1)
    return t
  }
  function pixels(id, x, y, w, h, bytes) {
    const t = textures[id], [, layout, type] = formats[t.format]
    gl.activeTexture(gl.TEXTURE15)
    gl.bindTexture(T, t.gl)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    const n = w * h * formats[t.format][3]
    const data = type === F ? new Float32Array(bytes.buffer, bytes.byteOffset, n / 4) : new Uint8Array(bytes.buffer, bytes.byteOffset, n)
    gl.texSubImage2D(T, 0, x, y, w, h, layout, type, data)
  }
  // Questions a card answers only when all that was asked of it before is done. Each is asked once: the sizes change in the middle of a match.
  const known = new Map()
  const once = (key, ask) => { if (!known.has(key)) known.set(key, ask()); return known.get(key) }
  const whole = key => once(key, () => gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE)
  function drop(t) { if (!t) return; gl.deleteFramebuffer(t.fb); if (t.many && !t.of) { gl.deleteFramebuffer(t.many); for (const r of t.stores) gl.deleteRenderbuffer(r) } }
  function target(id, w, h, colors, depth, samples) {
    drop(targets[id])
    const t = {w, h, fb:gl.createFramebuffer(), stores:[], depth}
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb)
    colors = colors.filter(c => c >= 0)
    t.points = colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i)
    colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, t.points[i], T, textures[c].gl, 0))
    if (depth >= 0) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, textures[depth].gl, 0)
    gl.drawBuffers(t.points.length ? t.points : [gl.NONE])
    if (!t.points.length) gl.readBuffer(gl.NONE)
    if (!whole('whole ' + id)) throw Error('Cannot make render target ' + id)
    if (samples > 1) samples = Math.min(samples, once('samples', () => gl.getParameter(gl.MAX_SAMPLES)), ...colors.map(c => { const f = formats[textures[c].format][0]; return once(f, () => gl.getInternalformatParameter(gl.RENDERBUFFER, f, gl.SAMPLES)?.[0] ?? 0) }))
    if (samples > 1) {
      t.many = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.many)
      const store = (format, point) => {
        const r = gl.createRenderbuffer()
        gl.bindRenderbuffer(gl.RENDERBUFFER, r)
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, r)
        t.stores.push(r)
      }
      colors.forEach((c, i) => store(formats[textures[c].format][0], t.points[i]))
      if (depth >= 0) store(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT)
      gl.drawBuffers(t.points)
      if (!whole('samples ' + id)) { gl.deleteFramebuffer(t.many); t.many = null }
    }
    targets[id] = t
  }
  // A second picture on the samples and the depth of target `of`.
  function again(id, of, color) {
    drop(targets[id])
    targets[of].shared = true
    const o = targets[of], t = targets[id] = {of, w:o.w, h:o.h, fb:gl.createFramebuffer(), many:o.many, stores:[], depth:-1, points:[gl.COLOR_ATTACHMENT0]}
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, t.points[0], T, textures[color].gl, 0)
    if (!t.many) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, textures[o.depth].gl, 0)
    gl.drawBuffers(t.points)
    if (!whole('whole ' + id)) throw Error('Cannot make render target ' + id)
  }
  let current, now
  function pass(id, wipe, color) {
    const t = current = id ? targets[id] : {w:canvas.width, h:canvas.height, fb:null, points:[0]}
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.many || t.fb)
    gl.viewport(0, 0, t.w, t.h)
    gl.disable(gl.SCISSOR_TEST)
    gl.depthMask(true)
    now = null
    // Phones draw in tiles and first fetch what stood there, unless they are told that nobody needs it.
    if (wipe & 4) gl.invalidateFramebuffer(gl.FRAMEBUFFER, id ? t.points : [gl.COLOR])
    if (wipe & 1) t.points.forEach((_, i) => gl.clearBufferfv(gl.COLOR, i, i ? [0, 0, 0, 0] : color))
    if (wipe & 2 && (id === 0 ? false : t.depth >= 0)) gl.clearBufferfv(gl.DEPTH, 0, [1])
  }
  function resolve(id, what) {
    const t = targets[id]
    if (!t.many) return
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.many)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fb)
    if (what & 1) t.points.forEach((p, i) => {
      gl.readBuffer(p)
      gl.drawBuffers(t.points.map((q, k) => k === i ? q : gl.NONE))
      gl.blitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    })
    if (what & 2) gl.blitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    if (t.points.length) { gl.drawBuffers(t.points); gl.readBuffer(t.points[0]) }
    // The samples have served, so they never have to leave the tiles of a phone. Only the depth waits for the second picture on the same samples.
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, t.shared ? t.points : [...t.points, gl.DEPTH_ATTACHMENT])
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.many)
  }
  function use(p) {
    if (!p.slots) check(p)
    if (now !== p) {
      now = p
      gl.useProgram(p.program)
      if (p.depth) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(p.depth === 'equal' ? gl.EQUAL : p.depth === 'behind' ? gl.GREATER : gl.LEQUAL) } else gl.disable(gl.DEPTH_TEST)
      gl.depthMask(p.depth === 'write')
      if (p.cull) { gl.enable(gl.CULL_FACE); gl.cullFace(p.cull === 'front' ? gl.FRONT : gl.BACK) } else gl.disable(gl.CULL_FACE)
      if (p.bias) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(p.bias, p.bias * 2) } else gl.disable(gl.POLYGON_OFFSET_FILL)
      if (p.blend) {
        gl.enable(gl.BLEND)
        // Colours arrive multiplied by alpha. "over" with alpha 0 is therefore pure light, so one batch can mix glow and cover.
        if (p.blend === 'over') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        else if (p.blend === 'add') gl.blendFunc(gl.ONE, gl.ONE)
        else if (p.blend === 'times') gl.blendFunc(gl.DST_COLOR, gl.ZERO)
        // only where something covers already, and no more than that covers
        else if (p.blend === 'atop') gl.blendFunc(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      } else gl.disable(gl.BLEND)
    }
    for (const slot of p.slots) {
      const id = p.taps?.[slot] ?? wanted[slot], t = textures[id] ?? (api.early && hole())
      if (!t) throw Error(p.name + ' reads binding ' + slot + ', which has no texture (' + id + ')')
      if (taps[slot] !== id) { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(T, t.gl); taps[slot] = id }
    }
  }
  const wanted = []
  // While the forge is at work the glass is drawn already. A picture it does not have yet is one clear point.
  let empty
  function hole() {
    if (empty) return {gl:empty}
    empty = gl.createTexture()
    gl.activeTexture(gl.TEXTURE15)
    gl.bindTexture(T, empty)
    gl.texStorage2D(T, 1, gl.RGBA8, 1, 1)
    return {gl:empty}
  }
  // The words of a frame. `pool` and `tape` are views of Slime's memory.
  function play(pool, tape, count, other, dry) {
    if (!checked && !api.early) { checked = true; pipelines.forEach(make); pipelines.forEach(check) }
    stats.draws = stats.triangles = stats.instances = 0
    const f = new Float32Array(tape.buffer, tape.byteOffset, tape.length)
    const slab = (at, words) => new Uint8Array(pool.buffer, pool.byteOffset + at * 4, words * 4)
    // `dry` carries out everything but the drawing, so tests can run through a match quickly.
    let skip = dry ? {6:6, 7:2, 8:3, 10:5, 11:5, 12:4, 13:4, 16:1} : null
    let i = 0
    while (i < count) {
      const op = tape[i++], n = k => tape[i + k] | 0
      if (skip?.[op]) { i += skip[op]; continue }
      switch (op) {
        case 1: upload(n(0), slab(n(1), n(2))); i += 3; break
        case 2: texture(n(0), n(1), n(2), n(3), n(4), n(5)); i += 6; break
        case 3: pixels(n(0), n(1), n(2), n(3), n(4), slab(n(5), 0)); taps[15] = -1; i += 6; break
        case 4: gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T, textures[n(0)].gl); gl.generateMipmap(T); i += 1; break
        case 5: target(n(0), n(1), n(2), [n(3), n(4)], n(5), n(6)); skip = null; i += 7; break // what is new must be painted once, dry or not
        case 6: pass(n(0), n(1), [f[i + 2], f[i + 3], f[i + 4], f[i + 5]]); i += 6; break
        case 7: resolve(n(0), n(1)); i += 2; break
        case 8: {
          const slot = n(0), b = blocks[slot] ??= gl.createBuffer()
          gl.bindBuffer(gl.UNIFORM_BUFFER, b)
          gl.bufferData(gl.UNIFORM_BUFFER, slab(n(1), n(2)), gl.DYNAMIC_DRAW)
          gl.bindBufferBase(gl.UNIFORM_BUFFER, slot, b)
          i += 3; break
        }
        case 9: wanted[n(0)] = n(1); i += 2; break
        case 10: {
          const p = pipelines[n(0)], m = meshes[n(1) & 255], piece = n(1) >> 8 & 255, more = n(1) >> 16, layout = layouts[p.layout], buf = n(2), first = n(3), times = n(4)
          i += 5
          if (!m) break
          const from = piece ? m.cuts[piece] : 0, count = piece ? m.cuts[piece + more + 1] - from : m.cuts[0]
          if (!count) break
          use(p)
          const key = p.layout + '/' + buf
          let a = m.arrays.get(key)
          if (!a) {
            m.arrays.set(key, a = {vao:gl.createVertexArray(), first:-1})
            gl.bindVertexArray(a.vao)
            a.loc = attributes(m.v, layout.vertex, 0, layout.vertexBytes, 0, 0)
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i)
          } else gl.bindVertexArray(a.vao)
          if (a.first !== first) { attributes(buffer(buf).gl, layout.instance, a.loc, layout.instanceBytes, 1, first); a.first = first }
          gl.drawElementsInstanced(gl.TRIANGLES, count, m.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, from * (m.wide ? 4 : 2), times)
          stats.draws++; stats.instances += times; stats.triangles += count / 3 * times
          break
        }
        case 11: {
          const p = pipelines[n(0)], corners = n(1), buf = n(2), first = n(3), times = n(4)
          i += 5
          use(p)
          gl.bindVertexArray(bare)
          if (buf >= 0) { const layout = layouts[p.layout]; attributes(buffer(buf).gl, layout.instance, 0, layout.instanceBytes, 1, first) }
          gl.drawArraysInstanced(gl.TRIANGLES, 0, corners, times)
          for (let k = 0; k < 8; k++) gl.disableVertexAttribArray(k)
          stats.draws++; stats.instances += times; stats.triangles += corners / 3 * times
          break
        }
        case 12: {
          const p = pipelines[n(0)], layout = layouts[p.layout]
          use(p)
          gl.bindVertexArray(bare)
          attributes(buffer(n(1)).gl, layout.vertex, 0, layout.vertexBytes, 0, n(2))
          gl.drawArrays(gl.TRIANGLES, 0, n(3))
          for (let k = 0; k < 8; k++) gl.disableVertexAttribArray(k)
          stats.draws++; stats.triangles += n(3) / 3
          i += 4; break
        }
        case 13: {
          if (n(2) > 0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(n(0), current.h - n(1) - n(3), n(2), n(3)) } else gl.disable(gl.SCISSOR_TEST)
          i += 4; break
        }
        case 14: if (canvas.width !== n(0) || canvas.height !== n(1)) { canvas.width = n(0); canvas.height = n(1) } i += 2; break
        case 16: gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); i += 1; break
        case 15: again(n(0), n(1), n(2)); i += 3; break
        default: i = other(op, i, tape, f, slab); if (!(i > 0)) throw Error('Unknown order ' + op)
      }
    }
    gl.bindVertexArray(null)
    if (!checked) warm()
  }
  const api = {early:false, gl, play, warm, mesh, texture, pixels, stats, lost:() => gl.isContextLost(), mips:id => { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T, textures[id].gl); gl.generateMipmap(T) }}
  return api
}
