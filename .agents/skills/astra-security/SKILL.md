---
description: Провести локальную проверку безопасности UMOORA и составить модель угроз по запросу.
name: astra-security
---

UMOORA only. Follow existing project rules and stay within the requested task. Never change AGENTS.md or global settings, install tools, call paid APIs, commit or publish as part of this skill. Do not access live user data or send notifications. Use local checks with synthetic data.

# Security review

1. Read the relevant source and existing security documentation. Map assets, entry points, untrusted inputs, privilege boundaries and authentication assumptions. Mark guesses explicitly.
2. Review Firebase Auth and Firestore access boundaries, DOM rendering of user input, service worker caches, push recipients and the handling of Admin credentials in the reminder workflow. Inspect code only. Never expose secret values. If deployed rules are unavailable, record that gap.
3. For each confirmed issue report file and line, impact, severity, evidence, mitigation and a safe local regression check. Separate unverified concerns and list coverage gaps.
4. Return the review in chat. Only if requested, draft SECURITY.md and docs/security/threat-model.md with sanitized examples. Leave permissions, MCP, approval policies and Cloud settings unchanged.

Adapted from 51bodila/101-percent-of-astra-6.3 @ 9a169a78d07850f09da5a276dd472f3ea27cb02a. See LICENSE.
