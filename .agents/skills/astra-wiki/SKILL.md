---
description: Set up, query, update or check the UMOORA docs/wiki only on explicit request.
name: astra-wiki
---

UMOORA only. Follow existing project rules and stay within the requested task. Never change AGENTS.md or global settings, install tools, call paid APIs, commit or publish as part of this skill. Do not access live user data or send notifications. Use local checks with synthetic data.

# Project wiki for Astra 6.3

A new Codex chat does not see earlier chats. Local memories, when turned on, carry only part of what they learned, so keep shared project knowledge in the repository. AGENTS.md holds the short hard rules. The wiki holds the rest: why things are the way they are, what broke before and how to run what.

## Layout

```
docs/wiki/
  index.md     one line per page: a link and a one-line summary
  log.md       append-only, newest entry at the bottom
  <topic>.md   one topic per page
```

Log entries start with a fixed prefix, as the gist suggests, so they are easy to grep:

```
## [2026-12-18] decision | Cache moves to SQLite
```

Entry types: `setup`, `decision`, `gotcha`, `howto`, `query`, `lint`.

## After a task (file it)

Ask one question: what did this task teach that the next chat would need?
- A decision and its reason: add it to the decisions page, with the date.
- Something broke and you found the fix: add it to gotchas.
- A new command or step: update the how-to page.

Update the page, update its line in `index.md`, and add one entry to `log.md`. If the task taught nothing new, skip it. Most small tasks add nothing.

## Rules

- The code and the tests win. If the wiki disagrees with them, fix the wiki.
- Never put secrets, keys, tokens, passwords or personal data in the wiki.
- One topic per page, kept short. Link to files by path instead of pasting code.
- Only edit docs/wiki when asked to write. For queries, read index.md and relevant pages, then cite them.


For setup, inspect the source and workflow before documenting them. For lint, report stale commands, missing links, contradictions and orphan pages.

Adapted from 51bodila/101-percent-of-astra-6.3 @ 9a169a78d07850f09da5a276dd472f3ea27cb02a. See LICENSE.
