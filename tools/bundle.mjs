// Puts the page, the programs and the shaders together in one file.
import fs from 'node:fs'
const read = f => fs.readFileSync(f, 'utf8')
const {layouts, pipes} = JSON.parse(read('shaders/pipes.json'))
const programs = {}
for (const name of new Set(pipes.flatMap(p => [p.vertex, p.fragment]))) {
  const [pack, entry] = name.split('.'), dir = `build/shade/${pack}/`
  const manifest = JSON.parse(read(`${dir}${pack}.manifest.json`))
  const found = manifest.glsl_es.entry_points.find(e => e.source_name === entry)
  if (!found) throw Error(`shaders/pipes.json names ${name}, which shaders/${pack} does not have`)
  programs[name] = {textures:found.textures, uniform_blocks:found.uniform_blocks, code:read(dir + found.file)}
}
const wire = read('packages/wire/src/lib.slime'), number = n => +wire.match(new RegExp(`pub const ${n}: usize = (\\d+)`))[1]
// The numbers in wire must follow the order of the table.
for (const [i, p] of pipes.entries()) if (!new RegExp(`pub const P_${p.name.toUpperCase()}: i32 = ${i}\\b`).test(wire)) throw Error(`wire: P_${p.name.toUpperCase()} should be ${i}`)
const game = JSON.parse(read('build/game.json'))
if (game.fields[0].name !== 'deck' || game.fields[0].cpu_offset !== 0) throw Error('play.Game must begin with its deck')
// `slime inspect layout` counts a u8 in an array as one byte, but in WebAssembly it takes four: make room for that.
const small = fs.readdirSync('packages').flatMap(p => fs.readdirSync(`packages/${p}/src`).map(f => `packages/${p}/src/${f}`)).flatMap(f => [...read(f).matchAll(/: \[(?:u8|i8|u16|i16); (\d+)\]/g)]).reduce((n, m) => n + 3 * m[1], 0)
const bundle = {layouts, pipes, programs, gameBytes:game.cpu_size_bytes + small, pool:number('POOL'), tape:number('TAPE'), speaker:fs.existsSync('build/speaker.wasm')}
const parts = [read('web/page.html')]
for (const w of ['play', 'forge', 'net', ...bundle.speaker ? ['speaker'] : []]) parts.push(`<script id="${w}" type="application/wasm">${fs.readFileSync(`build/${w}.wasm`).toString('base64')}</script>\n`)
parts.push(`<script type="module">\nconst bundle = ${JSON.stringify(bundle).replaceAll('</', '<\\/')}\n`)
for (const f of ['device', 'audio', 'net', 'host']) parts.push(read(`web/${f}.mjs`).replace(/^export /gm, ''))
parts.push('</script>\n</body>\n</html>\n')
const page = parts.join('')
fs.writeFileSync('dist/index.html', page)
console.log(`dist/index.html ${(page.length / 1048576).toFixed(2)} MB`)
