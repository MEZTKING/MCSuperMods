# Permissions

A plugin lists in its manifest what it may reach, in `permissions`. People see each one as a plain sentence before any of the plugin's code runs, and again when an update asks for more. A plugin with none can still add things to mods (its kinds, templates and so on) and use every point that needs nothing.

| Permission | What people read | What it gives | Used by the sample for |
|---|---|---|---|
| `project:read` | See everything in the mod you have open | `context.project`: the open mod's elements, asset names and problems, as ids and pages of at most 100 | the commands, the board, the AI tool and the export hook |
| `assets:read` | See your mod's pictures, sounds and models | `context.assets.read(namespace, path)`: an asset's bytes | the board reads `textures/gui/welcome.png` |
| `project:write` | Change your mod. Every change can be undone | returning [changesets](changesets.md) | Add a welcome, the lines, the idea, the fix, the AI tool |
| `network` with hosts | Send and get things from example.com | `context.fetch`: `https:` to exactly those hosts, through MCSuperMods | **Get a welcome idea** from `ideas.example.org` |
| `files:pick` | Read or save a file you choose | `context.pickFile` and `context.saveFile`: MCSuperMods' own file window; the plugin gets only that file | **Lines from a text file…** |
| `clipboard:write` | Copy things for you to paste | `context.copyText` | **Copy the welcome text** |
| `storage` | Remember its own settings | `context.storage`: a store of its own, app-wide or per mod, 5 MB in all | the save count, per mod |
| `ai:tools` | Give the AI helper new skills | its [AI tools](ai-tools.md) are offered to the helper | `add_welcome` |
| `game:hooks` | Run when you export or press Play | the hooks `beforeExport`, `beforePlay`, `exported` and `playStarted`, and [export steps](export-steps.md) | the export step and the `beforeExport` hook |

`network` is written with its hosts: `{ "code": "network", "hosts": ["ideas.example.org"] }`. Wildcards and address literals are refused. When a plugin may read the mod (`project:read` or `assets:read`) and use the internet, people also read "It can send what is in your mod to example.com."

## Rules the app keeps

- **Every call is checked in the app**, not in your worker. A call without its permission fails in your plugin with `plugin.permission-denied` and is listed in the [inspector](dev-mode.md#the-inspector) and on the plugin's card.
- **User actions.** The file window and the clipboard work only while your plugin answers something the person did (a command, a click in a view, a fix, a tool). A changeset is applied only as such an answer. Hooks are never user actions; they can only suggest.
- **The network** goes through MCSuperMods: `https:` only, to the hosts you named, never to a private or local address, no cookies, no redirect to another host, at most 10 MB and 30 seconds an answer and 60 requests a minute. It does not use the computer's proxy settings.
- **Limits.** A message is at most 256 KB, a view tree 2,000 nodes and 32 deep, a picture 64 KB. Each call has a deadline (a command 10 seconds, a hook 2, an export step 30); a plugin that misses one is stopped.
- **One request at a time** keeps its context: a call with the context of a request that has already returned is refused (`plugin.bad-request`).

## What a plugin can never do

Whatever it asks for, a plugin can never show a desktop notification; keep anything between runs except through `storage`; talk to another plugin; use Node, Electron or the app's page; load or run code from outside its package (no `eval`, no WebAssembly); read or write files it was not handed by the file window; reach a host the user did not approve; read the clipboard; see another plugin, another mod, the AI key, the user's Minecraft folders or launcher accounts; start a program; change a mod without an undo step; stop the user opening or saving; replace, hide or redraw the app's own commands, safety screens, Settings → Plugins or the question before adding; take a key the app keeps; update itself; or run because a mod's folder holds it.
