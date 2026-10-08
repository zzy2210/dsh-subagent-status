// y1n-flow 委派面板(常驻版)浏览器半部。
//
// 在 conversation.session.header.utilities 注册一粒按钮:常显当前会话的
// 模型 + 思考档位 + 子代理数(打开某个子代理会话时就是该子代理自己的
// 信息);点击弹出委派树卡片(父代理 → 当前会话 → 子树)。首次读取后，
// 仅在面板展开且网页可见时刷新，上一次请求结束后再等待 2 秒。
window.__ModuleLoader__.load({
  id: 'y1n-agent-roster',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    const React = require('react')

    const CSS = `
      .y1n-pill { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border: 1px solid var(--dsw-alias-line-secondary); border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 18px; cursor: pointer; }
      .y1n-pill:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .y1n-dim { opacity: .6; }
      .y1n-pop { position: fixed; z-index: 1000; width: 340px; box-sizing: border-box; background: var(--dsw-alias-bg-module-platform); border: 1px solid var(--dsw-alias-line-secondary); border-radius: 12px; box-shadow: 0 8px 30px rgba(0,0,0,.28); padding: 10px 12px; font-size: 12px; color: var(--dsw-alias-label-primary); }
      .y1n-backdrop { position: fixed; inset: 0; z-index: 999; }
      .y1n-pop-head { display: flex; align-items: baseline; gap: 8px; padding-bottom: 6px; margin-bottom: 4px; border-bottom: 1px solid var(--dsw-alias-line-secondary); font-weight: 600; }
      .y1n-rows { display: flex; flex-direction: column; }
      .y1n-row-item { display: flex; align-items: center; gap: 6px; padding: 3px 0; min-width: 0; }
      .y1n-row-parent { opacity: .8; }
      .y1n-label { max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .y1n-model { color: var(--dsw-alias-label-secondary); font-weight: 600; flex: none; }
      .y1n-prov { color: var(--dsw-alias-label-caption); flex: none; }
      .y1n-badge { display: inline-flex; align-items: center; padding: 0 5px; border-radius: 999px; line-height: 16px; font-size: 10px; font-weight: 600; flex: none; }
      .y1n-status { margin-left: auto; color: var(--dsw-alias-label-caption); flex: none; }
      .y1n-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--dsw-alias-label-dimmed); }
      .y1n-dot-running { background: var(--dsw-alias-state-business-primary); animation: y1n-pulse 1.2s ease-in-out infinite; }
      .y1n-dot-idle { background: var(--dsw-alias-state-success-primary); }
      .y1n-indent { color: var(--dsw-alias-label-caption); flex: none; }
      .y1n-empty { color: var(--dsw-alias-label-caption); padding: 4px 0 2px; }
      @keyframes y1n-pulse { 0%,100% { opacity: 1; } 50% { opacity: .3; } }
    `

    const cssTagId = 'y1n-agent-roster/main.css'
    if (typeof document !== 'undefined' && document.querySelector('style[data-plugin-css=' + JSON.stringify(cssTagId) + ']') === null) {
      const tag = document.createElement('style')
      tag.dataset.plugin = 'y1n-agent-roster'
      tag.dataset.pluginCss = cssTagId
      tag.textContent = CSS
      document.head.appendChild(tag)
    }

    const EFFORT_META = {
      max: { color: '#e11d48', bg: 'rgba(225,29,72,.15)' },
      high: { color: '#ea580c', bg: 'rgba(234,88,12,.15)' },
      medium: { color: '#d97706', bg: 'rgba(217,119,6,.15)' },
      low: { color: '#059669', bg: 'rgba(5,150,105,.15)' },
      min: { color: '#64748b', bg: 'rgba(100,116,139,.15)' },
    }

    const effortView = (effort) => {
      const has = typeof effort === 'string' && effort.length > 0
      const meta = has ? EFFORT_META[effort] : undefined
      const color = meta !== undefined ? meta.color : '#64748b'
      const bg = meta !== undefined ? meta.bg : 'rgba(100,116,139,.15)'
      const label = has ? effort : '默认'
      const title = has ? '思考等级: ' + effort : '思考等级: 默认(未显式设置)'
      return React.createElement('span', { className: 'y1n-badge', style: { color, background: bg }, title }, label)
    }

    const statusText = (activity, status) => {
      if (activity !== 'live') return '已结束'
      return status === 'running' ? '运行中' : '空闲'
    }

    const dotView = (activity, status) => {
      let cls = 'y1n-dot'
      if (activity === 'live') cls = status === 'running' ? 'y1n-dot y1n-dot-running' : 'y1n-dot y1n-dot-idle'
      return React.createElement('span', { className: cls })
    }

    const rootLabelOf = (root) => {
      if (root === null || root === undefined) return '主代理'
      if (root.isSubagent === true) return '子代理'
      if (typeof root.parentId === 'string' && root.parentId.length > 0) return '子代理'
      return '主代理'
    }

    const AgentRow = (props) => {
      const agent = props.agent
      const depth = typeof agent.depth === 'number' ? agent.depth : 0
      const kids = []
      if (depth > 0) kids.push(React.createElement('span', { key: 'i', className: 'y1n-indent' }, '└'.repeat(depth) + ' '))
      kids.push(dotView(agent.activity, agent.status))
      if (agent.kind === 'diagnostic') {
        kids.push(React.createElement('span', { key: 'l', className: 'y1n-dim' }, String(agent.id).slice(0, 8) + ' ?' + String(agent.reason)))
        return React.createElement('div', { className: 'y1n-row-item' }, kids)
      }
      const label = typeof agent.label === 'string' && agent.label.length > 0
        ? agent.label
        : (agent.mode === 'continuable' ? '子代理' : '一次性任务')
      kids.push(React.createElement('span', { key: 'l', className: 'y1n-label', title: String(agent.id) }, label))
      if (typeof agent.provider === 'string') kids.push(React.createElement('span', { key: 'p', className: 'y1n-prov' }, agent.provider))
      if (typeof agent.model === 'string') kids.push(React.createElement('span', { key: 'm', className: 'y1n-model' }, agent.model))
      kids.push(React.createElement('span', { key: 'e' }, effortView(agent.effort)))
      kids.push(React.createElement('span', { key: 's', className: 'y1n-status' }, statusText(agent.activity, agent.status)))
      return React.createElement('div', { className: 'y1n-row-item' }, kids)
    }

    const Utility = (props) => {
      const rootId = String(props.sessionId)
      const [snap, setSnap] = React.useState(null)
      const [open, setOpen] = React.useState(false)
      const [pos, setPos] = React.useState(null)
      React.useEffect(() => {
        setSnap(null)
      }, [rootId])
      React.useEffect(() => {
        let alive = true
        let timer
        let controller
        let loaded = false
        const load = async () => {
          if (!alive || document.hidden || controller !== undefined) return
          controller = new AbortController()
          try {
            const response = await fetch('/y1n-roster?rootId=' + encodeURIComponent(rootId), {
              signal: controller.signal,
            })
            if (!response.ok) throw new Error('Roster request failed: ' + response.status)
            const value = await response.json()
            if (alive) { setSnap(value); loaded = true }
          } catch (error) {
            // 保留上一次快照，展开面板时再重试。
          } finally {
            controller = undefined
            if (alive && open && !document.hidden) timer = setTimeout(load, 2000)
          }
        }
        const onVisibilityChange = () => {
          clearTimeout(timer)
          if (document.hidden) {
            if (controller !== undefined) controller.abort()
          } else if (open || !loaded) {
            load()
          }
        }
        document.addEventListener('visibilitychange', onVisibilityChange)
        load()
        return () => {
          alive = false
          clearTimeout(timer)
          document.removeEventListener('visibilitychange', onVisibilityChange)
          if (controller !== undefined) controller.abort()
        }
      }, [rootId, open])
      const onToggle = (event) => {
        if (open) { setOpen(false); setPos(null); return }
        const target = event !== undefined && event.currentTarget !== undefined ? event.currentTarget : null
        if (target !== null && typeof target.getBoundingClientRect === 'function') {
          const rect = target.getBoundingClientRect()
          setPos({ left: Math.max(8, Math.round(rect.right - 340)), top: Math.round(rect.bottom + 6) })
        }
        setOpen(true)
      }
      const close = () => { setOpen(false); setPos(null) }

      const root = snap !== null && snap.root !== undefined ? snap.root : null
      const parent = snap !== null && snap.parent !== undefined && snap.parent !== null ? snap.parent : null
      const agents = snap !== null && Array.isArray(snap.agents) ? snap.agents : []
      const runningCount = agents.filter((a) => a.activity === 'live' && a.status === 'running').length

      const pillKids = []
      if (root !== null) {
        pillKids.push(dotView(root.activity, root.status))
        if (root.isSubagent === true) pillKids.push(React.createElement('span', { key: 'l', className: 'y1n-dim' }, '子代理'))
        if (typeof root.model === 'string') pillKids.push(React.createElement('span', { key: 'm', className: 'y1n-model' }, root.model))
        pillKids.push(effortView(root.effort))
        if (agents.length > 0) pillKids.push(React.createElement('span', { key: 'n', className: 'y1n-dim' }, agents.length + ' 子代理'))
      } else {
        pillKids.push(React.createElement('span', { key: 'x', className: 'y1n-dim' }, '…'))
      }
      pillKids.push(React.createElement('span', { key: 'c', className: 'y1n-dim' }, '▾'))
      const button = React.createElement('button', { className: 'y1n-pill', onClick: onToggle, title: 'y1n 委派: 查看模型与思考等级' }, pillKids)
      if (!open) return button

      const pop = []
      if (parent !== null) {
        const parentKids = []
        parentKids.push(dotView(parent.activity, parent.status))
        parentKids.push(React.createElement('span', { key: 'l', className: 'y1n-label', title: String(parent.id) }, '父代理(委派方)'))
        if (typeof parent.provider === 'string') parentKids.push(React.createElement('span', { key: 'p', className: 'y1n-prov' }, parent.provider))
        if (typeof parent.model === 'string') parentKids.push(React.createElement('span', { key: 'm', className: 'y1n-model' }, parent.model))
        parentKids.push(React.createElement('span', { key: 'e' }, effortView(parent.effort)))
        parentKids.push(React.createElement('span', { key: 's', className: 'y1n-status' }, statusText(parent.activity, parent.status)))
        pop.push(React.createElement('div', { key: 'parent', className: 'y1n-row-item y1n-row-parent' }, parentKids))
      }
      if (root !== null) {
        const rootKids = []
        rootKids.push(dotView(root.activity, root.status))
        rootKids.push(React.createElement('span', { key: 'l', className: 'y1n-label', title: String(root.id) }, rootLabelOf(root)))
        if (typeof root.provider === 'string') rootKids.push(React.createElement('span', { key: 'p', className: 'y1n-prov' }, root.provider))
        if (typeof root.model === 'string') rootKids.push(React.createElement('span', { key: 'm', className: 'y1n-model' }, root.model))
        rootKids.push(React.createElement('span', { key: 'e' }, effortView(root.effort)))
        rootKids.push(React.createElement('span', { key: 's', className: 'y1n-status' }, statusText(root.activity, root.status)))
        pop.push(React.createElement('div', { key: 'root', className: 'y1n-row-item' }, rootKids))
      }
      if (agents.length > 0) {
        for (const agent of agents) pop.push(React.createElement(AgentRow, { key: agent.id, agent }))
      } else if (root !== null) {
        pop.push(React.createElement('div', { key: 'empty', className: 'y1n-empty' }, '本会话暂无委派子代理'))
      }
      const headKids = [
        React.createElement('span', { key: 't' }, 'y1n 委派代理'),
        React.createElement('span', { key: 'n', className: 'y1n-dim' },
          agents.length + ' 个子代理' + (runningCount > 0 ? ' · ' + runningCount + ' 运行中' : '')),
      ]
      const popover = React.createElement('div', {
        className: 'y1n-pop',
        style: pos !== null ? { left: pos.left, top: pos.top } : { left: 8, top: 60 },
      },
        React.createElement('div', { className: 'y1n-pop-head' }, headKids),
        React.createElement('div', { className: 'y1n-rows' }, pop))
      return React.createElement(React.Fragment, null,
        React.createElement('div', { key: 'bd', className: 'y1n-backdrop', onClick: close }),
        button,
        popover)
    }

    function apply(ctx) {
      const slots = ctx.get('slots')
      if (slots === undefined) return
      slots.inject('conversation.session.header.utilities', () => slots.register(
        { name: 'conversation.session.header.utilities', id: 'y1n-agent-roster', order: 5, label: 'y1n 委派' },
        (props) => React.createElement(Utility, { sessionId: props.sessionId }),
      ))
    }

    exports.apply = apply
    exports.inject = []
    exports.name = 'y1n-agent-roster'
    return module.exports
  },
})
