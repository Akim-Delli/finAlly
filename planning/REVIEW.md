# Review Findings

## 1. High: the new `Stop` hook will launch a full Codex review after every Claude response

`.claude/settings.json:8-14` wires the review command to the `Stop` hook. That hook fires after every assistant response, not just when someone explicitly asks for a review, so normal iteration will repeatedly spawn `codex exec "Please review all changes since the last commit and write feedback to planning/REVIEW.md"`. In practice that means unnecessary background runs, repeated churn in `planning/REVIEW.md`, and a much noisier workflow than the rest of the changes imply. If the intent is on-demand review, this should be a slash command or a dedicated agent entry point instead of a global `Stop` hook.

## 2. High: `PLAN.md` now defines two incompatible database initialization lifecycles

`planning/PLAN.md:112` still says the backend "lazily initializes the database on first request", but `planning/PLAN.md:185-191` now requires initialization at startup. Those are different contracts for startup behavior, health checks, and error handling. Leaving both in the plan is likely to split implementations and tests across two incompatible assumptions.

## 3. High: the new watchlist percentage metric has no stable source of truth

The plan now says dynamically added tickers get a random seed price (`planning/PLAN.md:155`) and the watchlist should display change percent from that seed (`planning/PLAN.md:353`, `planning/PLAN.md:465`). But the shared cache only stores latest price, previous price, and timestamp (`planning/PLAN.md:168-170`), and the `watchlist` schema still has no baseline or seed-price column (`planning/PLAN.md:202-207`). After a restart or page reload, neither the backend nor frontend can reconstruct the same percentage consistently. This needs either a persisted baseline in the data model/API or a different definition for "% change".

## 4. Medium: Windows support was removed from one section but is still required elsewhere in the plan

The deployment section now documents only `scripts/start_mac.sh` and `scripts/stop_mac.sh` (`planning/PLAN.md:404-414`), and the decision log says the root `docker-compose.yml` was removed in favor of start/stop scripts (`planning/PLAN.md:467`). But the repo structure still explicitly lists `scripts/start_windows.ps1` and `scripts/stop_windows.ps1` as expected deliverables (`planning/PLAN.md:98-99`). The plan should say clearly whether Windows scripts are still in scope or should be deleted from the contract.

## 5. Medium: the new `change-reviewer` agent is just a wrapper around another agent system

`.claude/agents/change-reviewer.md:6-11` tells the agent not to review changes itself and to shell out to `codex exec` instead. That makes the agent definition non-self-contained and duplicates the review path already introduced in `.claude/settings.json`. Even if `codex` is available locally, this adds another layer of indirection and makes the behavior of the Claude agent depend on an external tool rather than the prompt contract in the file itself.
