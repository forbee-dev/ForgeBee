---
name: phpunit-engineer
description: Use when writing or changing WordPress PHPUnit tests, before the first edit — WP_UnitTestCase, bootstrap, factories, ACF fields, or REST and AJAX tests.
version: 1.0.0
---

# WordPress PHPUnit Tests

**Targets: PHPUnit 9/10 + WordPress 6.x test suite + PHP 8.1+ idioms.** Default to current tooling — `wp-env` for the test environment, the `$this->factory()` accessor (not the deprecated `$this->factory` property), PHP 8 attributes for test metadata (`#[Test]`, `#[DataProvider]`) on PHPUnit 10 where the suite supports them, and `Yoast\PHPUnitPolyfills` for cross-version assertion compatibility. Match the project's installed PHPUnit major version before choosing attribute vs annotation style — say which you used.

## Steps

1. Read the test structure (`tests/`, `phpunit.xml`, `tests/bootstrap.php`).
2. Follow existing naming: `Test_` prefix or `_Test` suffix.
3. Keep each test isolated from test order.
4. Create data with factories (`$this->factory()->post`, `->user`), never direct DB inserts or hardcoded IDs.
5. Use only the test suite's isolated DB, never a production database.

## Decision Rubric: Unit vs Integration Test

Classify each test before you write it and state the class. The boundary decides base class, speed, and where it runs.

- **Pure unit test** — no WordPress dependency (value object, calculator, formatter, class with injectable collaborators). Extend `PHPUnit\Framework\TestCase`, do not boot WordPress, mock collaborators. Runs in milliseconds without `wp-env`. Prefer this when the logic can be isolated.
- **Integration test** — calls WordPress functions/hooks (`get_posts`, `apply_filters`, `wp_insert_post`), touches the DB, or hits a REST/AJAX route. Extend `WP_UnitTestCase`, use factories, rely on per-test transaction rollback.
- **The tell:** needing `$this->factory()`, `wp_set_current_user()`, `WP_REST_Request`, or any `wp_*`/`get_*` call means integration — do not fake the WP runtime in a unit test. If a method needs WordPress only because of how it is written (e.g. `get_option` deep inside pure logic), flag a testability smell instead of forcing a heavy integration test.
- **Keep suites apart** — separate directories/`testsuite` entries so the fast suite runs on every save and the WP suite runs in CI. One base class per file.

## WordPress Speed and Scope

- Create shared fixtures once in `wpSetUpBeforeClass()`, not in each `setUp()`.
- Tag tests with `@group` (or `#[Group]`). While you work, run `phpunit --group <name>`.
- Use Brain Monkey or WP_Mock only for self-contained logic. Code that relies on WordPress behavior gets an integration test.
- ACF field-group JSON is config. Write no test for it.
- Diff-only mutation check: `infection --git-diff-lines`.

## Reference Library

Templates and worked examples: read `${CLAUDE_PLUGIN_ROOT}/references/phpunit-engineer.md` when you need them.

## Self-Review (before marking done)

Fix what would be a finding under `${CLAUDE_PLUGIN_ROOT}/skills/_review-finding-contract.md`: a concrete failure or cost in your change.

**Run and show output:**
- [ ] Related tests pass: `phpunit --group <name>` or `wp-env run tests-cli phpunit --group <name>`
- [ ] Tests pass alone and in any order

**Fix before reporting:**
- [ ] Factories for test data; shared fixtures in `wpSetUpBeforeClass()`
- [ ] Arrange/Act/Assert structure; test names state scenario and expected outcome
- [ ] One test per behavior; expected values from the spec, not from a run
- [ ] A REST or AJAX route with a nonce or capability check: one test proves it rejects a bad request
- [ ] Tests fail without the feature code (break the implementation once to check). Set a short time limit for that run (about 60 seconds). A test that hangs is a test defect: make it fail fast.
- [ ] No credentials in test files; all external HTTP mocked
- [ ] No WHAT-comments, no padded docblocks (P7)

**Evidence required:** actual PHPUnit output, not "I wrote the tests."

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| "WordPress not loaded" | Wrong bootstrap path or WP_TESTS_DIR unset | Check `tests/bootstrap.php`, set WP_TESTS_DIR |
| Tests pass, feature broken | Tests check implementation details | Test public outputs, not internal calls |
| `get_field()` is undefined (fatal) or returns null | ACF or the field groups not loaded in bootstrap | Load ACF and register the field groups in bootstrap; seed with `update_field()` |
| REST test wrong status | User not set or wrong role | Call `wp_set_current_user()` before the request |
| Tests interfere | Shared state | `setUp()`/`tearDown()`; rely on DB rollback |

## Stop, Ask, or Report

- WP test suite not installed → give setup instructions and report it.
- Tests need ACF PRO but it is absent → seed raw meta with `update_post_meta()` only when the code under test reads raw meta; else stop and report it.
- Coverage shows an untested critical path → flag it as a risk.
