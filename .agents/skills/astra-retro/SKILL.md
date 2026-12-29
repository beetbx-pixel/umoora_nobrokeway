---
description: Разобрать повторную ошибку и предложить одну поправку к правилам в чате.
name: astra-retro
---

UMOORA only. Follow existing project rules and stay within the requested task. Never change AGENTS.md or global settings, install tools, call paid APIs, commit or publish as part of this skill. Do not access live user data or send notifications. Use local checks with synthetic data.

# Retrospective after a repeated mistake

## Procedure

1. Confirm it is a repeat. Name both occurrences in one line each. If only one happened, stop and do nothing.
2. Find the cause in two or three sentences: missing context, a wrong command, an unstated convention, or an unclear Done when.
3. Read relevant project rules if present. Identify any existing rule that addresses the cause.
4. Propose a single concrete line in chat with a verification step and the narrowest applicable scope. Explain how it would have prevented both occurrences. Do not edit files or install hooks.

Adapted from 51bodila/101-percent-of-astra-6.3 @ 9a169a78d07850f09da5a276dd472f3ea27cb02a. See LICENSE.
