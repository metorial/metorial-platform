# Source

Vendored from https://github.com/metorial/skills under the Apache License 2.0 (see `LICENSE`).

- Commit: `521814bb04730da072bf43c68c718cba2b4c112c`
- Committed at: 2026-11-10T13:04:37+01:00
- Skills: `metorial-chat`, `metorial-concepts`, `metorial-custom-providers`, `metorial-events-and-monitoring`, `metorial-files-and-stores`, `metorial-identities`, `metorial-integrations`, `metorial-magic-mcp`, `metorial-network`, `metorial-portals`, `metorial-providers`, `metorial-sandboxes`, `metorial-sessions`, `metorial-setup`, `metorial-skills`

Changes made while vendoring, by `scripts/sync-metorial-skills.ts`:

- Dropped `metorial-getting-started` (CLI signup flow, not
  applicable to an agent running inside the dashboard).
- Rewrote links into the skills site (`https://skills.metorial.com/<skill>/<path>` and the
  GitHub mirror) to the agent's read-only mount, `/skills/<skill>/<path>`.
- Removed the "Not installed locally?" remote-fetch notices and lines that only link to dropped
  skills.

Do not edit files in this directory by hand: re-run `bun run sync`. Agent-specific skills live
in `../agent-skills` and are never touched by a sync.
