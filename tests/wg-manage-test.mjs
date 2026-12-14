import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const plugin = await import(new URL('../lib/index.js', import.meta.url).href)
const base = join(tmpdir(), 'wg-manage-test')
rmSync(base, { recursive: true, force: true })
const ws1 = join(base, 'ws1')
const ws2 = join(base, 'ws2')
mkdirSync(join(ws1, '.dsh-work-group'), { recursive: true })
mkdirSync(join(ws2, '.dsh-work-group'), { recursive: true })
writeFileSync(join(ws1, '.dsh-work-group', 'group.json'), JSON.stringify({ enabled: true }), 'utf8')
writeFileSync(join(ws2, '.dsh-work-group', 'group.json'), JSON.stringify({ enabled: true }), 'utf8')
const legacy = [
  { ts: 1700000000000, kind: 'meeting-start', from: 'user', fromName: '用户', text: '旧议题' },
  { ts: 1700000001000, kind: 'say', from: 's3', fromName: '丙', participants: ['s3', 's4'], text: '旧发言' },
  { ts: 1700000002000, kind: 'meeting-end', from: 'user', fromName: '用户', text: '旧纪要' },
]
writeFileSync(join(ws2, '.dsh-work-group', 'transcript.jsonl'), legacy.map((e) => JSON.stringify(e)).join('\n') + '\n', 'utf8')

const steered = []
const tools = new Map()
let route = null
let globalInfo = null
const rows = [
  { id: 'ws1', title: '测试项目', path: ws1, sessionIds: ['s1', 's2'] },
  { id: 'ws2', title: '旧项目', path: ws2, sessionIds: ['s3', 's4'] },
]
const ctx = {
  effect(fn) { return fn() },
  get(key) {
    if (key === 'workspaceRegistry') return { list: () => rows, archivedSessionIds: [] }
    if (key === 'sessionController') {
      return {
        list: async () => ({
          items: [
            { sessionId: 's1', running: true, projections: { values: { title: '甲' } } },
            { sessionId: 's2', running: false, projections: { values: { title: '乙' } } },
            { sessionId: 's3', running: false, projections: { values: { title: '丙' } } },
            { sessionId: 's4', running: false, projections: { values: { title: '丁' } } },
          ],
        }),
        projections: async ({ sessionId }) => ({ values: { title: sessionId === 's1' ? '甲' : sessionId === 's2' ? '乙' : sessionId === 's3' ? '丙' : '丁' } }),
        resolveAgent: async (id) => ({ agent: { steer(msg) { steered.push({ id, msg }) } } }),
      }
    }
    if (key === 'agents') return { get: () => ({ status: 'idle' }) }
  },
  tools: { register(tool) { tools.set(tool.name, tool) } },
  inject(_deps, cb) {
    cb({
      effect(fn) { return fn() },
      webServer: { register(r) { route = r } },
      on(_event, fn) {
        const table = []
        fn(table)
        globalInfo = table[0]?.value
      },
    })
  },
}
plugin.apply(ctx)

async function rpc(op, payload) {
  const body = JSON.stringify({ op, ...payload })
  const req = Readable.from([Buffer.from(body, 'utf8')])
  req.method = 'POST'
  req.headers = { 'x-work-group-token': globalInfo.token }
  return new Promise((resolve, reject) => {
    const res = {
      writeHead(status) { this.status = status },
      end(text) {
        try { resolve(JSON.parse(text)) } catch { reject(new Error('bad json: ' + text)) }
      },
    }
    route.handler(req, res, reject)
  })
}

const out = {}
await rpc('start_meeting', { sessionId: 's1', participants: ['s1', 's2'], agenda: '管理测试议题' })
await tools.get('group_say').execute({ text: '会中发言' }, { agent: { id: 's1' } })
out.end = await rpc('end_meeting', { sessionId: 's1', summary: '纪要' })
let archived = await rpc('archived_meetings', {})
const first = archived.meetings[0]
out.initial = archived.meetings.map((m) => ({ id: m.id, favorite: m.favorite, workspaceId: m.workspaceId }))

out.favorite = await rpc('set_favorite', { workspaceId: 'ws1', meetingId: first.id, favorite: true })
out.afterFavorite = (await rpc('archived_meetings', {})).meetings.map((m) => ({ id: m.id, favorite: m.favorite }))
out.unfavorite = await rpc('set_favorite', { workspaceId: 'ws1', meetingId: first.id, favorite: false })
out.afterUnfavorite = (await rpc('archived_meetings', {})).meetings.map((m) => ({ id: m.id, favorite: m.favorite }))

const legacyRecord = (await rpc('archived_meetings', {})).meetings.find((m) => m.id.startsWith('legacy-'))
out.deleteLegacy = await rpc('delete_archived', { workspaceId: 'ws2', meetingId: legacyRecord.id })
out.afterDeleteLegacy = (await rpc('archived_meetings', {})).meetings.map((m) => m.id)

// restart: remove s2 from workspace members so only s1 remains; then restart should work with s1
rows[0].sessionIds = ['s1']
await rpc('start_meeting', { sessionId: 's1', participants: ['s1', 's2'], agenda: '重启前' })
await rpc('end_meeting', { sessionId: 's1', summary: '' })
const second = (await rpc('archived_meetings', {})).meetings.find((m) => m.workspaceId === 'ws1')
out.restartWhoseMembersGone = await rpc('restart_archived', { workspaceId: 'ws1', meetingId: second.id, sessionId: 's1' })
rows[0].sessionIds = ['s1', 's2']
out.restart = await rpc('restart_archived', { workspaceId: 'ws1', meetingId: second.id, sessionId: 's1' })
out.stateAfterRestart = await rpc('state', { sessionId: 's1' })
out.deleteStored = await rpc('delete_archived', { workspaceId: 'ws1', meetingId: second.id })
out.archiveFileAfterDelete = readFileSync(join(ws1, '.dsh-work-group', 'meetings.jsonl'), 'utf8')
out.archivedAfterDelete = (await rpc('archived_meetings', {})).meetings.map((m) => m.id)
out.steered = steered.map((s) => ({ id: s.id, text: s.msg.content?.[0]?.text?.slice(0, 40), hasId: typeof s.msg.id === 'string' && s.msg.id.length > 0, role: s.msg.role }))

console.log(JSON.stringify(out, null, 2))
rmSync(base, { recursive: true, force: true })
