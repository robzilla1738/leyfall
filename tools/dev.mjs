// The Worker in Cloudflare's own runtime on this computer, for tests: `const w = await worker({key, pace})`, then `w.url`, `await w.again()` to start it anew with
// what it had stored, `await w.stop()`. WRANGLER names the program; without it npx looks for one.
import fs from 'node:fs'
import os from 'node:os'
import net from 'node:net'
import path from 'node:path'
import {spawn} from 'node:child_process'

const root = path.join(import.meta.dirname, '..')
const free = () => new Promise(go => { const s = net.createServer().listen(0, '127.0.0.1', () => { const {port} = s.address(); s.close(() => go(port)) }) })
export async function worker({key = '', pace = 1, loud = false, keys = null} = {}) {
  const store = fs.mkdtempSync(path.join(os.tmpdir(), 'leyfall-')), port = await free(), url = `http://127.0.0.1:${port}`, said = []
  let child = null
  async function start() {
    const [program, ...first] = process.env.WRANGLER ? [process.env.WRANGLER] : ['npx', 'wrangler']
    child = spawn(program, [...first, 'dev', '--config', 'wrangler.jsonc', '--ip', '127.0.0.1', '--port', port, '--persist-to', store, '--var', `CLERK_KEY:${key}`, '--var', `PACE:${pace}`, '--show-interactive-dev-session=false'],
      {cwd:root, detached:true, stdio:['ignore', 'pipe', 'pipe'], env:{...process.env, WRANGLER_SEND_METRICS:'false', NO_PROXY:'localhost,127.0.0.1', CI:'1'}})
    for (const s of [child.stdout, child.stderr]) s.on('data', d => { said.push(String(d)); if (loud) process.stderr.write(d) })
    for (let i = 0; i < 240; i++) { try { await fetch(url + '/hall'); return } catch { if (child.exitCode !== null) break; await new Promise(go => setTimeout(go, 250)) } }
    throw Error('The Worker did not start:\n' + said.join('').slice(-3000))
  }
  async function end() {
    if (!child || child.exitCode !== null || child.signalCode) return
    const {pid} = child, gone = new Promise(go => child.once('exit', go)), kill = how => { try { process.kill(-pid, how) } catch {} }
    kill('SIGTERM'); const late = setTimeout(kill, 4000, 'SIGKILL'); await gone; clearTimeout(late); kill('SIGKILL')
  }
  process.once('exit', () => { try { process.kill(-child.pid, 'SIGKILL') } catch {} })
  for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => process.exit(1))
  await start()
  // Cloudflare's runtime does not go through a proxy, so behind one it cannot ask Clerk for its public keys: `keys`, a jwks, is put where the Hall keeps them
  if (keys) { const {DatabaseSync} = await import('node:sqlite'), s = new WebSocket(url.replace('http', 'ws') + '/hall', {headers:{Origin:url}})
    await new Promise(go => { s.onopen = () => setTimeout(go, 800); s.onerror = go; setTimeout(go, 8000) }); s.close(); await end()
    let put = 0
    for (const f of fs.readdirSync(store, {recursive:true})) if (String(f).endsWith('.sqlite')) { const db = new DatabaseSync(path.join(store, String(f)))
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'keys'").get()) for (const k of keys.keys) { db.prepare('INSERT OR REPLACE INTO keys VALUES(?, ?, ?)').run(k.kid, JSON.stringify({kty:'RSA', n:k.n, e:k.e, alg:'RS256', ext:true}), Date.now()); put++ }
      db.close() }
    if (!put) throw Error('The Hall has no place for keys')
    await start() }
  return {url, said:() => said.join(''), async again() { await end(); await start() }, async stop() { await end(); fs.rmSync(store, {recursive:true, force:true}) }}
}
