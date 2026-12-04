# License audit

Audits the licenses of every third-party dependency (npm via `bun.lock`, Rust via `Cargo.lock`, Go via
`go.mod`), fails on problematic ones, and generates the third-party notices document used for
attribution.

```bash
bun run licenses:check      # audit; exit 1 if a denied license is found
bun run licenses:notices    # write out/licenses/THIRD_PARTY_NOTICES.{md,html} and inventory.json
```

Both run `bun install --frozen-lockfile --ignore-scripts` in lockfile directories that have no
`node_modules`, because npm licenses are read from the installed packages. Run the CLI directly for the
other options (`--only npm,cargo,go`, `--out`, `--config`, `--warnings-fail`, `--allow-incomplete`):

```bash
bun oss/src/tooling/licenses/src/main.ts check --only cargo,go
```

## How it works

Each ecosystem has a collector that produces the same `Dependency` shape:

| Ecosystem | Source                                                                        | Production vs dev                                                                              |
| --------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| npm       | `bun.lock` for the graph, `node_modules` for `package.json` and license files | Closure of workspace `dependencies`; packages only reachable through `devDependencies` are dev |
| Rust      | `cargo metadata --locked` (license field and crate directory)                 | Cargo dependency kinds; `dev` edges excluded                                                   |
| Go        | `go list -m -json all` after `go mod download`                                | `go list -deps ./...`: modules actually linked into a build                                    |

When a package declares no usable SPDX expression (or says `SEE LICENSE IN ...`), the license is
classified from its license file text (`src/classify.ts`). Text that cannot be classified is `UNKNOWN`
and denied. The classifier only matches full license texts, never prose that merely mentions a license.

Dependencies are merged across lockfiles, then judged by `src/policy.ts`:

- SPDX expressions are evaluated: `OR` takes the most permissive choice, `AND` the most restrictive, and
  `WITH <exception>` downgrades a denial to a warning for review.
- Every rule has a level per scope. The default scope is `distributed` (on-prem images, CLI, desktop,
  browser bundles), the strict one. Mark lockfile paths that only run in our own infrastructure as
  `hosted` in `licenses.config.json` to relax copyleft that only triggers on distribution.
- Development-only packages are capped at a warning unless `includeDevDependencies` is set. Frontend
  build tooling can end up in bundles, so review those warnings rather than ignoring them.

| License family                                         | distributed | hosted            |
| ------------------------------------------------------ | ----------- | ----------------- |
| MIT, BSD, Apache-2.0, ISC, Zlib, CC0, Unicode, ...     | allow       | allow             |
| LGPL                                                   | warn        | warn              |
| MPL, EPL, CDDL, CC-BY-SA, FSL                          | warn        | allow (FSL: warn) |
| GPL                                                    | deny        | warn              |
| AGPL, SSPL, BUSL, Commons Clause, CC-BY-NC, UNLICENSED | deny        | deny              |
| anything unrecognized, or no license found             | deny        | deny              |

## Configuring: `licenses.config.json` (repo root)

```json
{
  "ignore": ["out", "examples"],
  "defaultScope": "distributed",
  "scopes": { "src/sandbox/systems/cosmos": "hosted" },
  "firstParty": ["@metorial/*", "github.com/metorial/*"],
  "overrides": [
    {
      "ecosystem": "npm",
      "name": "some-package",
      "license": "MIT",
      "reason": "package.json is missing it; confirmed in the upstream repository",
      "approvedBy": "name"
    }
  ],
  "exceptions": [
    {
      "ecosystem": "go",
      "name": "github.com/example/lgpl-thing",
      "version": "v1.2.3",
      "reason": "dynamically linked, unmodified",
      "approvedBy": "name"
    }
  ]
}
```

- `overrides` replace the detected license (wrong or missing metadata).
- `exceptions` accept a package whose license the policy flags. Both require a `reason` and `approvedBy`
  so the decision is reviewable in git history.
- `firstParty` names are skipped (our own workspace packages and Go modules).
- `rules` can replace the default table; `unknown: "warn"` relaxes the handling of unrecognized licenses.

## The notices document

`THIRD_PARTY_NOTICES.md` and `.html` list every shipped package (production dependencies) with license,
source URL, copyright lines and any `NOTICE` file. Each distinct license text is printed once and linked,
with copyright lines kept per package, because MIT/BSD/Apache require preserving them. `inventory.json`
holds the machine-readable result including verdicts.

## Known limits

- Only `bun.lock` is read for npm. Standalone `yarn.lock` and `package-lock.json` projects (for example
  the generated SDKs under `oss/clients/metorial-node`) are not covered.
- Optional platform-specific packages that are not installed on the current OS are skipped, so a Linux
  run lists the Linux binaries and a macOS run the macOS ones. Their licenses match the main package.
- OS packages inside container images are not covered; Trivy's SBOMs in `ee/on-prem/scripts/scan.ts` are
  the place to extend.
- Licenses declared in the package metadata are trusted. This is an audit aid, not legal advice.
