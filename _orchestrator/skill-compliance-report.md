# Skill Compliance Report — HiPotApp UI Redesign

**Date**: 2026-12-09
**Agent**: 3 (Skills & Standards)
**Permission**: read-only for code (markdown + lockfile only)
**Method**: filesystem audit of installed skill roots, `SKILLS.md`, all 11 briefs, the brief template, and `pmaofog` SKILL.md. No agent transcript was available, so runtime skill loads are **unverified** and reported as such.

---

## 1. Skill availability audit (verified on disk)

| Source | Path | Skills |
|---|---|---:|
| Superpowers | `C:\Users\ECCSAia\.config\opencode\node_modules\superpowers\skills` | 16 |
| Global config | `C:\Users\ECCSAia\.config\opencode\skills` | 13 |
| User agents | `C:\Users\ECCSAia\.agents\skills` | 60 |
| **Unique total** | | **88** |

`SKILLS.md` claims **93**. Three claimed skills are **not installed anywhere**:

| Claimed skill | Status | Impact |
|---|---|---|
| `frontend-design` | ❌ MISSING | Agent 7 design craft must lean on `impeccable` + `unslop` + `apple-design` |
| `anatomy` | ❌ MISSING | Not used by this project |
| `fun-isometric` | ❌ MISSING | Not used by this project |

Same stale reference exists in the global `pmaofog` Skill Gate table (`C:\Users\ECCSAia\.config\opencode\skills\pmaofog\SKILL.md:66`). Fix belongs in the global config, outside this repo; flagged, not edited.

Machine-readable inventory written to `skills-lock.json` (repo root, 88 entries, with `catalog_missing` list).

---

## 2. Brief enforcement audit (root cause found and fixed)

Before this pass, **0 of 11 briefs contained a Skills section**. The brief template had no Skills slot either, so no agent had an instruction to load any skill. That is the actual violation: the mapping existed only in the previous version of this report, not in any agent's brief.

| Agent | Role | Skills now in brief | Briefed |
|---|---|---|---|
| 1 | Coordinator | `pmaofog`, `dispatching-parallel-agents`, `subagent-driven-development`, `writing-plans`, `executing-plans`, `obsidian-log`, `obsidian-decide`, `obsidian-project`, `obsidian-daily`, `obsidian-save` | ✅ |
| 2 | Obsidian Context | `obsidian-world`, `obsidian-find`, `obsidian-init`, `obsidian-architect`, `obsidian-ingest`, `obsidian-project`, `writing-plans` | ✅ |
| 3 | Skills & Standards | `writing-skills`, `cavecrew` (only if delegating) | ✅ |
| 4 | Frontend Scout | `codebase-map`, `systematic-debugging` | ✅ |
| 5 | Backend/SQL Scout | `codebase-map`, `systematic-debugging` | ✅ |
| 6 | Infra/CI Scout | `codebase-map`, `systematic-debugging` | ✅ |
| 7 | Frontend Implementer | `impeccable`, `apple-design`, `unslop`, `writing-plans`, `executing-plans`, `test-driven-development`, `systematic-debugging` | ✅ |
| 8 | Backend Implementer | `writing-plans`, `executing-plans`, `test-driven-development`, `systematic-debugging` | ✅ |
| 9 | Visual Verifier | `apple-design`, `impeccable` | ✅ |
| 10 | Test/Security Verifier | `test-driven-development`, `systematic-debugging`, `requesting-code-review`, `receiving-code-review` | ✅ |
| 11 | Obsidian Documenter | `obsidian-log`, `obsidian-save`, `obsidian-architect`, `obsidian-daily`, `obsidian-recap`, `obsidian-decide` | ✅ |

Every agent also carries the base pair `using-superpowers` + `verification-before-completion`, and must name the skills it loaded at the top of its report. That report line is the only check that can prove a runtime load.

All names above resolve to an installed directory in `skills-lock.json` (verified by script). `frontend-design` is no longer assigned to any agent; brief 07 states the substitution explicitly.

---

## 3. Standard + policy compliance

| Policy | Status | Evidence |
|---|---|---|
| Skills section in every brief | ✅ | 11/11 briefs now contain `## Skills (load before first action)` |
| Brief template carries the slot | ✅ | `_orchestrator/templates/agent-brief.md` |
| Skills section names only installed skills | ✅ | scripted check against `skills-lock.json` |
| `verification-before-completion` on all agents | ✅ | base pair in 11/11 briefs |
| `pmaofog` on Coordinator | ✅ | brief 01, marked Mandatory |
| Obsidian writeback capability | ✅ | Agents 1, 2, 11 carry `obsidian-*` writeback skills |
| Writer limit (Complex tier ≤3) | ✅ | writers: 7 (code), 8 (code), 11 (vault) |
| Scouts and verifiers read-only | ✅ | briefs 1, 2, 4, 5, 6, 9, 10 |
| Implementer ≠ own verifier | ✅ | 10 and 9 are independent from 7 and 8 |
| Runtime skill loads | ⚠️ UNVERIFIED | no transcript access; relies on the required report line |
| RTK prefix on shell commands | ⚠️ | not in any brief; added to template only, briefs not retrofitted |
| Caveman output mode | ✅ | global hook active |
| False claims in existing logs | ❌ | see finding H-1 |

---

## 4. Findings

| Severity | Where | Finding | Action |
|---|---|---|---|
| **HIGH** | `_orchestrator/briefs/*.md` (pre-fix) | No brief named a skill; enforcement was impossible. | Fixed: Skills block added to 11 briefs + template. |
| **HIGH** | `_orchestrator/briefs/07-frontend-implementer.md` | Assigned `frontend-design`, which is not installed. Agent would fail the load or invent one. | Fixed: replaced with `impeccable` + `unslop` + `apple-design` + explicit note. |
| **HIGH** | `_orchestrator/bitacora/cambios.md:18`, `_orchestrator/notas/diario/2026-12-09.md:11` | Both claim Agent 3 used "HIG Apple, React Bits, unslop, frontend-design". `frontend-design` and `react-bits` were never applicable; the claim is unverifiable. | Flagged. Historical log left intact; this report is the correction of record. |
| **HIGH** | `skills-lock.json` (absent) | `pmaofog` Skill Gate requires the lockfile; it did not exist. | Fixed: generated with 88 installed skills + missing list. |
| **MEDIUM** | `01-coordinator.md` | Marked read-only but writes vault notes. Ambiguous permission. | Flagged; permission is read-only for code, write for `_orchestrator/**`. Coordinator should state it. |
| **MEDIUM** | `07` Phase 5 + `08` §2 | Both touch E-stop state surface (`useDevices` snapshot field + backend `DeviceSnapshot`). Contract risk across two writers on one repo. | Flagged; sequence 8 before 7, or restrict 7 to display-only consumption. |
| **MEDIUM** | `08-backend-implementer.md` | Duplicated numbering (`3., 3., 4., 4., 4.`) and `runtime.rs` listed twice in Files in Scope. | Flagged; tidy before dispatch. |
| **LOW** | `07-frontend-implementer.md` | Files in Scope lists `NotificationBell.tsx` 4×, `AppDock.tsx` / `BootGate.tsx` / `EmergencyStopOverlay.tsx` / `DeviceBackdrop.tsx` twice. | Flagged; scope is correct, list is noisy. |
| **LOW** | All briefs | No `rtk` instruction. | Template fixed; briefs to pick up on the next regeneration. |

---

## 5. Files changed by this audit

| File | Change |
|---|---|
| `skills-lock.json` | Created: 88 skills, sources, paths, `catalog_missing` |
| `_orchestrator/templates/agent-brief.md` | Added `## Skills (load before first action)` + `## Global standards` |
| `_orchestrator/briefs/01..11-*.md` | Added role-specific Skills block to each |
| `_orchestrator/skill-compliance-report.md` | Rewritten with evidence |

No source code, no build, no credentials touched.

---

## 6. Verification checklist (what a reviewer can re-run)

- [x] `skills-lock.json` parses as JSON and lists 88 skills
- [x] Every skill named in a brief exists in `skills-lock.json`
- [x] 11/11 briefs contain `## Skills (load before first action)`
- [x] `frontend-design` appears in no brief except as an explicit not-installed note
- [ ] Each agent report opens with `Skills loaded: ...` (checked at integration time)
- [ ] Coordinator confirms `pmaofog` was loaded before dispatch
- [ ] Coordinator reads back vault notes after writeback

---

## 7. Summary

**Compliance after this pass**: **MEDIUM**. The structural blocker is removed — every agent now has an explicit, installed, role-mapped skill list, and a lockfile to check it against. Remaining risk is runtime: no agent has yet returned a report proving the loads.

**Blockers cleared**: brief-level skill enforcement, stale `frontend-design` assignment, missing lockfile.

**Open items for the Coordinator**: confirm `pmaofog` was loaded before dispatch, require `Skills loaded:` in every agent report, sequence Agents 8 → 7 on the E-stop surface, and fix the two false skill claims in the log.
