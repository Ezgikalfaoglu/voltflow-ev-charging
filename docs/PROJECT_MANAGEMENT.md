# Project management

## Roles

PM and QA: Ezgi. Developers: Melike, Berfin, Eda. The PM does not implement the three slices; she reviews, merges, tests and demonstrates. The whole project is planned for **one week**.

## Branches

| Branch | Purpose | Who pushes |
| --- | --- | --- |
| `main` | Always builds, always starts, always demonstrable | PM only, through pull requests |
| `dev/melike-sahin`, `dev/berfin-ozcelik`, `dev/turkan-eda-ulucay` | Personal long-lived feature branches | the named developer |
| `chore/*`, `docs/*`, `pm/*` | Small PM changes | PM |

Recommended GitHub settings (see [GITHUB_SETUP.md](GITHUB_SETUP.md)): protect `main`, require a pull request, require the `CI` check, require one approval, block force pushes.

## Pull request flow

1. Merge `origin/main` into your branch, resolve nothing (there should be no conflicts).
2. `npm test`, `npm run build`, `npm run check:ownership` all green locally.
3. Open a pull request into `main` with the template: what you built, how you tested, screenshots, which `test.todo` became real tests, which `StarterNotice` you removed.
4. PM reviews with the definition of done below. Squash or merge commit, PM decides.
5. After merge, everyone merges `main` into their branch.

Small and frequent pull requests are welcome, not only one at the end: for example one per feature row of the effort table. With only one week, open the first pull request on Day 2.

## Definition of done (per feature)

* Works in Chrome and Edge, keyboard usable, no console errors.
* Server validates every input and checks the role; errors use the standard format.
* Loading, empty, error and success states exist; destructive actions ask for confirmation.
* Tests: the matching `test.todo` entries are real tests that pass; new rules have tests.
* `StarterNotice` and the `501` placeholder are removed for that feature; comments list no stale TODO.
* Documentation: contract changes agreed with the PM, your guide updated.
* `npm test`, `npm run build`, `npm run check:ownership` pass.

## Milestones (one week)

| Day | Goal |
| --- | --- |
| 1 | Everyone installs, runs the baseline, reads the guide and starts the first feature |
| 2 | First pull requests: register, stations administration, charging engine (the engine is needed by others) |
| 3 | Notification centre, profile, chargers administration, availability grid in progress |
| 4 | Prices, time slot blocks, reservation administration, create reservation (server side) |
| 5 | Station directory, create reservation page, conflict alternatives, statistics, charging page starts |
| 6 | All features merged or in review; PM runs the demo script and manual tests on macOS and Windows |
| 7 | Bug fixes only, final documentation, demo rehearsal and submission |

Day by day tasks per person are in [TASK_DISTRIBUTION.md](TASK_DISTRIBUTION.md). Short daily check-in (5 minutes, chat is enough): what I finished, what I do today, what blocks me.

## Risks and decisions

| Risk | Mitigation |
| --- | --- |
| Instructor expects the lecture stack | Back end follows the week 11-14 lectures: Express, cors, dotenv, nodemon, MySQL through a `DbService` class (see DATABASE.md) |
| Plagiarism or "I cannot explain my code" | Every developer explains their branch in the demo; commit history stays personal; follow the instructor's AI-disclosure rule |
| Merge conflicts | Ownership file, check script, feature folders, route registry |
| Demo data looks stale | `npm run db:reset` before every demo |
| Time zone mismatch between server and browser | Documented assumption, both run on the demo laptop |
| A developer falls behind | Slices are mostly independent; PM can reassign a row of the effort table, update `ownership.json` in a PM pull request |
| The charging engine is late | The charging page and dashboards (E6, E7) work against the seeded sessions until it is merged |
| Lost or broken database | The `voltflow` MySQL database holds only demo data; `npm run db:reset` recreates it |
| MySQL not running on demo day | Start it before the demo (Workbench service / XAMPP); the server stops with a clear message if it cannot connect; rehearse on the demo laptop |

## Communication

Use the pull request for questions about code, the PM for contract or schema changes. Write decisions in the pull request so they are searchable.
