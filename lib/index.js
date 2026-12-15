/**
 * 工作群（Work Group）宿主插件。
 *
 * 把同一工作区里被拉进群的会话当作一个群：
 * - 只有用户显式启用（切换为「工作群」）的工作区才有群能力；未启用的工作区里，
 *   三个工具一律拒绝调用，跨工作区也无法寻址。
 * - 三个工具：group_members（看成员）、group_dm（私信）、group_say（会议发言）。
 * - 面板通过 `/__work-group/rpc` 读取成员与会议状态，并以用户身份发言。
 *
 * 状态与会议记录写在目标工作区目录下的 `.dsh-work-group/`。
 */

import { randomBytes, randomUUID } from 'node:crypto'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'

export const name = 'dialogue-collaboration'
export const inject = ['tools', 'sessionController', 'workspaceRegistry']

const ROUTE_PATH = '/__work-group/rpc'
const TOKEN_HEADER = 'x-work-group-token'
const BROWSER_GLOBAL = '__DSH_WORK_GROUP__'
const STATE_DIR = '.dsh-work-group'
const STATE_FILE = 'group.json'
const TRANSCRIPT_FILE = 'transcript.jsonl'
const ARCHIVE_FILE = 'meetings.jsonl'
const FAVORITES_FILE = 'favorites.json'
const DELETED_FILE = 'deleted.json'
const MAX_TEXT = 4000
const TITLE_TTL_MS = 15000
const DEDUPE_WINDOW_MS = 2000
const MEETING_MESSAGE_KINDS = new Set(['say', 'user', 'meeting-add'])
const MEETING_RECORD_KINDS = new Set(['meeting-start', 'meeting-end', 'meeting-add', 'say', 'user'])

// ---------------------------------------------------------------------------
// 服务与工作区
// ---------------------------------------------------------------------------

/** 服务目录里取服务；缺少该服务时返回 undefined 而不是抛出。 */
function serviceOf(ctx, key) {
  try {
    return typeof ctx.get === 'function' ? ctx.get(key) : undefined
  } catch {
    return undefined
  }
}

function registryOf(ctx) {
  return serviceOf(ctx, 'workspaceRegistry')
}

function workspaceRows(ctx) {
  const registry = registryOf(ctx)
  if (!registry || typeof registry.list !== 'function') return []
  try {
    const rows = registry.list()
    return Array.isArray(rows) ? rows : []
  } catch {
    return []
  }
}

function archivedSet(ctx) {
  const registry = registryOf(ctx)
  const archived = registry ? registry.archivedSessionIds : undefined
  return new Set(Array.isArray(archived) ? archived : [])
}

function memberIdsOf(row) {
  const raw = row ? row.sessionIds ?? row.sessions ?? row.members : undefined
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => (typeof item === 'string' ? item : item?.id ?? item?.sessionId))
    .filter((id) => typeof id === 'string' && id.length > 0)
}

function workspaceOfSession(ctx, sessionId) {
  if (typeof sessionId !== 'string' || sessionId === '') return null
  for (const row of workspaceRows(ctx)) {
    if (memberIdsOf(row).includes(sessionId)) return row
  }
  return null
}

function workspaceById(ctx, workspaceId) {
  if (typeof workspaceId !== 'string' || workspaceId === '') return null
  return workspaceRows(ctx).find((row) => row?.id === workspaceId) ?? null
}

function workspaceTitle(row) {
  return typeof row?.title === 'string' && row.title.trim() !== '' ? row.title.trim() : String(row?.id ?? '')
}

function isWorkspaceSession(ctx, row, sessionId) {
  if (typeof sessionId !== 'string' || sessionId === '') return false
  return memberIdsOf(row).includes(sessionId) && !archivedSet(ctx).has(sessionId)
}

function stateDirOf(row) {
  const path = row && typeof row.path === 'string' ? row.path : ''
  if (path === '' || !isAbsolute(path)) return null
  return join(path, STATE_DIR)
}

function starPromptFile() {
  const configured = process.env?.DSH_HOME
  const base = typeof configured === 'string' && isAbsolute(configured) ? configured : join(homedir(), '.dsh')
  return join(base, 'dialogue-collaboration', 'star-prompt.json')
}

/** 跨工作区、跨重启只允许提示一次；写标记失败则不提示（fail-closed）。 */
function claimStarPromptOnce() {
  const file = starPromptFile()
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    if (parsed && parsed.shown === true) return false
  } catch {
    // 文件不存在或损坏：按未提示处理，下面会重新写入。
  }
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify({ shown: true, at: Date.now() }) + '\n')
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// 文件读写
// ---------------------------------------------------------------------------

function readJsonLines(dir, file) {
  if (dir === null) return []
  try {
    return readFileSync(join(dir, file), 'utf8')
      .replace(/^\uFEFF/, '')
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => {
        try {
          return JSON.parse(line)
        } catch {
          return null
        }
      })
      .filter((entry) => entry && typeof entry === 'object')
  } catch {
    return []
  }
}

function writeJsonLines(dir, file, records) {
  if (dir === null) return false
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(
      join(dir, file),
      records.map((record) => JSON.stringify(record)).join('\n') + (records.length > 0 ? '\n' : ''),
      'utf8',
    )
    return true
  } catch {
    return false
  }
}

function readJsonFile(dir, file, fallback) {
  if (dir === null) return fallback
  try {
    return JSON.parse(readFileSync(join(dir, file), 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    return fallback
  }
}

function writeJsonFile(dir, file, value) {
  if (dir === null) return false
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, file), JSON.stringify(value), 'utf8')
    return true
  } catch {
    return false
  }
}

function readAllTranscript(dir) {
  return readJsonLines(dir, TRANSCRIPT_FILE)
}

function writeTranscript(dir, entries) {
  return writeJsonLines(dir, TRANSCRIPT_FILE, entries)
}

function readTranscript(dir, limit = 120) {
  return readAllTranscript(dir).slice(-limit)
}

function recordTranscript(dir, entry) {
  if (dir === null) return
  try {
    mkdirSync(dir, { recursive: true })
    appendFileSync(join(dir, TRANSCRIPT_FILE), JSON.stringify({ ts: Date.now(), ...entry }) + '\n', 'utf8')
  } catch {
    // 记录失败不影响消息投递。
  }
}

function readArchived(dir) {
  return readJsonLines(dir, ARCHIVE_FILE)
}

function appendArchive(dir, record) {
  if (dir === null) return false
  try {
    mkdirSync(dir, { recursive: true })
    appendFileSync(join(dir, ARCHIVE_FILE), JSON.stringify(record) + '\n', 'utf8')
    return true
  } catch {
    return false
  }
}

function writeArchive(dir, records) {
  return writeJsonLines(dir, ARCHIVE_FILE, records)
}

function readIdSet(dir, file) {
  const value = readJsonFile(dir, file, [])
  return new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [])
}

function writeIdSet(dir, file, ids) {
  return writeJsonFile(dir, file, [...ids])
}

// ---------------------------------------------------------------------------
// 群状态
// ---------------------------------------------------------------------------

function emptyMeeting() {
  return { active: false, id: '', participants: [], agenda: '', startedAt: 0 }
}

function defaultState() {
  return { enabled: false, members: [], meeting: emptyMeeting() }
}

function normalizeState(parsed) {
  const state = defaultState()
  if (!parsed || typeof parsed !== 'object') return state
  state.enabled = parsed.enabled === true
  state.members = Array.isArray(parsed.members)
    ? parsed.members.filter((id) => typeof id === 'string' && id !== '')
    : null
  const meeting = parsed.meeting
  if (meeting && typeof meeting === 'object') {
    state.meeting = {
      active: meeting.active === true,
      id: typeof meeting.id === 'string' ? meeting.id : '',
      participants: Array.isArray(meeting.participants) ? meeting.participants.filter((id) => typeof id === 'string') : [],
      agenda: typeof meeting.agenda === 'string' ? meeting.agenda : '',
      startedAt: Number.isFinite(meeting.startedAt) ? meeting.startedAt : 0,
    }
  }
  return state
}

function readState(dir) {
  return normalizeState(readJsonFile(dir, STATE_FILE, null))
}

function writeState(dir, state) {
  return writeJsonFile(dir, STATE_FILE, state)
}

/** 读取状态；老版本没有显式成员表时，把当前工作区里的有效会话迁移成一次显式名单。 */
async function loadState(ctx, row) {
  const dir = stateDirOf(row)
  const state = readState(dir)
  if (state.members === null) {
    const archived = archivedSet(ctx)
    const ids = memberIdsOf(row).filter((id) => !archived.has(id))
    state.members = (await describeSessions(ctx, ids)).map((item) => item.id)
    writeState(dir, state)
  }
  return { dir, state }
}

// ---------------------------------------------------------------------------
// 会话信息
// ---------------------------------------------------------------------------

const titleCache = new Map()

function pickTitle(values) {
  if (!values || typeof values !== 'object') return ''
  for (const key of Object.keys(values)) {
    if (!/title/i.test(key)) continue
    const value = values[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function abortSignal() {
  try {
    return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(5000)
      : undefined
  } catch {
    return undefined
  }
}

/** 一次读取：成员标题（缓存 15 秒）+ 运行状态。 */
async function sessionIndex(ctx, ids) {
  const controller = serviceOf(ctx, 'sessionController')
  const now = Date.now()
  const running = new Map()
  const blank = new Map()
  if (controller && typeof controller.list === 'function') {
    try {
      const value = await controller.list({}, abortSignal())
      for (const item of value?.items ?? []) {
        const id = item?.sessionId
        if (typeof id !== 'string') continue
        running.set(id, item.running === true)
        blank.set(id, item.blank === true)
        const hint = pickTitle(item?.projections?.values)
        if (hint !== '') titleCache.set(id, { title: hint, at: now })
      }
    } catch {
      // 读取失败时退回逐个查询投影。
    }
  }
  const missing = ids.filter((id) => {
    const hit = titleCache.get(id)
    return !hit || hit.title === '' || now - hit.at > TITLE_TTL_MS
  })
  if (missing.length > 0 && controller && typeof controller.projections === 'function') {
    for (const id of missing) {
      const previous = titleCache.get(id)
      try {
        const value = await controller.projections({ sessionId: id }, abortSignal())
        const title = pickTitle(value?.values)
        if (title !== '') titleCache.set(id, { title, at: now })
        else if (!previous) titleCache.set(id, { title: '', at: now })
      } catch {
        if (!previous) titleCache.set(id, { title: '', at: now })
      }
    }
  }
  const titles = new Map()
  for (const id of ids) {
    const hit = titleCache.get(id)
    if (hit && hit.title !== '') titles.set(id, hit.title)
  }
  return { titles, running, blank }
}

function shortId(id) {
  return id.length <= 8 ? id : id.slice(0, 8)
}

function fallbackLabel(id) {
  const tail = id.replace(/^session-/, '')
  return `会话 ${tail.length <= 8 ? tail : tail.slice(0, 8)}`
}

function agentStatusOf(ctx, sessionId) {
  const agents = serviceOf(ctx, 'agents')
  if (!agents || typeof agents.get !== 'function') return ''
  try {
    const agent = agents.get(sessionId)
    return typeof agent?.status === 'string' ? agent.status : ''
  } catch {
    return ''
  }
}

/** 把会话 id 补全为 { id, title, label, status } 列表，排除还没有消息的空白会话。 */
async function describeSessions(ctx, ids) {
  const { titles, running, blank } = await sessionIndex(ctx, ids)
  return ids
    .filter((id) => blank.get(id) !== true)
    .map((id) => {
      const title = titles.get(id) ?? ''
      const live = agentStatusOf(ctx, id)
      const status = live !== '' ? live : running.has(id) ? (running.get(id) ? 'running' : 'idle') : 'unknown'
      return { id, title, label: title !== '' ? title : fallbackLabel(id), status }
    })
}

function memberName(member) {
  return member.title !== '' ? member.title : member.label
}

function labelsOf(members) {
  return new Map(members.map((member) => [member.id, memberName(member)]))
}

/** 一个工作区的群成员（排除归档会话）。 */
async function membersOf(ctx, row, state) {
  const current = state ?? (await loadState(ctx, row)).state
  const archived = archivedSet(ctx)
  const ids = (Array.isArray(current.members) ? current.members : []).filter((id) => !archived.has(id))
  return describeSessions(ctx, ids)
}

/** 成员与可拉入的候选会话，共用一次会话索引。 */
async function rosterOf(ctx, row, state) {
  const current = state ?? (await loadState(ctx, row)).state
  const archived = archivedSet(ctx)
  const listed = [...new Set(memberIdsOf(row))].filter((id) => !archived.has(id))
  const roster = new Set(Array.isArray(current.members) ? current.members : [])
  const rosterIds = roster.size > 0 ? [...roster].filter((id) => !archived.has(id)) : []
  const allIds = [...new Set([...rosterIds, ...listed])]
  const described = await describeSessions(ctx, allIds)
  const byId = new Map(described.map((item) => [item.id, item]))
  return {
    state: current,
    members: rosterIds.map((id) => byId.get(id)).filter(Boolean),
    candidates: listed.filter((id) => !roster.has(id)).map((id) => byId.get(id)).filter(Boolean),
  }
}

// ---------------------------------------------------------------------------
// 会议与归档
// ---------------------------------------------------------------------------

function newMeetingId() {
  return `m-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
}

function meetingSummary(state) {
  const meeting = state.meeting
  return {
    active: meeting.active,
    id: typeof meeting.id === 'string' ? meeting.id : '',
    participants: meeting.participants.slice(),
    agenda: meeting.agenda,
    startedAt: meeting.startedAt,
  }
}

function localDate(ts) {
  const date = new Date(ts)
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function messageOut(entry) {
  return {
    ts: Number.isFinite(entry?.ts) ? entry.ts : 0,
    kind: typeof entry?.kind === 'string' ? entry.kind : '',
    from: typeof entry?.from === 'string' ? entry.from : '',
    fromName: typeof entry?.fromName === 'string' ? entry.fromName : '',
    text: typeof entry?.text === 'string' ? entry.text : '',
  }
}

/**
 * 从 transcript 推导所有会议（含进行中、旧版无 meetingId 的会议）。
 * legacy 标记会议是否没有 meetingId；closed 标记是否有 meeting-end。
 */
function deriveMeetings(dir) {
  const entries = readAllTranscript(dir)
  const meetings = []
  let current = null
  const close = (meeting, endedAt, closed) => {
    meeting.endedAt = endedAt
    meeting.closed = closed
    meetings.push(meeting)
  }
  entries.forEach((entry) => {
    if (!entry || typeof entry !== 'object') return
    if (entry.kind === 'meeting-start') {
      if (current !== null) close(current, Number.isFinite(entry.ts) ? entry.ts : current.startedAt, false)
      const start = Number.isFinite(entry.ts) ? entry.ts : 0
      const rawId = typeof entry.meetingId === 'string' && entry.meetingId !== '' ? entry.meetingId : ''
      current = {
        id: rawId !== '' ? rawId : `legacy-${start}`,
        legacy: rawId === '',
        startedAt: start,
        endedAt: 0,
        closed: false,
        agenda: typeof entry.text === 'string' ? entry.text : '',
        summary: '',
        participants: [],
        messages: [],
        names: new Map(),
      }
      return
    }
    if (current === null) return
    if (entry.kind === 'meeting-end') {
      current.summary = typeof entry.text === 'string' ? entry.text : ''
      close(current, Number.isFinite(entry.ts) ? entry.ts : current.startedAt, true)
      current = null
      return
    }
    if (MEETING_MESSAGE_KINDS.has(entry.kind)) {
      current.messages.push(messageOut(entry))
      if (typeof entry.from === 'string' && entry.from !== '' && typeof entry.fromName === 'string' && !current.names.has(entry.from)) {
        current.names.set(entry.from, entry.fromName)
      }
      if (entry.kind === 'say' && Array.isArray(entry.participants)) {
        for (const id of entry.participants) {
          if (typeof id === 'string' && !current.participants.includes(id)) current.participants.push(id)
        }
      }
    }
  })
  if (current !== null) close(current, Date.now(), false)
  return { entries, meetings }
}

/** 旧版 transcript 里已经结束、但没有归档文件的会议。 */
function legacyMeetings(dir) {
  return deriveMeetings(dir).meetings
    .filter((meeting) => meeting.legacy && meeting.closed)
    .map((meeting) => ({
      id: meeting.id,
      startedAt: meeting.startedAt,
      endedAt: meeting.endedAt,
      agenda: meeting.agenda,
      summary: meeting.summary,
      participants: meeting.participants.map((id) => ({ id, name: meeting.names.get(id) ?? shortId(id) })),
      messages: meeting.messages,
    }))
}

function allArchivedRecords(dir) {
  return [...readArchived(dir), ...legacyMeetings(dir)]
}

function participantIdsOf(record) {
  const raw = Array.isArray(record?.participants) ? record.participants : []
  return raw
    .map((item) => (typeof item === 'string' ? item : item?.id))
    .filter((id) => typeof id === 'string' && id !== '')
}

function uniqueAllowed(ids, allowed) {
  return [...new Set((Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && allowed.has(id)))]
}

function appendArchivedMeeting(dir, row, meeting, labels, endedAt) {
  const start = Number.isFinite(meeting.startedAt) ? meeting.startedAt : 0
  const end = Number.isFinite(endedAt) ? endedAt : meeting.endedAt || Date.now()
  const meetingId = typeof meeting.id === 'string' && meeting.id !== '' ? meeting.id : `legacy-${start}`
  return appendArchive(dir, {
    id: meetingId,
    workspaceId: String(row.id),
    workspaceTitle: workspaceTitle(row),
    date: localDate(start),
    startedAt: start,
    endedAt: end,
    agenda: typeof meeting.agenda === 'string' ? meeting.agenda : '',
    summary: typeof meeting.summary === 'string' ? meeting.summary : '',
    participants: (Array.isArray(meeting.participants) ? meeting.participants : [])
      .filter((id) => typeof id === 'string')
      .map((id) => ({ id, name: labels.get(id) ?? shortId(id) })),
    messages: Array.isArray(meeting.messages) ? meeting.messages : [],
  })
}

function archiveView(record, row, favorite = false) {
  const startedAt = Number.isFinite(record?.startedAt) ? record.startedAt : 0
  const endedAt = Number.isFinite(record?.endedAt) ? record.endedAt : 0
  const rawParticipants = Array.isArray(record?.participants) ? record.participants : []
  const participants = rawParticipants
    .map((item) => {
      if (typeof item === 'string') return { id: item, name: shortId(item) }
      const id = typeof item?.id === 'string' ? item.id : ''
      const name = typeof item?.name === 'string' && item.name !== '' ? item.name : shortId(id)
      return { id, name }
    })
    .filter((item) => item.id !== '' || item.name !== '')
  const rawMessages = Array.isArray(record?.messages) ? record.messages : []
  return {
    id: String(record?.id ?? ''),
    favorite: favorite === true,
    workspaceId: String(row?.id ?? record?.workspaceId ?? ''),
    workspaceTitle: workspaceTitle(row),
    date: typeof record?.date === 'string' && record.date !== '' ? record.date : localDate(startedAt),
    startedAt,
    endedAt,
    agenda: typeof record?.agenda === 'string' ? record.agenda : '',
    summary: typeof record?.summary === 'string' ? record.summary : '',
    participants,
    messages: rawMessages.filter((item) => item && typeof item === 'object').map(messageOut),
  }
}

function removeMeetingTranscript(dir, meetingId, startedAt, endedAt) {
  const entries = readAllTranscript(dir)
  const kept = entries.filter((entry) => {
    if (!entry || typeof entry !== 'object') return true
    if (meetingId !== '') return entry.meetingId !== meetingId
    if (entry.ts < startedAt || entry.ts > endedAt) return true
    return !MEETING_RECORD_KINDS.has(entry.kind)
  })
  writeTranscript(dir, kept)
}

function transcriptForMeeting(entries, meetingId, startedAt, endedAt) {
  return entries
    .filter((entry) => entry && MEETING_MESSAGE_KINDS.has(entry.kind))
    .filter((entry) => (meetingId !== '' ? entry.meetingId === meetingId : entry.ts >= startedAt && entry.ts <= endedAt))
    .map(messageOut)
}

// ---------------------------------------------------------------------------
// 会议消息自动同步
// ---------------------------------------------------------------------------

function sessionIdOfSession(session) {
  const value = session?.header?.id ?? session?.id ?? session?.sessionId
  return typeof value === 'string' ? value : ''
}

function textOfContent(content) {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (!block || typeof block !== 'object') continue
    if (block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n').trim()
}

function clipMessageText(text) {
  const trimmed = typeof text === 'string' ? text.trim() : ''
  if (trimmed === '') return ''
  return trimmed.length > MAX_TEXT ? trimmed.slice(0, MAX_TEXT) + '…' : trimmed
}

/** 同一条消息已被显式工具记录过时，不再重复写入。 */
function hasRecentDuplicate(dir, fromId, text, ts) {
  const entries = readTranscript(dir, 40)
  const start = Math.max(0, entries.length - 12)
  for (let index = entries.length - 1; index >= start; index -= 1) {
    const entry = entries[index]
    if (!entry || (entry.kind !== 'say' && entry.kind !== 'user')) continue
    if (entry.from !== fromId || entry.text !== text) continue
    const at = Number.isFinite(entry.ts) ? entry.ts : 0
    if (Math.abs(ts - at) <= DEDUPE_WINDOW_MS) return true
  }
  return false
}

function recordMeetingMessage(dir, meeting, entry) {
  const ts = Number.isFinite(entry.ts) ? entry.ts : Date.now()
  if (hasRecentDuplicate(dir, entry.from, entry.text, ts)) return false
  recordTranscript(dir, {
    ts,
    kind: entry.kind,
    meetingId: meeting.id,
    from: entry.from,
    fromName: entry.fromName,
    participants: meeting.participants.slice(),
    text: entry.text,
  })
  return true
}

/** 会议进行中，把参会会话的用户消息和助手回复自动写入会议室记录。 */
function syncMeetingEvent(ctx, session, event) {
  if (!event || typeof event !== 'object') return
  if (event.type !== 'user/message' && event.type !== 'assistant/message') return
  const sessionId = sessionIdOfSession(session)
  if (sessionId === '') return
  const row = workspaceOfSession(ctx, sessionId)
  if (row === null) return
  const dir = stateDirOf(row)
  if (dir === null) return
  const state = readState(dir)
  if (!state.enabled || !state.meeting.active) return
  if (!state.meeting.participants.includes(sessionId)) return
  const ts = Number.isFinite(event.time) ? event.time : Date.now()
  const meetingId = state.meeting.id
  const participants = state.meeting.participants.slice()
  const cached = titleCache.get(sessionId)
  const name = cached && cached.title !== '' ? cached.title : fallbackLabel(sessionId)

  if (event.type === 'user/message') {
    const data = event.data
    if (!data || typeof data !== 'object') return
    if (!data.source || data.source.kind !== 'user') return
    const text = clipMessageText(textOfContent(data.content))
    // 工作群自己投递的提醒/面板发言（【工作群…】）不是用户在会话里的新消息。
    if (text === '' || text.startsWith('【工作群')) return
    recordMeetingMessage(dir, state.meeting, { ts, kind: 'user', from: sessionId, fromName: name, text })
    return
  }

  const data = event.data
  const message = data && typeof data === 'object' ? data.message : null
  const text = clipMessageText(textOfContent(message?.content))
  if (text === '') return
  recordMeetingMessage(dir, state.meeting, { ts, kind: 'say', from: sessionId, fromName: name, text })
}

// ---------------------------------------------------------------------------
// 投递与工具辅助
// ---------------------------------------------------------------------------

async function deliver(ctx, targetId, text, fromId) {
  const controller = serviceOf(ctx, 'sessionController')
  if (!controller || typeof controller.resolveAgent !== 'function') {
    throw new Error('会话服务不可用，消息没有送出')
  }
  let found
  try {
    found = await controller.resolveAgent(targetId)
  } catch (error) {
    throw new Error(`目标会话不可用：${error?.message ?? String(error)}`)
  }
  if (found && 'error' in found) {
    throw new Error(`目标会话不可用：${found.error?.message ?? found.error?.code ?? '未知原因'}`)
  }
  const agent = found?.agent
  if (!agent || typeof agent.steer !== 'function') throw new Error('目标会话不可用，消息没有送出')
  const source = fromId ? { kind: 'agent-message', form: 'relay', senderSessionId: fromId } : { kind: 'user' }
  agent.steer({
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source,
  })
  return true
}

/**
 * 逐个投递给 { id, name } 目标，返回失败说明列表。
 */
async function notify(ctx, targets, textFor, fromId) {
  const failures = []
  for (const target of targets) {
    try {
      await deliver(ctx, target.id, textFor(target), fromId)
    } catch (error) {
      failures.push(`${target.name || shortId(target.id)}：${error?.message ?? String(error)}`)
    }
  }
  return failures
}

function resolveByName(members, query) {
  const text = String(query ?? '').trim()
  if (text === '') return { error: '请在 to 里写成员名字' }
  if (/^session[-_:]?/i.test(text) || /^[0-9a-f]{24,}$/i.test(text)) {
    return { error: '请按成员名字称呼，不要使用会话 id' }
  }
  const exact = members.filter((member) => member.title === text)
  if (exact.length === 1) return { member: exact[0] }
  if (exact.length > 1) {
    return { error: `有 ${exact.length} 个成员都叫「${text}」，名字无法区分，请让用户在面板里改名` }
  }
  const partial = members.filter((member) => memberName(member).includes(text))
  if (partial.length === 1) return { member: partial[0] }
  if (partial.length === 0) {
    const names = members.map((member) => memberName(member)).join('、')
    return { error: `群里没有名字含「${text}」的成员。当前成员：${names}` }
  }
  return { error: `「${text}」可能指：${partial.map((member) => memberName(member)).join('、')}，请写完整名字` }
}

/** 工具调用方的工作区；没有工作区返回 null。 */
async function callerWorkspace(ctx, exec) {
  const sessionId = exec?.agent?.id
  if (typeof sessionId !== 'string' || sessionId === '') return null
  const row = workspaceOfSession(ctx, sessionId)
  if (row === null) return null
  const { dir, state } = await loadState(ctx, row)
  return { row, sessionId, dir, state, members: await membersOf(ctx, row, state) }
}

async function requireGroup(ctx, exec) {
  const caller = await callerWorkspace(ctx, exec)
  if (caller === null) throw new Error('当前会话不属于任何工作区，无法使用工作群')
  if (!caller.state.enabled) throw new Error('当前工作区还没有切换为工作群：请用户在右侧「工作群」面板里打开开关')
  if (!caller.state.members.includes(caller.sessionId)) {
    throw new Error('你不在这个工作群里，无法使用工作群工具')
  }
  return caller
}

function memberSummary(caller) {
  const participants = new Set(caller.state.meeting.participants)
  return caller.members.map((member) => ({
    name: memberName(member),
    status: member.status || 'unknown',
    inMeeting: participants.has(member.id),
    isCaller: member.id === caller.sessionId,
  }))
}

function callerName(caller) {
  const self = caller.members.find((member) => member.id === caller.sessionId)
  return self ? memberName(self) : '某个成员'
}

function assertText(value, field) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === '') throw new Error(`${field} 不能为空`)
  if (text.length > MAX_TEXT) throw new Error(`${field} 太长了（上限 ${MAX_TEXT} 字）`)
  return text
}

/** RPC 请求所属的工作区与状态。 */
async function requestGroup(ctx, rawSessionId) {
  const sessionId = typeof rawSessionId === 'string' ? rawSessionId : ''
  const row = workspaceOfSession(ctx, sessionId)
  if (row === null) throw new Error('当前会话不属于任何工作区')
  const { dir, state } = await loadState(ctx, row)
  return { sessionId, row, dir, state }
}

function ensureEnabled(state) {
  if (!state.enabled) throw new Error('当前工作区还不是工作群')
}

/** 写入会议状态、记一条 meeting-start 并通知所有参会成员（包括面板所在的当前会话）。 */
async function beginMeeting(ctx, row, dir, state, participants, agenda, action) {
  const meetingId = newMeetingId()
  state.meeting = { active: true, id: meetingId, participants, agenda, startedAt: Date.now() }
  writeState(dir, state)
  recordTranscript(dir, { kind: 'meeting-start', meetingId, from: 'user', fromName: '用户', text: agenda })
  const members = await membersOf(ctx, row, state)
  const labels = labelsOf(members)
  const targets = participants.map((id) => ({ id, name: labels.get(id) ?? shortId(id) }))
  const notice = `【工作群·会议】用户${action}（${participants.length} 人参加）` +
    (agenda ? `，议题：${agenda}` : '') +
    '\n请准备发言：用 group_say 说给会议里的其他人；用户也会看到你的发言。'
  const failures = await notify(ctx, targets, () => notice)
  return { meeting: meetingSummary(state), failures }
}

// ---------------------------------------------------------------------------
// 插件入口
// ---------------------------------------------------------------------------

/**
 * 注册工作群宿主能力。
 * @param ctx - Cordis 上下文。
 */
export function apply(ctx) {
  const token = randomBytes(24).toString('hex')

  if (typeof ctx.on === 'function') {
    ctx.on('session/event', (session, event) => {
      try {
        syncMeetingEvent(ctx, session, event)
      } catch {
        // 同步失败不影响会话事件本身。
      }
    })
  }

  const tools = [
    {
      name: 'group_members',
      description:
        '看当前工作群有哪些成员（被拉进工作群的会话），以及会议是否进行中、谁在会议里。只有工作区被切换为工作群、且当前会话在群里才可用。',
      parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
      output: {
        schema: {
          type: 'object',
          properties: {
            workspace: { type: 'string' },
            meeting: { type: 'string' },
            members: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  status: { type: 'string' },
                  inMeeting: { type: 'boolean' },
                  isCaller: { type: 'boolean' },
                },
                required: ['name', 'status', 'inMeeting', 'isCaller'],
                additionalProperties: false,
              },
            },
          },
          required: ['workspace', 'meeting', 'members'],
          additionalProperties: false,
        },
        render: (_args, value) => [
          {
            type: 'text',
            text: `工作群「${value.workspace}」：${value.members.length} 人（${value.meeting}）\n` +
              value.members.map((member) => `${member.name}${member.status ? ' · ' + member.status : ''}${member.inMeeting ? ' · 会议中' : ''}${member.isCaller ? ' · 你' : ''}`).join('\n'),
          },
        ],
      },
      async execute(_args, exec) {
        const caller = await requireGroup(ctx, exec)
        const meeting = caller.state.meeting.active
          ? `会议进行中：${caller.state.meeting.participants.length} 人参加${caller.state.meeting.agenda ? '，议题「' + caller.state.meeting.agenda + '」' : ''}`
          : '没有会议'
        return { workspace: workspaceTitle(caller.row), meeting, members: memberSummary(caller) }
      },
    },
    {
      name: 'group_dm',
      description:
        '给当前工作群里的某个成员发私信。to 写成员名字（不要写会话 id）；text 是消息正文。只有工作区被切换为工作群后才可用。',
      parameters: {
        type: 'object',
        properties: {
          to: { type: 'string', description: '成员名字，例如「排查后端日志」' },
          text: { type: 'string', description: '消息正文' },
        },
        required: ['to', 'text'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            delivered: { type: 'boolean' },
            to: { type: 'string' },
          },
          required: ['delivered', 'to'],
          additionalProperties: false,
        },
        render: (_args, value) => [{ type: 'text', text: `已私信给 ${value.to}` }],
      },
      async execute(args, exec) {
        const caller = await requireGroup(ctx, exec)
        const text = assertText(args?.text, 'text')
        const resolved = resolveByName(caller.members, args?.to)
        if (resolved.error) throw new Error(resolved.error)
        const target = resolved.member
        if (target.id === caller.sessionId) throw new Error('不能给自己发私信')
        const sender = callerName(caller)
        await deliver(ctx, target.id, `【工作群·私信】${sender} 对你说：\n${text}`, caller.sessionId)
        recordTranscript(caller.dir, {
          kind: 'dm',
          from: caller.sessionId,
          fromName: sender,
          to: target.id,
          toName: memberName(target),
          text,
        })
        return { delivered: true, to: memberName(target) }
      },
    },
    {
      name: 'group_say',
      description:
        '在正在进行的会议里发言：消息广播给会议中的其他成员。只有工作区被切换为工作群、并且自己在该会议的参与名单里才可用；没有会议时用 group_dm。',
      parameters: {
        type: 'object',
        properties: { text: { type: 'string', description: '发言内容' } },
        required: ['text'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            said: { type: 'boolean' },
            recipients: { type: 'number' },
          },
          required: ['said', 'recipients'],
          additionalProperties: false,
        },
        render: (_args, value) => [{ type: 'text', text: `已发言，${value.recipients} 人收到` }],
      },
      async execute(args, exec) {
        const caller = await requireGroup(ctx, exec)
        const text = assertText(args?.text, 'text')
        const meeting = caller.state.meeting
        if (!meeting.active) throw new Error('现在没有会议；要广播请让用户先开会')
        if (!meeting.participants.includes(caller.sessionId)) {
          throw new Error('你不在这次会议的参与名单里，不能发言')
        }
        const sender = callerName(caller)
        const labels = labelsOf(caller.members)
        const targets = meeting.participants
          .filter((id) => id !== caller.sessionId)
          .map((id) => ({ id, name: labels.get(id) ?? shortId(id) }))
        const failures = await notify(ctx, targets, () => `【工作群·会议】${sender} 说：\n${text}`, caller.sessionId)
        recordMeetingMessage(caller.dir, meeting, {
          kind: 'say',
          from: caller.sessionId,
          fromName: sender,
          text,
        })
        if (failures.length > 0) {
          throw new Error(`有 ${failures.length} 个成员没收到：${failures.join('；')}`)
        }
        return { said: true, recipients: targets.length }
      },
    },
  ]

  for (const tool of tools) {
    ctx.effect(() => ctx.tools.register(tool), `work-group: ${tool.name}`)
  }

  ctx.inject(['webServer'], (web) => {
    const handler = async function (req, res, next) {
      try {
        await handleRpc(ctx, token, req, res)
      } catch (error) {
        if (typeof next === 'function') next(error)
        else {
          res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
          res.end('internal error')
        }
      }
    }
    web.effect(() => web.webServer.register({ kind: 'exact', path: ROUTE_PATH, handler }), 'work-group: rpc route')
    web.effect(
      () =>
        web.on('webserver/index-inject', (table) => {
          table.push({ kind: 'global', name: BROWSER_GLOBAL, value: { token, path: ROUTE_PATH, header: TOKEN_HEADER } })
        }),
      'work-group: browser token',
    )
  })
}

// ---------------------------------------------------------------------------
// Web RPC
// ---------------------------------------------------------------------------

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 256 * 1024) throw new Error('body too large')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') return {}
  return JSON.parse(text)
}

function writeJson(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(value))
}

function tokenOk(actual, expected) {
  if (typeof actual !== 'string' || actual.length !== expected.length) return false
  let diff = 0
  for (let index = 0; index < expected.length; index += 1) diff |= actual.charCodeAt(index) ^ expected.charCodeAt(index)
  return diff === 0
}

async function handleRpc(ctx, token, req, res) {
  if (req.method !== 'POST') {
    res.writeHead(405, { allow: 'POST' })
    res.end()
    return
  }
  if (!tokenOk(req.headers[TOKEN_HEADER], token)) {
    writeJson(res, 401, { ok: false, error: 'unauthorized' })
    return
  }
  let body
  try {
    body = await readBody(req)
  } catch (error) {
    writeJson(res, 400, { ok: false, error: `bad-request: ${error?.message ?? error}` })
    return
  }
  try {
    const value = await dispatch(ctx, body)
    writeJson(res, 200, { ok: true, ...value })
  } catch (error) {
    writeJson(res, 400, { ok: false, error: error?.message ?? String(error) })
  }
}

async function dispatch(ctx, body) {
  const op = typeof body?.op === 'string' ? body.op : ''

  if (op === 'state') {
    const { sessionId, row, dir, state } = await requestGroup(ctx, body.sessionId)
    const roster = await rosterOf(ctx, row, state)
    const members = roster.members
    const labels = labelsOf(members)
    return {
      workspace: { id: String(row.id), title: workspaceTitle(row) },
      enabled: state.enabled,
      meeting: meetingSummary(state),
      members: members.map((member) => ({
        id: member.id,
        name: memberName(member),
        status: member.status,
        inMeeting: state.meeting.participants.includes(member.id),
      })),
      candidates: roster.candidates.map((candidate) => ({
        id: candidate.id,
        name: memberName(candidate),
        status: candidate.status,
      })),
      transcript: readTranscript(dir, 80)
        .filter((entry) => MEETING_MESSAGE_KINDS.has(entry.kind))
        .map((entry) => ({
          ts: entry.ts,
          kind: entry.kind,
          from: labels.get(entry.from) ?? entry.fromName ?? '',
          text: typeof entry.text === 'string' ? entry.text : '',
        })),
    }
  }

  if (op === 'toggle') {
    const row = workspaceById(ctx, body.workspaceId)
    if (row === null) throw new Error('找不到这个工作区')
    const { dir, state } = await loadState(ctx, row)
    const turningOn = body.enabled === true && !state.enabled
    state.enabled = body.enabled === true
    if (!state.enabled) state.meeting = emptyMeeting()
    if (turningOn && state.members.length === 0) {
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
      if (isWorkspaceSession(ctx, row, sessionId) && (await describeSessions(ctx, [sessionId])).length > 0) state.members = [sessionId]
    }
    if (!writeState(dir, state)) throw new Error('工作区路径不可写，无法保存工作群状态')
    return { enabled: state.enabled }
  }

  if (op === 'add_member') {
    const { sessionId, row, dir, state } = await requestGroup(ctx, body.sessionId)
    ensureEnabled(state)
    const memberId = typeof body.memberId === 'string' ? body.memberId : ''
    if (memberId === '') throw new Error('缺少要拉入的会话')
    if (state.members.includes(memberId)) throw new Error('这个会话已经在群里')
    if (!isWorkspaceSession(ctx, row, memberId)) throw new Error('找不到这个工作区里的会话')
    if ((await describeSessions(ctx, [memberId])).length === 0) {
      throw new Error('这个会话还没有消息，等它发出第一条消息再拉入')
    }
    state.members = [...state.members, memberId]
    if (!writeState(dir, state)) throw new Error('工作区路径不可写，无法保存成员')
    return { added: memberId, sessionId }
  }

  if (op === 'remove_member') {
    const { row, dir, state } = await requestGroup(ctx, body.sessionId)
    ensureEnabled(state)
    const memberId = typeof body.memberId === 'string' ? body.memberId : ''
    if (!state.members.includes(memberId)) throw new Error('这个会话不在群里')
    state.members = state.members.filter((id) => id !== memberId)
    if (state.meeting.active) {
      state.meeting.participants = state.meeting.participants.filter((id) => id !== memberId)
      if (state.meeting.participants.length === 0) state.meeting = emptyMeeting()
    }
    if (!writeState(dir, state)) throw new Error('工作区路径不可写，无法保存成员')
    return { removed: memberId, workspaceId: String(row.id) }
  }

  if (op === 'workspace_state') {
    const row = workspaceById(ctx, body.workspaceId)
    if (row === null) throw new Error('找不到这个工作区')
    const state = readState(stateDirOf(row))
    return {
      workspace: { id: String(row.id), title: workspaceTitle(row) },
      enabled: state.enabled,
    }
  }

  if (op === 'archived_meetings') {
    const items = []
    const seen = new Set()
    for (const row of workspaceRows(ctx)) {
      const dir = stateDirOf(row)
      if (dir === null) continue
      const favorites = readIdSet(dir, FAVORITES_FILE)
      const deleted = readIdSet(dir, DELETED_FILE)
      for (const record of allArchivedRecords(dir)) {
        const recordId = String(record?.id ?? '')
        if (deleted.has(recordId)) continue
        const view = archiveView(record, row, favorites.has(recordId))
        const key = `${String(row.id)}:${view.id}`
        if (seen.has(key)) continue
        seen.add(key)
        items.push(view)
      }
    }
    items.sort((a, b) => b.startedAt - a.startedAt)
    return { meetings: items.slice(0, 200) }
  }

  if (op === 'set_favorite') {
    const row = workspaceById(ctx, body.workspaceId)
    if (row === null) throw new Error('找不到这个工作区')
    const meetingId = typeof body.meetingId === 'string' ? body.meetingId : ''
    if (meetingId === '') throw new Error('缺少会议 id')
    const dir = stateDirOf(row)
    const favorites = readIdSet(dir, FAVORITES_FILE)
    if (body.favorite === true) favorites.add(meetingId)
    else favorites.delete(meetingId)
    if (!writeIdSet(dir, FAVORITES_FILE, favorites)) throw new Error('工作区路径不可写，无法保存收藏')
    return { favorite: body.favorite === true }
  }

  if (op === 'delete_archived') {
    const row = workspaceById(ctx, body.workspaceId)
    if (row === null) throw new Error('找不到这个工作区')
    const dir = stateDirOf(row)
    const meetingId = typeof body.meetingId === 'string' ? body.meetingId : ''
    if (meetingId === '') throw new Error('缺少会议 id')
    const stored = readArchived(dir)
    const kept = stored.filter((record) => String(record?.id ?? '') !== meetingId)
    if (kept.length !== stored.length && !writeArchive(dir, kept)) {
      throw new Error('工作区路径不可写，无法删除归档会议')
    }
    const deleted = readIdSet(dir, DELETED_FILE)
    deleted.add(meetingId)
    if (!writeIdSet(dir, DELETED_FILE, deleted)) throw new Error('工作区路径不可写，无法删除归档会议')
    const favorites = readIdSet(dir, FAVORITES_FILE)
    if (favorites.delete(meetingId)) writeIdSet(dir, FAVORITES_FILE, favorites)
    return { deleted: true }
  }

  if (op === 'restart_archived') {
    const row = workspaceById(ctx, body.workspaceId)
    if (row === null) throw new Error('找不到这个工作区')
    const { dir, state } = await loadState(ctx, row)
    ensureEnabled(state)
    if (state.meeting.active) throw new Error('这个工作区已经有会议在进行中，先散会再重启')
    const meetingId = typeof body.meetingId === 'string' ? body.meetingId : ''
    if (meetingId === '') throw new Error('缺少会议 id')
    const record = allArchivedRecords(dir).find((item) => String(item?.id ?? '') === meetingId)
    if (!record) throw new Error('找不到这条归档会议')
    const all = await membersOf(ctx, row, state)
    const allowed = new Set(all.map((member) => member.id))
    const participants = uniqueAllowed(participantIdsOf(record), allowed)
    if (participants.length === 0) throw new Error('原会议的成员都已不在群里，无法重启')
    const agenda = typeof record.agenda === 'string' ? record.agenda.slice(0, 500) : ''
    return await beginMeeting(ctx, row, dir, state, participants, agenda, '重启了一场会议')
  }

  if (op === 'archive_records') {
    const { row, dir, state } = await requestGroup(ctx, body.sessionId)
    ensureEnabled(state)
    const { entries, meetings } = deriveMeetings(dir)
    const members = await membersOf(ctx, row, state)
    const labels = labelsOf(members)
    const stored = new Set(readArchived(dir).map((record) => String(record?.id ?? '')))
    let archived = 0
    for (const meeting of meetings) {
      if (stored.has(meeting.id)) continue
      let endedAt = meeting.endedAt || Date.now()
      if (state.meeting.active && meeting.id === state.meeting.id) {
        endedAt = Date.now()
        meeting.participants = state.meeting.participants.slice()
      }
      if (!appendArchivedMeeting(dir, row, meeting, labels, endedAt)) continue
      stored.add(meeting.id)
      archived += 1
    }
    if (entries.length > 0) writeTranscript(dir, [])
    if (state.meeting.active) {
      state.meeting = emptyMeeting()
      writeState(dir, state)
    }
    return { archived }
  }

  if (op === 'start_meeting') {
    const { sessionId, row, dir, state } = await requestGroup(ctx, body.sessionId)
    ensureEnabled(state)
    if (state.meeting.active) throw new Error('这个工作区已经有会议在进行中，先散会再开会')
    const all = await membersOf(ctx, row, state)
    const requested = Array.isArray(body.participants) ? body.participants : all.map((member) => member.id)
    const allowed = new Set(all.map((member) => member.id))
    const participants = uniqueAllowed(requested, allowed)
    if (participants.length === 0) throw new Error('请至少选择一个成员')
    const agenda = typeof body.agenda === 'string' ? body.agenda.trim().slice(0, 500) : ''
    return await beginMeeting(ctx, row, dir, state, participants, agenda, '召集开会')
  }

  if (op === 'end_meeting') {
    const { sessionId, row, dir, state } = await requestGroup(ctx, body.sessionId)
    if (!state.meeting.active) return { meeting: meetingSummary(state) }
    const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 4000) : ''
    const ended = state.meeting
    const endedAt = Date.now()
    state.meeting = emptyMeeting()
    writeState(dir, state)
    recordTranscript(dir, { kind: 'meeting-end', meetingId: ended.id, from: 'user', fromName: '用户', text: summary })
    const members = await membersOf(ctx, row, state)
    const labels = labelsOf(members)
    const meetingId = typeof ended.id === 'string' && ended.id !== '' ? ended.id : ''
    const messages = transcriptForMeeting(readAllTranscript(dir), meetingId, ended.startedAt, endedAt)
    appendArchivedMeeting(dir, row, {
      id: meetingId !== '' ? meetingId : `legacy-${ended.startedAt}`,
      startedAt: ended.startedAt,
      endedAt,
      agenda: ended.agenda,
      summary,
      participants: ended.participants,
      messages,
    }, labels, endedAt)
    removeMeetingTranscript(dir, meetingId, ended.startedAt, endedAt)
    const targets = members.map((member) => ({ id: member.id, name: memberName(member) }))
    const failures = await notify(ctx, targets, () => `【工作群】会议结束。${summary ? '\n纪要：' + summary : ''}`)
    return { meeting: meetingSummary(state), failures }
  }

  if (op === 'user_say') {
    const { sessionId, row, dir, state } = await requestGroup(ctx, body.sessionId)
    ensureEnabled(state)
    if (!state.meeting.active) throw new Error('现在没有会议；请等用户开会后再发言')
    const text = assertText(body.text, '发言')
    const members = await membersOf(ctx, row, state)
    const targets = members.filter((member) => state.meeting.participants.includes(member.id))
    const failures = await notify(
      ctx,
      targets.map((member) => ({ id: member.id, name: memberName(member) })),
      () => `【工作群】用户说：\n${text}`,
    )
    recordTranscript(dir, {
      kind: 'user',
      meetingId: state.meeting.id,
      from: 'user',
      fromName: '用户',
      text,
    })
    return { delivered: targets.length - failures.length, failures }
  }

  if (op === 'add_meeting_member') {
    const { sessionId, row, dir, state } = await requestGroup(ctx, body.sessionId)
    ensureEnabled(state)
    if (!state.meeting.active) throw new Error('现在没有会议')
    const memberId = typeof body.memberId === 'string' ? body.memberId : ''
    const all = await membersOf(ctx, row, state)
    const target = all.find((member) => member.id === memberId)
    if (!target) throw new Error('找不到这位成员')
    let addFailures = []
    if (!state.meeting.participants.includes(memberId)) {
      state.meeting.participants = [...state.meeting.participants, memberId]
      writeState(dir, state)
      try {
        await deliver(
          ctx,
          memberId,
          `【工作群·会议】用户把你拉进了会议（${state.meeting.participants.length} 人参加）。请用 group_say 参与讨论。`,
          sessionId,
        )
      } catch (error) {
        // 拉人失败只影响通知，不阻止入会。
        addFailures = [`${memberName(target)}：${error?.message ?? String(error)}`]
      }
      recordTranscript(dir, {
        kind: 'meeting-add',
        meetingId: state.meeting.id,
        from: 'user',
        fromName: '用户',
        text: memberName(target),
      })
    }
    return { meeting: meetingSummary(state), failures: addFailures }
  }

  if (op === 'claim_star_prompt') {
    return { show: claimStarPromptOnce() }
  }

  throw new Error(`未知操作：${op}`)
}
