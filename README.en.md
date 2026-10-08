# dsh-subagent-status

[简体中文](README.md) | English

A persistent plugin for the y1n-flow delegation panel (a dual-face DeepSeek Harness web plugin): a small pill in the top-right of the conversation header shows the **model** and **reasoning effort** actually in use by the current session, and clicking it opens a popover with the session's delegation tree — parent agent, current session, and each subagent's label · provider · model · effort · status. When you open a subagent session, the pill shows that subagent's own information.

All data comes from real persisted values (each agent session log's `request/header`, including the final effort injected/overridden by plugins such as `y1n-reasoning` in the `agent/request` waterfall) — not from configuration inference — so it faithfully exposes discrepancies like "I thought I dispatched at max, but it actually ran at high".

## Preview

![Component style screenshot](pic.png)

## Structure

| File | Role |
| --- | --- |
| `lib/index.js` | Host half: injects `webServer`/`agents`/`subagents`, registers `GET /y1n-roster?rootId=<sessionId>`, returns `{ root, parent?, agents[] }`. Live agents are read from `session.requestHeader()`; suspended/settled cold sessions read the last persisted `request/header` via `sessionPersistence` (cached). |
| `lib/client.js` | Browser half (`dsh.client` module): registers the pill + popover in the `conversation.session.header.utilities` slot, fetching once initially, then refreshing only while the popover is open and the page is visible, 2 seconds after the previous request completes. |
| `package.json` | Dual-face declaration: `main` (Host), `exports["./client"]` (browser), `dsh.client.platform: "web"`. |

## Installation

The package needs to live in the Web profile's node_modules and be attached to the patch layer:

1. Put this repository at `$DSH_HOME/profiles/web/packages/y1n-agent-roster/`;
2. Add one line to `dependencies` in `$DSH_HOME/profiles/web/package.json`:

   ```json
   "y1n-agent-roster": "file:./packages/y1n-agent-roster"
   ```

3. Link it into the profile's node_modules (or run `dsh plugin --profile web add file:./packages/y1n-agent-roster` and let pnpm link it):

   ```sh
   ln -s ../packages/y1n-agent-roster "$DSH_HOME/profiles/web/node_modules/y1n-agent-roster"
   ```

4. Add one row to `$DSH_HOME/profiles/web/cordis.patch.yml`:

   ```yaml
   - insert:
       - id: y1n-agent-roster
         name: 'y1n-agent-roster'
   ```

5. Restart DSH: the Host half mounts with the Web profile and registers the route, the browser half is scanned by `dsh.client` into the boot graph, and the pill appears in the header.

## Notes

- The route uses the dedicated path `/y1n-roster` (avoiding the occupied `/api` and `/plugins` prefixes): a same-origin GET that does not go through the API gateway.
- The panel follows the currently open session and can enumerate the subagent tree of any session (including sessions from other workspaces).
- Effort badge colors: `max` red, `high` orange, `medium` amber, `low` green, unset gray; status dots: blue pulse = running, green = live and idle, gray = settled.

- Descendant trees are cached for 30 seconds and concurrent queries for the same session share one scan. New children may take up to 30 seconds to appear; existing agents' live status is read on each request.
