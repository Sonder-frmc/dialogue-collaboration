import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const plugin = await import(new URL('../lib/index.js', import.meta.url).href + '?m=' + Date.now())
const base = join(tmpdir(), 'wg-member-test')
rmSync(base, { recursive: true, force: true })
mkdirSync(join(base, '.dsh-work-group'), { recursive: true })
// 旧状态：没有 members 字段，应迁移成显式名单
writeFileSync(join(base, '.dsh-work-group', 'group.json'), JSON.stringify({ enabled: true }), 'utf8')
const rows = [{ id: 'ws1', title: '测试项目', path: base, sessionIds: ['s1', 's2', 's3', 's4'] }]
const blank = new Set(['s4'])
let globalInfo = null
let route = null
const ctx = {
  effect(fn) { return fn() },
  get(key) {
    if (key === 'workspaceRegistry') return { list: () => rows, archivedSessionIds: [] }
    if (key === 'sessionController') return {
      list: async () => ({ items: ['s1', 's2', 's3', 's4'].map((id) => ({ sessionId: id, running: false, blank: blank.has(id), projections: { values: { title: '会话' + id } } })) }),
      projections: async ({ sessionId }) => ({ values: { title: '会话' + sessionId } }),
    }
    if (key === 'agents') return { get: () => ({ status: 'idle' }) }
  },
  tools: { register() {} },
  inject(_d, cb) { cb({ effect(fn) { return fn() }, webServer: { register(r) { route = r } }, on(_e, fn) { const t = []; fn(t); globalInfo = t[0]?.value } }) },
}
plugin.apply(ctx)
async function rpc(op, payload) {
  const req = Readable.from([Buffer.from(JSON.stringify({ op, ...payload }), 'utf8')])
  req.method = 'POST'
  req.headers = { 'x-work-group-token': globalInfo.token }
  return new Promise((resolve, reject) => {
    const res = { writeHead() {}, end(text) { try { resolve(JSON.parse(text)) } catch { reject(new Error('bad json ' + text)) } } }
    route.handler(req, res, reject)
  })
}
const out = {}
out.initial = await rpc('state', { sessionId: 's1' })
out.kick = await rpc('remove_member', { sessionId: 's1', memberId: 's2' })
out.afterKick = await rpc('state', { sessionId: 's1' })
out.pull = await rpc('add_member', { sessionId: 's1', memberId: 's2' })
out.pullBlank = await rpc('add_member', { sessionId: 's1', memberId: 's4' })
out.pullUnknown = await rpc('add_member', { sessionId: 's1', memberId: 's9' })
out.afterPull = await rpc('state', { sessionId: 's1' })
out.stateFile = JSON.parse(readFileSync(join(base, '.dsh-work-group', 'group.json'), 'utf8'))
console.log(JSON.stringify(out, null, 2))
rmSync(base, { recursive: true, force: true })
