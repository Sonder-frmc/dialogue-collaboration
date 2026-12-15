import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, appendFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const plugin = await import(new URL('../lib/index.js', import.meta.url).href + '?m=' + Date.now())
const base = join(tmpdir(), 'wg-full-test')
rmSync(base, { recursive: true, force: true })
const dirs = {}
for (const name of ['ws1', 'ws2', 'ws3', 'ws4', 'ws5', 'ws6', 'ws7']) {
  dirs[name] = join(base, name)
  mkdirSync(dirs[name], { recursive: true })
}
const emptyMeeting = { active: false, id: '', participants: [], agenda: '', startedAt: 0 }

// ws1: 旧版状态（无 members）+ UTF-8 BOM，等待迁移
mkdirSync(join(dirs.ws1, '.dsh-work-group'), { recursive: true })
writeFileSync(join(dirs.ws1, '.dsh-work-group', 'group.json'), '\uFEFF' + JSON.stringify({ enabled: true }), 'utf8')
// ws2: 显式单成员；t2 未入群
mkdirSync(join(dirs.ws2, '.dsh-work-group'), { recursive: true })
writeFileSync(join(dirs.ws2, '.dsh-work-group', 'group.json'), JSON.stringify({ enabled: true, members: ['t1'], meeting: emptyMeeting }), 'utf8')
// ws3: 停用
mkdirSync(join(dirs.ws3, '.dsh-work-group'), { recursive: true })
writeFileSync(join(dirs.ws3, '.dsh-work-group', 'group.json'), JSON.stringify({ enabled: false, members: ['u1'], meeting: emptyMeeting }), 'utf8')
// ws4: 相对路径（无 group.json）
// ws5: .dsh-work-group 是文件，目录不可写
writeFileSync(join(dirs.ws5, '.dsh-work-group'), 'not a directory', 'utf8')
// ws6: group.json 损坏 + transcript 含坏行、dm、say
mkdirSync(join(dirs.ws6, '.dsh-work-group'), { recursive: true })
writeFileSync(join(dirs.ws6, '.dsh-work-group', 'group.json'), '{bad json', 'utf8')
writeFileSync(join(dirs.ws6, '.dsh-work-group', 'transcript.jsonl'),
  'not json\n' +
  JSON.stringify({ ts: 1, kind: 'dm', from: 'x', fromName: 'X', to: 'y', toName: 'Y', text: 'secret' }) + '\n' +
  JSON.stringify({ ts: 2, kind: 'say', from: 'a', fromName: 'A', text: 'hello' }) + '\n', 'utf8')
// ws7: 停用 + 显式空名单（测开关种子）
mkdirSync(join(dirs.ws7, '.dsh-work-group'), { recursive: true })
writeFileSync(join(dirs.ws7, '.dsh-work-group', 'group.json'), JSON.stringify({ enabled: false, members: [], meeting: emptyMeeting }), 'utf8')

const sessions = {
  s1: { title: '甲', running: false }, s2: { title: '乙', running: true }, s3: { title: '丙', running: false, archived: true },
  s4: { title: '', running: false, blank: true }, s5: { title: '甲组', running: false }, s6: { title: '乙组', running: false },
  s7: { title: '甲', running: false },
  t1: { title: '独立', running: false }, t2: { title: '他群', running: false },
  u1: { title: '未启用会话', running: false }, r1: { title: '相对路径会话', running: false },
  v1: { title: '不可写会话', running: false }, x1: { title: '损坏会话', running: false },
  w1: { title: '种子会话', running: false }, w2: { title: '', running: false, blank: true },
}
const rows = [
  { id: 'ws1', title: '测试项目', path: dirs.ws1, sessionIds: ['s1', 's2', 's3', 's4', 's5', 's6', 's7'] },
  { id: 'ws2', title: '隔离项目', path: dirs.ws2, sessionIds: ['t1', 't2'] },
  { id: 'ws3', title: '停用项目', path: dirs.ws3, sessionIds: ['u1'] },
  { id: 'ws4', title: '相对路径项目', path: 'relative/path', sessionIds: ['r1'] },
  { id: 'ws5', title: '不可写项目', path: dirs.ws5, sessionIds: ['v1'] },
  { id: 'ws6', title: '损坏项目', path: dirs.ws6, sessionIds: ['x1'] },
  { id: 'ws7', title: '种子项目', path: dirs.ws7, sessionIds: ['w1', 'w2'] },
]

const env = {
  tools: new Map(), steered: [], route: null, globalInfo: null,
  busy: new Set(), failResolve: new Set(), steerThrow: new Set(),
  sessionHandlers: [],
}
const ctx = {
  effect(fn) { return fn() },
  on(event, fn) {
    if (event === 'session/event') env.sessionHandlers.push(fn)
    return () => {
      env.sessionHandlers = env.sessionHandlers.filter((item) => item !== fn)
    }
  },
  get(key) {
    if (key === 'workspaceRegistry') return { list: () => rows, archivedSessionIds: Object.keys(sessions).filter((id) => sessions[id].archived) }
    if (key === 'sessionController') {
      return {
        list: async () => ({
          items: Object.entries(sessions).map(([id, def]) => ({
            sessionId: id, running: def.running === true, blank: def.blank === true,
            projections: { values: def.title ? { title: def.title } : {} },
          })),
        }),
        projections: async ({ sessionId }) => {
          const def = sessions[sessionId]
          return { values: def && def.title ? { title: def.title } : {} }
        },
        resolveAgent: async (id) => {
          if (env.failResolve.has(id)) throw new Error('resume failed: session unavailable')
          if (env.busy.has(id)) return { error: { code: 'session/agent-busy', message: '会话正在运行' } }
          return {
            agent: {
              steer(msg) {
                if (env.steerThrow.has(id)) throw new Error('steer failed')
                env.steered.push({ id, msg })
              },
            },
          }
        },
      }
    }
    if (key === 'agents') return { get: (id) => (id === 's2' ? undefined : { status: sessions[id] ? 'idle' : 'idle' }) }
  },
  tools: { register(tool) { env.tools.set(tool.name, tool) } },
  inject(_deps, cb) {
    cb({
      effect(fn) { return fn() },
      webServer: { register(route) { env.route = route } },
      on(_event, fn) { const table = []; fn(table); env.globalInfo = table[0]?.value },
    })
  },
}
plugin.apply(ctx)

async function rpcRaw(opts = {}) {
  const method = opts.method ?? 'POST'
  const headers = opts.headers ?? {}
  if (opts.token !== undefined) headers['x-work-group-token'] = opts.token
  else if (opts.noAuth !== true) headers['x-work-group-token'] = env.globalInfo.token
  let buf
  if (opts.rawBody !== undefined) buf = Buffer.from(opts.rawBody, 'utf8')
  else buf = Buffer.from(JSON.stringify(opts.body ?? {}), 'utf8')
  const req = Readable.from([buf])
  req.method = method
  req.headers = headers
  return new Promise((resolve) => {
    const res = {
      status: 0, headers: {},
      writeHead(status, h) { this.status = status; this.headers = h ?? {} },
      end(text = '') {
        let json = null
        try { json = JSON.parse(text) } catch {}
        resolve({ status: this.status, headers: this.headers, text: String(text), json })
      },
    }
    env.route.handler(req, res, (error) => resolve({ status: 500, headers: {}, text: String(error), json: null }))
  })
}
async function rpc(op, payload = {}, opts = {}) {
  const r = await rpcRaw({ ...opts, body: { op, ...payload } })
  return { ...r, status: r.status, ...(r.json ?? {}) }
}
async function callTool(name, args, sessionId) {
  const tool = env.tools.get(name)
  if (!tool) throw new Error('missing tool ' + name)
  return tool.execute(args, { agent: { id: sessionId } })
}
function emitSession(sessionId, event) {
  for (const handler of env.sessionHandlers) handler({ header: { id: sessionId } }, event)
}
function validate(schema, value, path = 'value') {
  const errors = []
  if (!schema || typeof schema !== 'object') return errors
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { errors.push(path + ' not object'); return errors }
    const props = schema.properties ?? {}
    for (const key of schema.required ?? []) if (!(key in value)) errors.push(path + '.' + key + ' missing')
    if (schema.additionalProperties === false) for (const key of Object.keys(value)) if (!(key in props)) errors.push(path + '.' + key + ' extra')
    for (const [key, sub] of Object.entries(props)) if (key in value) errors.push(...validate(sub, value[key], path + '.' + key))
  } else if (schema.type === 'array') {
    if (!Array.isArray(value)) { errors.push(path + ' not array'); return errors }
    if (schema.items) value.forEach((item, i) => errors.push(...validate(schema.items, item, path + '[' + i + ']')))
  } else if (schema.type === 'string' && typeof value !== 'string') errors.push(path + ' not string')
  else if (schema.type === 'boolean' && typeof value !== 'boolean') errors.push(path + ' not boolean')
  else if (schema.type === 'number' && typeof value !== 'number') errors.push(path + ' not number')
  return errors
}
const results = []
function check(name, cond, detail) {
  results.push({ name, ok: !!cond, detail: cond ? '' : JSON.stringify(detail ?? '') })
  if (!cond) console.log('FAIL:', name, detail ?? '')
}
async function expectThrow(name, fn, part) {
  try {
    const value = await fn()
    check(name, false, { unexpected: value })
  } catch (error) {
    const msg = error?.message ?? String(error)
    check(name, part ? msg.includes(part) : true, msg)
  }
}
async function expectRpcError(name, op, payload, part, opts) {
  const r = await rpc(op, payload, opts)
  check(name, r.status === 400 && r.ok === false && String(r.error ?? '').includes(part), r)
}
function readJsonFile(rel) { return JSON.parse(readFileSync(join(base, rel), 'utf8').replace(/^\uFEFF/, '')) }
function readLines(rel) {
  const p = join(base, rel)
  if (!existsSync(p)) return []
  return readFileSync(p, 'utf8').replace(/^\uFEFF/, '').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
}
function lastSteer() { return env.steered[env.steered.length - 1] }
function steerCount() { return env.steered.length }

// ---------------- 1. 状态迁移 / 启用 / 门禁 ----------------
const st1 = await rpc('state', { sessionId: 's1' })
check('state ws1 ok', st1.ok === true && st1.enabled === true, st1)
check('state ws1 migrated members', JSON.stringify(st1.members.map((m) => m.name)) === JSON.stringify(['甲', '乙', '甲组', '乙组', '甲']), st1.members)
check('state ws1 candidates excludes archived/blank', st1.candidates.length === 0, st1.candidates)
check('state ws1 blank excluded from members', !st1.members.some((m) => m.id === 's4'), st1.members)
check('state ws1 transcript hides dm', Array.isArray(st1.transcript) && st1.transcript.length === 0, st1.transcript)
check('state file migrated explicit', Array.isArray(readJsonFile('ws1/.dsh-work-group/group.json').members) && readJsonFile('ws1/.dsh-work-group/group.json').members.length === 5, readJsonFile('ws1/.dsh-work-group/group.json'))
const st2 = await rpc('state', { sessionId: 't1' })
check('state ws2 members/candidates', st2.members.length === 1 && st2.members[0].name === '独立' && st2.candidates.length === 1 && st2.candidates[0].name === '他群', st2)
const st3 = await rpc('state', { sessionId: 'u1' })
check('state ws3 disabled', st3.ok === true && st3.enabled === false, st3)
const st6 = await rpc('state', { sessionId: 'x1' })
check('state ws6 corrupt json -> disabled, no crash', st6.ok === true && st6.enabled === false, st6)
check('state ws6 bad transcript line skipped + dm hidden', st6.transcript.length === 1 && st6.transcript[0].text === 'hello', st6.transcript)
const st4 = await rpc('state', { sessionId: 'r1' })
check('state ws4 relative path no crash', st4.ok === true, st4)
check('state ws5 unwritable no crash', (await rpc('state', { sessionId: 'v1' })).ok === true, null)

await expectThrow('tool group_members disabled workspace', () => callTool('group_members', {}, 'u1'), '还没有切换为工作群')
await expectThrow('tool group_members non-member', () => callTool('group_members', {}, 't2'), '你不在这个工作群里')
await expectThrow('tool group_members no workspace', () => callTool('group_members', {}, 'zz'), '不属于任何工作区')
await expectThrow('tool group_say no meeting', () => callTool('group_say', { text: 'hi' }, 's1'), '现在没有会议')

// ---------------- 2. DM 全态 + 名称风控 ----------------
const dm1 = await callTool('group_dm', { to: '乙', text: 'hi' }, 's1')
check('dm by exact title', dm1.delivered === true && dm1.to === '乙', dm1)
const dmMsg = lastSteer()
check('dm steered target and shape', dmMsg.id === 's2' && dmMsg.msg.role === 'user' && typeof dmMsg.msg.id === 'string' && dmMsg.msg.id.length > 0 && dmMsg.msg.content[0].text.includes('【工作群·私信】甲 对你说：\nhi'), dmMsg)
check('dm source relay', dmMsg.msg.source?.kind === 'agent-message' && dmMsg.msg.source?.form === 'relay' && dmMsg.msg.source?.senderSessionId === 's1', dmMsg.msg.source)
check('dm recorded, hidden from panel transcript', readLines('ws1/.dsh-work-group/transcript.jsonl').some((e) => e.kind === 'dm' && e.text === 'hi') && (await rpc('state', { sessionId: 's1' })).transcript.length === 0, null)
await expectThrow('dm duplicate exact name', () => callTool('group_dm', { to: '甲', text: 'x' }, 's1'), '都叫「甲」')
await expectThrow('dm partial ambiguous', () => callTool('group_dm', { to: '组', text: 'x' }, 's1'), '可能指')
await expectThrow('dm id-like rejected (session-)', () => callTool('group_dm', { to: 'session-s2', text: 'x' }, 's1'), '不要使用会话 id')
await expectThrow('dm id-like rejected (hex)', () => callTool('group_dm', { to: '0123456789abcdef0123456789abcdef', text: 'x' }, 's1'), '不要使用会话 id')
await expectThrow('dm empty to', () => callTool('group_dm', { to: '  ', text: 'x' }, 's1'), '请')
await expectThrow('dm unknown name', () => callTool('group_dm', { to: '不存在', text: 'x' }, 's1'), '群里没有')
await expectThrow('dm archived session not addressable', () => callTool('group_dm', { to: '丙', text: 'x' }, 's1'), '群里没有')
await expectThrow('dm cross-workspace name unreachable', () => callTool('group_dm', { to: '他群', text: 'x' }, 's1'), '群里没有')
await expectThrow('dm self rejected', () => callTool('group_dm', { to: '独立', text: 'x' }, 't1'), '不能给自己发私信')
await expectThrow('dm empty text', () => callTool('group_dm', { to: '乙组', text: '  ' }, 's1'), 'text 不能为空')
await expectThrow('dm text too long', () => callTool('group_dm', { to: '乙组', text: 'x'.repeat(4001) }, 's1'), '太长了')
const dm2 = await callTool('group_dm', { to: '甲组', text: 'ok' }, 's1')
check('dm exact unique 甲组', dm2.delivered === true && dm2.to === '甲组' && lastSteer().id === 's5', dm2)
const gmOut = await callTool('group_members', {}, 's1')
check('tool output schema group_members', validate(env.tools.get('group_members').output.schema, gmOut).length === 0, validate(env.tools.get('group_members').output.schema, gmOut))
check('tool output schema group_dm', validate(env.tools.get('group_dm').output.schema, dm2).length === 0, dm2)
check('group_members caller marker', gmOut.members.filter((m) => m.isCaller).length === 1 && gmOut.members.find((m) => m.isCaller).name === '甲', gmOut)

// ---------------- 3. 成员管理 RPC ----------------
await expectRpcError('add blank member rejected', 'add_member', { sessionId: 's1', memberId: 's4' }, '还没有消息')
await expectRpcError('add archived member rejected', 'add_member', { sessionId: 's1', memberId: 's3' }, '找不到这个工作区里的会话')
await expectRpcError('add existing member rejected', 'add_member', { sessionId: 's1', memberId: 's1' }, '已经在群里')
await expectRpcError('add unknown member rejected', 'add_member', { sessionId: 's1', memberId: 'nope' }, '找不到')
await expectRpcError('add missing memberId rejected', 'add_member', { sessionId: 's1' }, '缺少')
await expectRpcError('remove non-member rejected', 'remove_member', { sessionId: 's1', memberId: 't1' }, '不在群里')
await expectRpcError('add member disabled workspace rejected', 'add_member', { sessionId: 'u1', memberId: 'u1' }, '还不是工作群')
const kick = await rpc('remove_member', { sessionId: 's1', memberId: 's7' })
check('kick member ok', kick.ok === true && kick.removed === 's7', kick)
const stAfterKick = await rpc('state', { sessionId: 's1' })
check('kicked member moved to candidates', stAfterKick.members.length === 4 && stAfterKick.candidates.some((c) => c.id === 's7'), stAfterKick)
const pull = await rpc('add_member', { sessionId: 's1', memberId: 's7' })
check('pull member back ok', pull.ok === true && pull.added === 's7', pull)
check('state file persisted roster', JSON.stringify(readJsonFile('ws1/.dsh-work-group/group.json').members) === JSON.stringify(['s1', 's2', 's5', 's6', 's7']), readJsonFile('ws1/.dsh-work-group/group.json'))
await expectRpcError('toggle relative path rejected', 'toggle', { workspaceId: 'ws4', enabled: true, sessionId: 'r1' }, '工作区路径不可写')
await expectRpcError('toggle unwritable rejected', 'toggle', { workspaceId: 'ws5', enabled: true, sessionId: 'v1' }, '工作区路径不可写')
await expectRpcError('toggle unknown workspace rejected', 'toggle', { workspaceId: 'nope', enabled: true }, '找不到这个工作区')

// 种子逻辑：停用+空名单，开启时只拉当前会话
const seedOn = await rpc('toggle', { workspaceId: 'ws7', enabled: true, sessionId: 'w1' })
const seedState = await rpc('state', { sessionId: 'w1' })
check('toggle seeds caller when roster empty', seedOn.ok === true && seedState.members.length === 1 && seedState.members[0].id === 'w1', seedState)
await rpc('toggle', { workspaceId: 'ws7', enabled: false, sessionId: 'w1' })
writeFileSync(join(dirs.ws7, '.dsh-work-group', 'group.json'), JSON.stringify({ enabled: false, members: [], meeting: emptyMeeting }), 'utf8')
const seedBlank = await rpc('toggle', { workspaceId: 'ws7', enabled: true, sessionId: 'w2' })
const seedBlankState = await rpc('state', { sessionId: 'w1' })
check('toggle does not seed blank caller', seedBlank.ok === true && seedBlankState.members.length === 0, seedBlankState)
await expectThrow('seeded-empty group tool rejects caller', () => callTool('group_members', {}, 'w1'), '你不在这个工作群里')

// 停用清会议、保留成员
const off = await rpc('toggle', { workspaceId: 'ws2', enabled: false })
const st2off = await rpc('state', { sessionId: 't1' })
check('toggle off keeps members', off.ok === true && st2off.enabled === false && st2off.members.length === 1, st2off)
await expectThrow('toggle off blocks tools', () => callTool('group_members', {}, 't1'), '还没有切换为工作群')
await rpc('toggle', { workspaceId: 'ws2', enabled: true })

// ---------------- 4. 会议全态（ws1） ----------------
emitSession('s1', {
  type: 'assistant/message', time: Date.now(),
  data: { message: { content: [{ type: 'text', text: '会前不记录' }] } },
})
check('meeting sync ignores events before meeting starts', !readLines('ws1/.dsh-work-group/transcript.jsonl').some((e) => e.text === '会前不记录'), null)
const start1 = await rpc('start_meeting', { sessionId: 's1', participants: ['s1', 's2', 's3', 's9', 's2'], agenda: '  复盘  ' })
check('start meeting filters/dedupes participants', start1.ok === true && JSON.stringify(start1.meeting.participants) === JSON.stringify(['s1', 's2']) && start1.meeting.agenda === '复盘' && start1.meeting.active === true && start1.meeting.id.startsWith('m-'), start1)
check('start meeting notifies all participants including caller once', env.steered.filter((s) => s.id === 's2' && s.msg.content[0].text.includes('用户召集开会')).length === 1 && env.steered.filter((s) => s.id === 's1' && s.msg.content[0].text.includes('用户召集开会')).length === 1, env.steered.slice(-4))
check('start meeting source user', lastSteer().msg.source?.kind === 'user', lastSteer().msg.source)
await expectRpcError('start meeting with none valid rejected', 'start_meeting', { sessionId: 't1', participants: ['t2', 'zzz'] }, '至少选择一个成员')
await expectRpcError('start meeting while active rejected', 'start_meeting', { sessionId: 's1', participants: ['s1'], agenda: '第二场' }, '已经有会议')
const say1 = await callTool('group_say', { text: '我来说' }, 's1')
check('group_say ok', say1.said === true && say1.recipients === 1, say1)
check('group_say steered only to other participant (relay)', lastSteer().id === 's2' && lastSteer().msg.content[0].text.includes('【工作群·会议】甲 说：\n我来说') && lastSteer().msg.source?.senderSessionId === 's1', lastSteer())
await expectThrow('group_say non-participant rejected', () => callTool('group_say', { text: 'x' }, 's5'), '不在这次会议的参与名单里')
await expectThrow('group_say empty text', () => callTool('group_say', { text: '' }, 's1'), '不能为空')
const addMeet = await rpc('add_meeting_member', { sessionId: 's1', memberId: 's5' })
check('add meeting member ok', addMeet.ok === true && addMeet.meeting.participants.includes('s5'), addMeet)
check('add meeting member notified target', lastSteer().id === 's5' && lastSteer().msg.content[0].text.includes('把你拉进了会议'), lastSteer())
const before = steerCount()
const addAgain = await rpc('add_meeting_member', { sessionId: 's1', memberId: 's5' })
check('add meeting member idempotent (no extra notify)', addAgain.ok === true && steerCount() === before, { before, after: steerCount(), addAgain })
await expectRpcError('add meeting member archived rejected', 'add_meeting_member', { sessionId: 's1', memberId: 's3' }, '找不到这位成员')
const us1 = await rpc('user_say', { sessionId: 's1', text: '大家好' })
check('user_say during meeting targets all participants including caller', us1.ok === true && us1.delivered === 3 && us1.failures.length === 0 && env.steered.filter((s) => s.id === 's1' && s.msg.content[0].text.includes('用户说')).length === 1, us1)
await expectRpcError('user_say empty rejected', 'user_say', { sessionId: 's1', text: ' ' }, '不能为空')
await expectRpcError('user_say too long rejected', 'user_say', { sessionId: 's1', text: 'x'.repeat(4001) }, '太长了')
const rmMeet = await rpc('remove_member', { sessionId: 's1', memberId: 's2' })
check('remove member also removes from meeting', rmMeet.ok === true && (await rpc('state', { sessionId: 's1' })).meeting.participants.join(',') === 's1,s5', rmMeet)
const baseTime = Date.now() + 100
emitSession('s1', {
  type: 'user/message', time: baseTime,
  data: { role: 'user', content: [{ type: 'text', text: '我在对话里直接说' }], source: { kind: 'user' } },
})
emitSession('s1', {
  type: 'user/message', time: baseTime + 1,
  data: { role: 'user', content: [{ type: 'text', text: '【工作群】用户说：\n大家好' }], source: { kind: 'user' } },
})
emitSession('s5', {
  type: 'user/message', time: baseTime + 2,
  data: { role: 'user', content: [{ type: 'text', text: '群消息不应重复' }], source: { kind: 'agent-message', form: 'relay', senderSessionId: 's1' } },
})
emitSession('s5', {
  type: 'assistant/message', time: baseTime + 3,
  data: { message: { content: [{ type: 'text', text: '助手自动回复' }] } },
})
emitSession('s6', {
  type: 'assistant/message', time: baseTime + 4,
  data: { message: { content: [{ type: 'text', text: '非参会不应记录' }] } },
})
emitSession('s1', {
  type: 'assistant/message', time: baseTime + 5,
  data: { message: { content: [{ type: 'text', text: '我来说' }] } },
})
emitSession('s1', {
  type: 'assistant/message', time: baseTime + 6,
  data: { message: { content: [{ type: 'tool_use', id: 't1', name: 'group_say', input: {} }] } },
})
const liveSync = await rpc('state', { sessionId: 's1' })
check('meeting auto-syncs participants user and assistant messages',
  liveSync.transcript.some((e) => e.kind === 'user' && e.text === '我在对话里直接说') &&
  liveSync.transcript.some((e) => e.kind === 'say' && e.from === '甲组' && e.text === '助手自动回复'),
  liveSync.transcript)
check('meeting auto-sync skips work-group notices, non-participants, and duplicates',
  !liveSync.transcript.some((e) => e.text.startsWith('【工作群')) &&
  !liveSync.transcript.some((e) => e.text === '群消息不应重复') &&
  !liveSync.transcript.some((e) => e.text === '非参会不应记录') &&
  liveSync.transcript.filter((e) => e.kind === 'say' && e.from === '甲' && e.text === '我来说').length === 1,
  liveSync.transcript)
const end1 = await rpc('end_meeting', { sessionId: 's1', summary: '纪要E' })
check('end meeting ok + inactive', end1.ok === true && end1.meeting.active === false && end1.failures.length === 0, end1)
check('end meeting notifies caller and remaining participants', env.steered.filter((s) => s.id === 's1' && s.msg.content[0].text.includes('会议结束')).length === 1 && env.steered.filter((s) => s.id === 's5' && s.msg.content[0].text.includes('会议结束')).length === 1, env.steered.slice(-6))
const archiveAfterEnd = await rpc('archived_meetings', {})
const rec1 = archiveAfterEnd.meetings.find((m) => m.id === start1.meeting.id)
  check('end meeting archived with messages/participants', rec1 && rec1.summary === '纪要E' && rec1.agenda === '复盘' && rec1.messages.length === 5 && rec1.messages.some((m) => m.text === '我在对话里直接说') && rec1.messages.some((m) => m.text === '助手自动回复') && rec1.participants.map((p) => p.id).join(',') === 's1,s5', rec1)
emitSession('s1', {
  type: 'assistant/message', time: Date.now() + 10,
  data: { message: { content: [{ type: 'text', text: '散会后不记录' }] } },
})
check('meeting sync ignores events after meeting ended', !readLines('ws1/.dsh-work-group/transcript.jsonl').some((e) => e.text === '散会后不记录'), null)
check('end meeting transcript cleaned (dm retained, meeting gone)', readLines('ws1/.dsh-work-group/transcript.jsonl').every((e) => e.meetingId !== start1.meeting.id) && readLines('ws1/.dsh-work-group/transcript.jsonl').some((e) => e.kind === 'dm'), readLines('ws1/.dsh-work-group/transcript.jsonl'))
const endAgain = await rpc('end_meeting', { sessionId: 's1' })
check('end meeting idempotent', endAgain.ok === true && endAgain.meeting.active === false, endAgain)
// 无会议时 user_say 应被拒绝（风控）
await expectRpcError('user_say without meeting rejected', 'user_say', { sessionId: 's1', text: 'no meeting' }, '没有会议')
// 主动归档
const active2 = await rpc('start_meeting', { sessionId: 's1', participants: ['s1', 's6'], agenda: '主动归档' })
await callTool('group_say', { text: '会中' }, 's1')
const arcActive = await rpc('archive_records', { sessionId: 's1' })
check('archive_records active archives and clears', arcActive.ok === true && arcActive.archived === 1 && (await rpc('state', { sessionId: 's1' })).meeting.active === false && readLines('ws1/.dsh-work-group/transcript.jsonl').length === 0, arcActive)
// 旧版 transcript（无 meetingId）+ 坏行 + BOM
writeFileSync(join(dirs.ws1, '.dsh-work-group', 'transcript.jsonl'),
  '\uFEFF' + JSON.stringify({ ts: 1700000000000, kind: 'meeting-start', from: 'user', fromName: '用户', text: '旧议题' }) + '\n' +
  'garbage line\n' +
  JSON.stringify({ ts: 1700000001000, kind: 'say', from: 's1', fromName: '甲', participants: ['s1', 's2'], text: '旧发言' }) + '\n' +
  JSON.stringify({ ts: 1700000002000, kind: 'meeting-end', from: 'user', fromName: '用户', text: '旧纪要' }) + '\n', 'utf8')
const arcLegacy = await rpc('archive_records', { sessionId: 's1' })
const archivedNow = await rpc('archived_meetings', {})
const legacyRec = archivedNow.meetings.find((m) => m.id === 'legacy-1700000000000')
check('archive legacy transcript', arcLegacy.ok === true && arcLegacy.archived === 1 && legacyRec && legacyRec.summary === '旧纪要' && legacyRec.messages.length === 1, { arcLegacy, legacyRec })
const arcAgain = await rpc('archive_records', { sessionId: 's1' })
check('archive_records dedupes archived', arcAgain.ok === true && arcAgain.archived === 0, arcAgain)

// 投递失败注入
await rpc('add_member', { sessionId: 's1', memberId: 's2' })
env.failResolve.add('s2')
await expectThrow('dm target resolve failure', () => callTool('group_dm', { to: '乙', text: 'fail' }, 's1'), '目标会话不可用')
env.failResolve.delete('s2')
const dmCountBefore = readLines('ws1/.dsh-work-group/transcript.jsonl').filter((e) => e.kind === 'dm').length
check('failed dm not recorded', dmCountBefore === 0, dmCountBefore)
env.busy.add('s2')
await expectThrow('dm target busy error', () => callTool('group_dm', { to: '乙', text: 'busy' }, 's1'), '会话正在运行')
env.busy.delete('s2')
const meetFail = await rpc('start_meeting', { sessionId: 's1', participants: ['s1', 's2'], agenda: '失败注入' })
env.busy.add('s2')
const sayFail = await callTool('group_say', { text: '发不出去' }, 's1').then(() => null, (e) => e)
check('group_say reports failures but records', sayFail && String(sayFail.message).includes('1 个成员没收到') && readLines('ws1/.dsh-work-group/transcript.jsonl').some((e) => e.kind === 'say' && e.text === '发不出去'), String(sayFail?.message))
const endFail = await rpc('end_meeting', { sessionId: 's1', summary: '部分失败' })
check('end meeting reports failures but archives', endFail.ok === true && endFail.failures.length === 1 && endFail.meeting.active === false, endFail)
env.busy.delete('s2')

// 最后一人离会 -> 会议自动结束（ws2）
await rpc('add_member', { sessionId: 't1', memberId: 't2' })
const tMeet = await rpc('start_meeting', { sessionId: 't1', participants: ['t1'], agenda: '单人会' })
const tKick = await rpc('remove_member', { sessionId: 't1', memberId: 't1' })
const tState = await rpc('state', { sessionId: 't1' })
check('removing last meeting participant closes meeting', tMeet.ok === true && tKick.ok === true && tState.meeting.active === false && tState.members.length === 1 && tState.members[0].id === 't2', { tMeet, tKick, tState })

// 关闭工作群时会议被清空（ws7）
await rpc('toggle', { workspaceId: 'ws7', enabled: false, sessionId: 'w1' })
await rpc('toggle', { workspaceId: 'ws7', enabled: true, sessionId: 'w1' })
const wMeet = await rpc('start_meeting', { sessionId: 'w1', participants: ['w1'], agenda: 'x' })
const wOff = await rpc('toggle', { workspaceId: 'ws7', enabled: false })
const wState = await rpc('state', { sessionId: 'w1' })
check('toggle off clears meeting but keeps members', wMeet.ok === true && wOff.ok === true && wState.enabled === false && wState.meeting.active === false && wState.members.length === 1, wState)

// ---------------- 5. 归档管理 ----------------
await expectRpcError('favorite missing meetingId rejected', 'set_favorite', { workspaceId: 'ws1' }, '缺少会议 id')
await expectRpcError('favorite unknown workspace rejected', 'set_favorite', { workspaceId: 'nope', meetingId: 'x' }, '找不到这个工作区')
const fav = await rpc('set_favorite', { workspaceId: 'ws1', meetingId: start1.meeting.id, favorite: true })
check('favorite set true', fav.ok === true && fav.favorite === true, fav)
check('archived_meetings marks favorite', (await rpc('archived_meetings', {})).meetings.find((m) => m.id === start1.meeting.id)?.favorite === true, null)
const unfav = await rpc('set_favorite', { workspaceId: 'ws1', meetingId: start1.meeting.id, favorite: false })
check('favorite unset', unfav.ok === true && unfav.favorite === false, unfav)
await expectRpcError('delete missing meetingId rejected', 'delete_archived', { workspaceId: 'ws1' }, '缺少会议 id')
const del = await rpc('delete_archived', { workspaceId: 'ws1', meetingId: start1.meeting.id })
check('delete archived ok', del.ok === true && del.deleted === true, del)
check('deleted archive hidden from list', !(await rpc('archived_meetings', {})).meetings.some((m) => m.id === start1.meeting.id), null)
check('deleted marker persisted', readJsonFile('ws1/.dsh-work-group/deleted.json').includes(start1.meeting.id), readJsonFile('ws1/.dsh-work-group/deleted.json'))
const delMissing = await rpc('delete_archived', { workspaceId: 'ws1', meetingId: 'never-existed' })
check('delete missing record is idempotent', delMissing.ok === true && delMissing.deleted === true, delMissing)
// 重启归档会议
const activeNow = await rpc('start_meeting', { sessionId: 's1', participants: ['s1'], agenda: '占用中' })
await expectRpcError('restart while meeting active rejected', 'restart_archived', { workspaceId: 'ws1', meetingId: active2.meeting.id, sessionId: 's1' }, '已经有会议在进行中')
await rpc('end_meeting', { sessionId: 's1' })
await expectRpcError('restart missing meetingId rejected', 'restart_archived', { workspaceId: 'ws1', sessionId: 's1' }, '缺少会议 id')
await expectRpcError('restart unknown record rejected', 'restart_archived', { workspaceId: 'ws1', meetingId: 'zzz', sessionId: 's1' }, '找不到这条归档会议')
// 写入一条原成员已不在群里的旧归档（ws2）
appendFileSync(join(dirs.ws2, '.dsh-work-group', 'meetings.jsonl'), JSON.stringify({
  id: 'gone-meeting', workspaceId: 'ws2', workspaceTitle: '隔离项目', date: '2026-01-01', startedAt: 1, endedAt: 2,
  agenda: '旧会', summary: '', participants: [{ id: 'gone-1', name: '不在' }], messages: [],
}) + '\n', 'utf8')
await expectRpcError('restart with all participants gone rejected', 'restart_archived', { workspaceId: 'ws2', meetingId: 'gone-meeting', sessionId: 't1' }, '都')
// 重启只保留仍在群里的成员
appendFileSync(join(dirs.ws2, '.dsh-work-group', 'meetings.jsonl'), JSON.stringify({
  id: 'partial-meeting', workspaceId: 'ws2', workspaceTitle: '隔离项目', date: '2026-01-01', startedAt: 3, endedAt: 4,
  agenda: '重启议题'.repeat(200), summary: '', participants: [{ id: 't2', name: '他群' }, { id: 'gone-2', name: '不在' }], messages: [],
}) + '\n', 'utf8')
const restart = await rpc('restart_archived', { workspaceId: 'ws2', meetingId: 'partial-meeting', sessionId: 't1' })
check('restart archived keeps current members, trims agenda', restart.ok === true && restart.meeting.active === true && JSON.stringify(restart.meeting.participants) === JSON.stringify(['t2']) && restart.meeting.agenda.length === 500, restart)
check('restart archived notifies participants except caller', lastSteer().id === 't2' && lastSteer().msg.content[0].text.includes('用户重启了一场会议'), lastSteer())
await rpc('end_meeting', { sessionId: 't1' })

// ---------------- 6. HTTP / 鉴权 / 请求风控 ----------------
const httpGet = await rpcRaw({ method: 'GET', body: { op: 'state' } })
check('http GET 405 allow POST', httpGet.status === 405 && httpGet.headers.allow === 'POST', httpGet)
check('http missing token 401', (await rpcRaw({ noAuth: true, body: { op: 'state', sessionId: 's1' } })).status === 401, null)
check('http wrong token 401', (await rpcRaw({ token: 'x', body: { op: 'state', sessionId: 's1' } })).status === 401, null)
check('http wrong-length token 401', (await rpcRaw({ token: 'a'.repeat(100), body: { op: 'state', sessionId: 's1' } })).status === 401, null)
const badJson = await rpcRaw({ rawBody: '{bad' })
check('http malformed json 400', badJson.status === 400 && badJson.json?.ok === false && String(badJson.json.error).includes('bad-request'), badJson)
const big = await rpcRaw({ rawBody: JSON.stringify({ op: 'state', junk: 'x'.repeat(300 * 1024) }) })
check('http oversized body 400', big.status === 400 && String(big.json?.error).includes('body too large'), big.status)
const emptyOp = await rpcRaw({ rawBody: '' })
check('http empty body -> unknown op 400', emptyOp.status === 400 && String(emptyOp.json?.error).includes('未知操作'), emptyOp)
await expectRpcError('rpc unknown op rejected', 'nope', {}, '未知操作')
await expectRpcError('rpc state missing session rejected', 'state', {}, '不属于任何工作区')
await expectRpcError('rpc state unknown session rejected', 'state', { sessionId: 'zz' }, '不属于任何工作区')
await expectRpcError('rpc workspace_state unknown rejected', 'workspace_state', { workspaceId: 'nope' }, '找不到这个工作区')
const okResp = await rpc('state', { sessionId: 's1' })
check('http response does not leak token', !JSON.stringify(okResp).includes(env.globalInfo.token) && !okResp.text?.includes?.(env.globalInfo.token), null)

// ---------------- 6b. Star 提示一次性标记（宿主端持久化） ----------------
const oldDshHome = process.env.DSH_HOME
const fakeDshHome = join(base, 'dsh-home')
process.env.DSH_HOME = fakeDshHome
const star1 = await rpc('claim_star_prompt', {})
check('star prompt first claim shows', star1.ok === true && star1.show === true, star1)
const star2 = await rpc('claim_star_prompt', {})
check('star prompt second claim hidden (persisted)', star2.ok === true && star2.show === false, star2)
check('star prompt marker file written', existsSync(join(fakeDshHome, 'dialogue-collaboration', 'star-prompt.json')), null)
process.env.DSH_HOME = join(dirs.ws5, '.dsh-work-group')
const star3 = await rpc('claim_star_prompt', {})
check('star prompt fails closed when marker unwritable', star3.ok === true && star3.show === false, star3)
if (oldDshHome === undefined) delete process.env.DSH_HOME
else process.env.DSH_HOME = oldDshHome

// ---------------- 7. 全局不变量 ----------------
const allSteersOk = env.steered.every(({ msg }) =>
  typeof msg?.id === 'string' && msg.id.length > 0 && msg.role === 'user' &&
  Array.isArray(msg.content) && msg.content.length > 0 && msg.content.every((c) => c?.type === 'text' && typeof c.text === 'string' && c.text.length > 0) &&
  msg.source && typeof msg.source.kind === 'string')
check('all steered messages carry id/role/content/source', allSteersOk, env.steered.filter(({ msg }) => !(typeof msg?.id === 'string' && msg.id.length > 0 && msg.role === 'user')).slice(0, 2))
const schemaErrors =
  validate(env.tools.get('group_members').output.schema, gmOut).concat(validate(env.tools.get('group_dm').output.schema, dm2), validate(env.tools.get('group_say').output.schema, say1))
check('tool output schemas valid', schemaErrors.length === 0, schemaErrors)

const failed = results.filter((r) => !r.ok)
console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed }, null, 2))
rmSync(base, { recursive: true, force: true })
if (failed.length > 0) process.exitCode = 1
