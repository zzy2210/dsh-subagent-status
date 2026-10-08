# dsh-subagent-status

[English](README.en.md) | 简体中文

y1n-flow 委派面板的常驻插件(DeepSeek Harness 双面 Web 插件):在会话标题栏右上角显示一粒按钮,常显当前会话实际使用的**模型**与**推理思考档位**(reasoning effort),点击弹出当前会话的委派树 —— 父代理、当前会话、每个子代理的名称 · provider · 模型 · 思考档位 · 运行状态。打开某个子代理会话时,按钮直接显示该子代理自己的信息。

数据全部来自真实落盘值(每个 agent 会话日志里的 `request/header`,含 `y1n-reasoning` 之类插件在 `agent/request` 瀑布里注入/覆盖后的最终档位),不是配置推断 —— 因此能如实暴露「以为派了 max、实际跑在 high」这类偏差。

## 样式

![组件样式截图](pic.png)

## 结构

| 文件 | 作用 |
| --- | --- |
| `lib/index.js` | Host 半部:注入 `webServer`/`agents`/`subagents`,注册 `GET /y1n-roster?rootId=<sessionId>`,返回 `{ root, parent?, agents[] }`。活体 agent 读 `session.requestHeader()`;已挂起/已结束的冷会话读 `sessionPersistence` 里最后一次落盘的 `request/header`(带缓存)。 |
| `lib/client.js` | 浏览器半部(`dsh.client` 模块):在 `conversation.session.header.utilities` 槽位注册按钮 + 弹层,首次读取一次；仅在面板展开且网页可见时刷新，上一次请求完成后等待 2 秒，不叠加请求。 |
| `package.json` | 双面声明:`main`(Host)、`exports["./client"]`(浏览器)、`dsh.client.platform: "web"`。 |

## 安装

插件包需要放进 Web profile 的 node_modules 并挂到补丁层:

1. 把本仓库放到 `$DSH_HOME/profiles/web/packages/y1n-agent-roster/`;
2. 在 `$DSH_HOME/profiles/web/package.json` 的 `dependencies` 里加一行:

   ```json
   "y1n-agent-roster": "file:./packages/y1n-agent-roster"
   ```

3. 链接进 profile 的 node_modules(或运行 `dsh plugin --profile web add file:./packages/y1n-agent-roster` 让 pnpm 链接):

   ```sh
   ln -s ../packages/y1n-agent-roster "$DSH_HOME/profiles/web/node_modules/y1n-agent-roster"
   ```

4. 在 `$DSH_HOME/profiles/web/cordis.patch.yml` 里加一行:

   ```yaml
   - insert:
       - id: y1n-agent-roster
         name: 'y1n-agent-roster'
   ```

5. 重启 DSH:Host 半部随 Web profile 挂载注册路由,浏览器半部被 `dsh.client` 扫描进启动图,标题栏出现按钮。

## 说明

- 路由使用独立路径 `/y1n-roster`(避开已被占用的 `/api`、`/plugins` 前缀),同源 GET,不经过 API 网关。
- 面板跟随当前打开的会话;对任意会话(含其他 workspace 的会话)都能枚举其子代理树。
- 档位徽章颜色:`max` 红、`high` 橙、`medium` 琥珀、`low` 绿、未设置灰;状态点:蓝脉冲=运行中、绿=存活空闲、灰=已结束。

- 子代理树缓存 30 秒，同一会话的并发查询合并；新子代理最多延迟 30 秒出现，已有代理的运行状态仍逐次读取。
