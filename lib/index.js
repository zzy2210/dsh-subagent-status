// y1n-flow 委派面板(常驻版)Host 半部。
//
// 挂载于 Web profile 组合:注册 /y1n-roster 精确路由,为浏览器半部提供
// 当前根会话(及其子代理树)每个 agent 真实生效的 provider/model/
// reasoningEffort —— 活体 agent 读 session.requestHeader()(含
// y1n-reasoning 在 agent/request 瀑布里注入/覆盖后的档位);已挂起或已
// 结束的冷会话读 sessionPersistence 里最后一次落盘的 request/header,
// 并缓存。
//
// 返回纯 JSON:{ root, parent?, agents[] },字段只在有值时存在。
import { URL } from 'node:url'

export const name = 'y1n-agent-roster'
export const inject = ['webServer', 'agents', 'subagents']

const pickConfig = (cfg) => {
  const out = {}
  if (cfg !== null && typeof cfg === 'object') {
    if (typeof cfg.provider === 'string') out.provider = cfg.provider
    if (typeof cfg.model === 'string') out.model = cfg.model
    if (typeof cfg.reasoningEffort === 'string') out.effort = cfg.reasoningEffort
  }
  return out
}

const put = (obj, key, value) => {
  if (value !== undefined) obj[key] = value
  return obj
}

export function apply(ctx) {
  const persistence = ctx.get('sessionPersistence')
  const coldCache = new Map()
  const treeCache = new Map()
  const listTree = (rootId) => {
    const cached = treeCache.get(rootId)
    if (cached !== undefined && cached.expiresAt > Date.now()) return cached.promise
    const entry = { expiresAt: Infinity, promise: null }
    entry.promise = ctx.subagents.listDescendants(rootId).then((tree) => {
      entry.expiresAt = Date.now() + 30000
      return tree
    }, (error) => {
      if (treeCache.get(rootId) === entry) treeCache.delete(rootId)
      throw error
    })
    treeCache.set(rootId, entry)
    for (const [id, value] of treeCache) {
      if (value.expiresAt <= Date.now()) treeCache.delete(id)
    }
    return entry.promise
  }

  const inspectCold = async (id) => {
    if (coldCache.has(id)) return coldCache.get(id)
    let result = { ok: false }
    if (persistence !== undefined) {
      try {
        const inspection = await persistence.inspect(id)
        let last = null
        for (const event of inspection.events) {
          if (event.type === 'request/header') last = event.data.header.config
        }
        result = {
          ok: true,
          config: last === null ? null : pickConfig(last),
          origin: inspection.meta.origin,
          parentSession: inspection.meta.parentSession === undefined ? undefined : String(inspection.meta.parentSession),
        }
      } catch (error) {
        result = { ok: false }
      }
    }
    coldCache.set(id, result)
    return result
  }

  const resolveAgent = async (id) => {
    const live = ctx.agents.get(id)
    if (live !== undefined) {
      coldCache.delete(id)
      const header = live.session.requestHeader()
      const cfg = header === undefined || header.config === undefined
        ? pickConfig(live.options)
        : pickConfig(header.config)
      const meta = live.session.header
      const out = { activity: 'live', status: live.status }
      put(out, 'provider', cfg.provider)
      put(out, 'model', cfg.model)
      put(out, 'effort', cfg.effort)
      put(out, 'isSubagent', meta === undefined ? undefined : meta.origin === 'subagent')
      put(out, 'parentId', meta === undefined || meta.parentSession === undefined ? undefined : String(meta.parentSession))
      return out
    }
    const cold = await inspectCold(id)
    if (cold.ok) {
      const out = { activity: 'inactive', status: 'settled' }
      if (cold.config !== null) {
        put(out, 'provider', cold.config.provider)
        put(out, 'model', cold.config.model)
        put(out, 'effort', cold.config.effort)
      }
      put(out, 'isSubagent', cold.origin === 'subagent')
      put(out, 'parentId', cold.parentSession)
      return out
    }
    return { activity: 'unknown', status: 'settled' }
  }

  const buildRoster = async (rootId) => {
    if (typeof rootId !== 'string' || rootId.length === 0) return { error: 'rootId 缺失' }
    let tree
    try {
      tree = await listTree(rootId)
    } catch (error) {
      return { error: String(error && error.message ? error.message : error) }
    }
    const agents = []
    for (const entry of tree) {
      if (entry.kind === 'diagnostic') {
        const item = { id: String(entry.id), kind: 'diagnostic', activity: 'inactive', status: 'settled' }
        put(item, 'reason', entry.reason)
        put(item, 'depth', entry.depth)
        put(item, 'parentId', entry.parentId === undefined ? undefined : String(entry.parentId))
        put(item, 'label', entry.label)
        put(item, 'mode', entry.mode)
        put(item, 'hasChildren', entry.hasChildren)
        agents.push(item)
        continue
      }
      const resolved = await resolveAgent(entry.id)
      const item = {
        id: String(entry.id),
        activity: resolved.activity,
        status: resolved.status,
        depth: entry.depth,
      }
      put(item, 'label', entry.label)
      put(item, 'mode', entry.mode)
      put(item, 'parentId', entry.parentId === undefined ? undefined : String(entry.parentId))
      put(item, 'hasChildren', entry.hasChildren)
      put(item, 'provider', resolved.provider)
      put(item, 'model', resolved.model)
      put(item, 'effort', resolved.effort)
      agents.push(item)
    }
    const root = await resolveAgent(rootId)
    root.id = rootId
    let parent = null
    if (typeof root.parentId === 'string' && root.parentId.length > 0) {
      parent = await resolveAgent(root.parentId)
      parent.id = root.parentId
    }
    return { root, parent, agents }
  }

  const dispose = ctx.webServer.register({
    kind: 'exact',
    path: '/y1n-roster',
    handler: async (req, res) => {
      if (req.method !== 'GET') {
        res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('method not allowed')
        return
      }
      const url = new URL(req.url ?? '/', 'http://localhost')
      const rootId = url.searchParams.get('rootId') ?? ''
      let payload
      try {
        payload = await buildRoster(rootId)
      } catch (error) {
        payload = { error: String(error && error.message ? error.message : error) }
      }
      const body = JSON.stringify(payload)
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      })
      res.end(body)
    },
  })
  ctx.effect(() => dispose)
}
