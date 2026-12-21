---
name: pr-merge
description: Audit, prepare, merge, and verify a pull request end-to-end. Enforces pre-merge gates, verifies production health after merge, and triggers a rollback or hotfix based on outage impact and fix speed.
---

# PR Merge-Readiness & Post-Merge Verification

Execute Stages 1–5 before merging, then run Stage 6 immediately after the merge completes. Pin all pre-merge checks to the current PR head SHA (`gh pr view` / `git status`). Fix routine issues automatically; escalate to a human when approvals or high-risk production decisions are required.

---

## 1. Branch & Git Hygiene
- Confirm the branch is up to date with the base branch (`git fetch origin && git merge-base --is-ancestor origin/main HEAD`). Rebase or merge cleanly if behind.
- Verify zero merge conflicts (`gh pr view --json mergeable` returns `MERGEABLE`).
- Inspect `git diff origin/main...HEAD` to confirm no stray debug files, secrets, `.env` edits, commented-out code, or unrelated formatting noise.

## 2. Automated Checks & Local Verification
- Run the repo's formatter, linter, type-checker, and test suite locally and confirm all exit `0`.
- Check all GitHub CI status checks on the current head SHA (`gh pr checks`). Do not proceed while any required check is failing or pending.

## 3. Code Quality & Scope Sanity
- Verify every modified file directly serves the PR's stated goal or linked issue.
- Review edge cases, error handling, backward compatibility, and database/config migration safety.
- Confirm new or changed behavior has corresponding unit or integration test coverage.

## 4. Review Threads & Approvals
- Confirm zero unresolved review comments or threads remain (`gh pr view --json reviewThreads`).
- Verify required human/CODEOWNERS approvals are present and fresh (`reviewDecision == APPROVED`).
- Confirm the PR is marked ready for review (`isDraft == false`).

## 5. PR Metadata & Rollback Prep
- Ensure the title follows repo conventions (e.g., Conventional Commits) and links closing issues (`Fixes #123`).
- Confirm the PR body includes **What changed**, **Why**, **Verification evidence**, and **Rollback steps** (noting any irreversible migrations or feature flags).
- Output a pre-merge summary table (`Check | Status | Evidence`) pinned to the head SHA before merging.

---

## 6. Post-Merge Verification & Incident Response

Once merged (`gh pr view --json state,mergeCommit`), monitor deployment and production health for the configured stabilization window (default: **10–15 minutes** post-deploy).

### A. Production Health Checks
1. **Deployment pipeline**: Confirm the deploy workflow (`gh run list --commit <merge_sha>`) succeeds cleanly.
2. **Synthetic & smoke checks**: Hit critical endpoints/routes, run post-deploy smoke tests, and verify HTTP `2xx` responses and expected latency.
3. **Logs & telemetry**: Inspect application error rates, 5xx spikes, exception logs, and database/worker health against pre-merge baselines.

If all checks pass, report **VERIFIED HEALTHY** with evidence and close out the task.

### B. Triage Decision: Rollback vs. Hotfix
If production degrades or breaks after merge, evaluate **Outage Impact** and **Estimated Time to Fix (TTF)** immediately:

| Outage Impact | Estimated Time to Fix | Action |
| :--- | :--- | :--- |
| **High / Critical** (core user flows down, auth/payments broken, data corruption, severe 5xx spike) | Any (or > 10 min) | **Immediate Rollback** first to stop the bleed; fix forward in a separate PR later. |
| **Moderate / Localized** (non-critical feature degraded, edge-case error, isolated route affected) | **<= 15 minutes** (root cause obvious & small diff) | **Fast Hotfix** branch directly from `main`. |
| **Moderate / Localized** | **> 15 minutes** (unclear root cause, complex fix, or slow CI) | **Rollback** to restore baseline, then investigate calmly. |
| **Low / Cosmetic** (minor UI glitch, non-blocking warning, no functional loss) | Any | **Hotfix** via normal fast-track PR without rolling back. |

> **Database/State Caveat:** If the merged PR included destructive schema migrations or irreversible data writes, **do not blindly `git revert`**—prefer a forward hotfix or feature-flag disable unless a verified down-migration exists.

### C. Execution Playbooks

#### Path 1: Immediate Rollback
1. Revert the merge commit cleanly on a rollback branch or trigger platform deploy rollback:
   ```bash
   git checkout main && git pull origin main
   git revert -m 1 <merge_commit_sha> --no-edit
   git push origin main
