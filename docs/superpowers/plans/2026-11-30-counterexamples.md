# Counterexamples in the Exercises Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On "Kontrol et", after the fixed hidden tests, search all small inputs in order of size, compare the student's function with the page's example solution, and show the first mismatch as a counterexample with a "Bu girdide izle" button.

**Architecture:** A new plain-JS file `js/exercise-cases.js` holds the input generators (text, list, array, number, matrix, tree, ops, trie, given), the ordered enumeration and the search. The reference is the page's `#ex-solution` with its functions renamed by a random letter prefix and run quietly next to the student's program; each case builds its input twice (fresh for each side) and compares the JSON of the two results. The engine gets two small hooks (objects made during the search are forgotten; raw Düğüm can be run animated). `js/exercise.js` calls the search, shows and stores the counterexample first.

**Tech Stack:** plain browser JS (ES5 style like `js/exercise.js`), PaperScript engine `js/linkedlist.js`, Playwright (`npx playwright test --trace off`, server `tests/server.js` port 8765).

**Spec:** `docs/superpowers/specs/2026-11-30-counterexamples-design.md`

## Global Constraints

- Search limits: at most 2000 cases and about 5000 ms per check, whichever comes first; deterministic order (smallest total size first, then input order, then lexicographic). The search is asynchronous: slices of about 40 ms with a yield between them, under a loading screen that blocks the exercise's cards; the screen appears only when the search takes longer than 300 ms.
- The expected value of a case always comes from running `#ex-solution`; no stored answer tables. A case on which the solution itself errors is skipped.
- Hidden test code (`spec.test`, names like `build`, `load1`, `d1`) never appears in the page, the history or what is sent to the class. A found input may coincide with a fixed test's input.
- Quiet runs never change the student's drawing, variables panel or output panel; objects made by the search do not stay in the engine's registries.
- `exPascal.html` and `exGridPaths.html` get no `cases`.
- All texts in tr/en/de in `js/i18n.js`; code shown to the student in the chosen code language.
- Existing fixed tests and their labels stay; only tests that assume "the first failing row is this fixed expectation" are updated to the new order.
- Düğüm names are letters with at most a number at the end: the reference prefix is letters plus `_` (e.g. `refqkz_`), no digits inside.
- Commit footer: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01GDn6v6g78qdnQxjMjZB9vR`; no model identifier anywhere else.

## Review Focus

- A student function that changes its input or a global (frees nodes, sorts `a`, moves `topNode`): both sides see a fresh input and nothing leaks into the next case. Test in Task 3.
- Student code that loops or recurses forever on a case: reported as a counterexample with its explained error, the check returns within the budget, and the next check works. Test in Task 3.
- C++ / Java / Türkçe code: the student's translated code is searched the same way, and the call is shown in that language. Test in Task 6.
- The student's function is missing, renamed, or the student uses names that collide with the generators' helper names: an understandable result, no page error. Test in Task 4.
- Repeated checks: node, array and trie registries do not grow (the 60 trie-node limit is not hit on the second check), and the page's own drawing is the same before and after. Tests in Tasks 1 and 4.

---

### Task 1: Engine hooks

**Files:**
- Modify: `js/linkedlist.js` (next to `window.dsvRunQuiet`, ~line 3750)
- Test: `tests/ui.spec.js` (the `quiet runs` describe)

**Interfaces:**
- Produces: `window.dsvScratchBegin(): token` and `window.dsvScratchEnd(token)` — between the two, code may run quietly in several separate calls (the search runs in slices); `End` cuts `allNodes`, `allArrays`, `allTrieNodes` back to the lengths they had at `Begin` (objects made in between are forgotten), restores `Node.counter`/`TrieNode.counter`, and removes the user's globals created in between (names in `userGlobals` that were not there at `Begin`). `window.dsvProgramRuns(): number` — a counter that grows whenever the program is reset or a block is run (the search stops when it changes).
- Produces: `window.dsvRunAnimated(code: string): boolean` — parses raw Düğüm (no code-language translation, `activeEditor = null`) and adds its steps to the player like a normal run; returns false when the code failed (error shown in the output panel).

- [ ] **Step 1: Write failing tests**: scratch: on `index.html` after `runCode('var x = new Node(1)\n')`, `Begin`, then in two separate `page.evaluate` calls `dsvRunQuiet` code that makes 40 trie nodes each, a `new Node(5)` and `var tmp = new Array(3)`, then `End`: `dsvState()` is deep-equal to before, `typeof window.tmp === 'undefined'`, and repeating the whole sequence does not throw the 60-trie-node error; `dsvProgramRuns()` grows by running a block. `dsvRunAnimated`: with `codeLang: 'cpp'`, `dsvRunAnimated('var q = new Node(7)\nprint q.data\n')` returns true, adds steps (`.dsv-timeline` max grows), and after skipping to the end the output is `7`; `dsvRunAnimated('var q = \n')` returns false.
- [ ] **Step 2: Run** `npx playwright test tests/ui.spec.js --trace off -g "quiet runs"` → the new tests FAIL (functions missing).
- [ ] **Step 3: Implement** both hooks.
- [ ] **Step 4: Run** the same command → PASS; then `tests/exercise.spec.js` → PASS.
- [ ] **Step 5: Commit** `git commit -m "Engine: scratch runs that leave no objects, animated raw runs"`.

### Task 2: Generators and enumeration

**Files:**
- Create: `js/exercise-cases.js`
- Modify: all `ex*.html` (script tag `<script src="js/exercise-cases.js"></script>` before `js/exercise.js`)
- Test: `tests/exercise.spec.js` (new `test.describe('counterexamples: inputs', …)`)

**Interfaces:**
- Produces: `window.dsvCases.inputs(cases: {inputs: {name: genSpec}}): Case[]` in search order, at most 2000. `Case = {size: number, args: {name: Arg}}`; `Arg = {kind, data, show(lang): string, code(varName): string, build(): any}`:
  - `data`: plain JSON of the input (text: string; list: `{values: [..], cycleTo: index|null}`; array: `[..]`; number; matrix: `[[..]]`; tree: nested `{v, l, r}` or null; ops: `[['push', 1], ['pop']]`; trie: `['ab', 'b']`).
  - `build()`: the program value, fresh on every call (uses `window.Node`, `window.TrieNode`, sets the page's global array/matrix and its length variable for `array`/`matrix`); `show(lang)`: what the student reads (`"abca"`, `1 → 2 → 3`, `boş liste` / `empty list` / `leere Liste`, `a = [3, 1, 2]`, a tree as `4(2, 8)`, words `{"ab", "b"}`); `code(varName)`: Düğüm lines that build it for the animated run.
- Generator specs (exact fields): `{type:'text', letters, max, min?}`; `{type:'list', values, max, min?, sorted?, cycle?, counting?}` (`counting: true`: values are 1…n in order, one list per length); `{type:'array', name, n, values, max, min?, sorted?}`; `{type:'number', values}`; `{type:'matrix', name, fills: [[[..]]]}`; `{type:'tree', max}` (values 1, 2, 4, 8 in preorder); `{type:'ops', max, values}` (no `pop` on an empty stack); `{type:'trie', words, max}`; `{type:'given', items: [data], as: <one of the types>}`.
- Order: cases sorted by `size` (sum of the args' sizes: letters, nodes, cells; a number is 0), ties by the order of `inputs` keys and each generator's own order (shorter first, then lexicographic by `letters`/`values` order).

- [ ] **Step 1: Write failing tests** (via `page.evaluate` on `exPalindrome.html`): `inputs({inputs:{s:{type:'text',letters:'ab',max:2}}})` data sequence is `['', 'a', 'b', 'aa', 'ab', 'ba', 'bb']`; two texts `a`, `b` over `'ab'` max 1 give sizes `0,1,1,2` first pairs `['',''], ['','a'], ['','b'], ['a',''], …` ordered by total size; `list` values `[1,2]` max 2 → `[] ,[1],[2],[1,1],[1,2],[2,1],[2,2]`, with `sorted: true` no `[2,1]`, with `cycle: true` each non-empty list also with `cycleTo` 0…n-1 after its acyclic form; `counting` max 3 → `[1],[1,2],[1,2,3]` with `min: 1`; `tree` max 2 → null, one node, left child, right child; `ops` max 2 values `[1]` → `[push 1]`, `[push 1, push 1]`, `[push 1, pop]`; a spec that would give more than 2000 cases returns exactly 2000; `show('tr')` of the empty list is `boş liste`, of `{values:[1,2],cycleTo:0}` contains `↩`; `code('cx')` of list `[1,2]` is `var cx = new Node(1, new Node(2))\n`; `build()` of a list returns a `Node` chain that `walk` reads as `1>2`, and two calls return different objects.
- [ ] **Step 2: Run** `npx playwright test tests/exercise.spec.js --trace off -g "counterexamples: inputs"` → FAIL.
- [ ] **Step 3: Implement** `js/exercise-cases.js` and add the script tag to the 19 pages.
- [ ] **Step 4: Run** the same → PASS; `tests/pages.spec.js -g "ex"` unaffected.
- [ ] **Step 5: Commit** `git commit -m "Exercise cases: generators of small inputs in order of size"`.

### Task 3: The search

**Files:**
- Modify: `js/exercise-cases.js`
- Test: `tests/exercise.spec.js` (`test.describe('counterexamples: search', …)`)

**Interfaces:**
- Consumes: Task 1 hooks, Task 2 `inputs`.
- Produces: `window.dsvCases.search(cases, solutionSource, helpers, options?) → Promise<{tried, total, skipped, ms, stopped: 'done'|'limit'|'time'|'reset', found: null | Found}>`; `options = {cases: 2000, ms: 5000, slice: 40, onProgress(tried, total)}`; it works in slices of `slice` ms with a `setTimeout(0)` between them, calls `onProgress` after every slice, and stops with `'reset'` when `dsvProgramRuns()` changed; `Found = {call: string (Düğüm, e.g. isPalindrome("abca")), shown: {tr, en, de}, expected: JSON, actual: JSON|null, error: string|null, shape: 'list'|'array'|'value', args: {name: data}, watch: string (Düğüm code that builds the input and makes the call)}`. `cases = {call, result?, before?, inputs}`: `call` with `$name` placeholders; `result` an expression over `$r` (the call's value) or over globals (default `$r`); `before` Düğüm-free JS run before each side (e.g. `topNode = null`). `helpers` are the `walk`/`back` helpers of `js/exercise.js`.
- Reference: the function definitions of `solutionSource` only (lines outside functions dropped), every defined function name and its calls renamed with one random letter prefix; run once with `dsvRunQuiet`; the reference side of a case uses the renamed names in `call`/`result`.
- Per case: `before` → `build()` args → reference → JSON of result; `before` → `build()` again → student → JSON; a reference error skips the case (`skipped++`); a student error gives `Found` with `error` (the explained text of `dsvEvalQuiet`) and `actual: null`. The whole search runs between `dsvScratchBegin` and `dsvScratchEnd` (also when it stops early or throws).

- [ ] **Step 1: Write failing tests** (on `exPalindrome.html`, `exReverse.html`, `exDedupe.html`, `exStack.html`, setting the student code with the file's `setStudent`, running the block with `dsvRunBlock`, then calling `dsvCases.search` with a literal `cases`): the solution itself → `found === null`, `skipped === 0`, `stopped === 'done'`; a palindrome check of only the two outer pairs (`s[0] == s[n-1]` and `s[1] == s[n-2]`) with `{type:'text',letters:'ab',max:6}` → `found.call === 'isPalindrome("aaabaa")'`, expected false, actual true; `reverse` that returns `head` → first counterexample is the two-node list `1 → 2` with `shape 'list'`, expected `'2>1'`, actual `'1>2'`; a `dedupe` that deletes and then also advances → `found.args` list `[1,1,1]`; a `reverse` with `while(true){}` → `found.error` matches the loop message and the call returns in under 3 s; a student `reverse` that frees every node still gets a fresh list in the next case (no "null" error on a later case that the solution handles); `{cases: 5}` → `stopped === 'limit'`, `tried === 5`; `{slice: 1}` on a 100-case search calls `onProgress` more than once with growing `tried` and the same `total`; running a block while a search is pending makes it resolve with `stopped === 'reset'`; calling `search` twice gives the same `found.call`; after `search`, `dsvState()` equals the state before.
- [ ] **Step 2: Run** `-g "counterexamples: search"` → FAIL.
- [ ] **Step 3: Implement** `search`.
- [ ] **Step 4: Run** the same → PASS.
- [ ] **Step 5: Commit** `git commit -m "Exercise cases: search against the example solution"`.

### Task 4: The check shows and stores the counterexample

**Files:**
- Modify: `js/exercise.js` (the `check` click handler ~line 258, `labelOf`/`firstIssue`, `cleanEntry`), `js/exercise-compare.js` (`dsvAttemptView` label), `js/class-page.js` (~line 244: label of a counter result), `js/i18n.js`, `css/app.css`
- Test: `tests/exercise.spec.js` (`test.describe('counterexamples: check', …)`), existing tests at the lines that assume the first row (comparison drawing ~300, stack starter ~466, history summary ~365)

**Interfaces:**
- Consumes: `dsvCases.search` (Task 3); `spec.cases` from the page JSON (pages without it behave as today).
- Produces: the check handler becomes asynchronous: fixed tests as today, then `search`; while it runs, the check button is disabled and, once 300 ms have passed, a loading screen `.ex-searching` (`role="status"`, `aria-busy`, text `t('exSearching', {tried, total})`, a `<progress>`) covers the exercise's code card and the drawing card and swallows clicks; it is removed when the search ends. A result record `{counter: true, i: -1, label: found.call, shown: found.shown, expected, actual, shape, error?, failed?}` placed first in `failures` and in the stored `results`; shown as `t('exCounter', {call})` + expected/actual text (`exCounterError` when it errored), with the comparison drawing; `window.dsvCasesLast = {tried, skipped, ms, stopped, found}` after every check (for tests).
- i18n keys: `exSearching` (tr `Karşı örnek aranıyor… {tried} / {total}`, en `Looking for a counterexample… {tried} / {total}`, de `Suche nach einem Gegenbeispiel… {tried} / {total}`), `exCounter` (tr `Karşı örnek: {call} — beklenen {expected}, senin sonucun {actual}`), `exCounterError` (tr `Karşı örnek: {call} — kodun bu girdide hata verdi: {error}`), `exCounterLabel` (tr `Karşı örnek: {call}`) for history and class lists; en/de likewise.
- A check with a counterexample is a failed attempt even when all fixed expectations hold.

- [ ] **Step 1: Write failing tests**: on `exPalindrome.html` (after Task 6 its page has `cases`; until then inject `cases` into the page JSON with `page.route` or `addInitScript` in the test) the two-outer-pairs solution, which passes all six fixed tests, shows `.ex-result.bad` whose first `li` reads `Karşı örnek: isPalindrome("aaabaa") — beklenen false, senin sonucun true`, `progress[file].done === false`, attempts 1; the history's first item summary starts with `Karşı örnek:` and its stored `results[0].counter === true`; with a fake class membership (as in `tests/classroom.spec.js`) the record sent has `results[0].label === 'isPalindrome("aaabaa")'` and contains no `build|load|d1`; in English the row starts with `Counterexample:`; a student block without the function (`var z = 1`) shows fixed failures and a counterexample row with the explained "not defined" error and no page error; a student who defines `function walk(h)` or a variable named like a generator helper still gets a normal result; two checks in a row keep `dsvState()` and `allTrieNodes`-dependent behaviour (second check does not error); the example solution shows `Doğru! Alıştırma tamam.` and `dsvCasesLast.found === null`; with `window.dsvCasesOptions = {slice: 1, delay: 30}` (a test hook: a pause between slices) the loading screen becomes visible with a growing count, the check and run buttons cannot be clicked meanwhile, and it is gone when the result shows; a search shorter than 300 ms never shows it. Update the three existing tests to the new first row.
- [ ] **Step 2: Run** `-g "counterexamples: check"` → FAIL.
- [ ] **Step 3: Implement** the integration, the labels and the styles.
- [ ] **Step 4: Run** the whole `tests/exercise.spec.js` and `tests/classroom.spec.js` → PASS.
- [ ] **Step 5: Commit** `git commit -m "Exercises: the check searches for a counterexample and shows it first"`.

### Task 5: "Bu girdide izle"

**Files:**
- Modify: `js/exercise.js`, `js/i18n.js` (`exWatch`: tr `Bu girdide izle`, en `Watch on this input`, de `Mit dieser Eingabe ansehen`), `css/app.css`
- Test: `tests/exercise.spec.js` (`test.describe('counterexamples: watch', …)`)

**Interfaces:**
- Consumes: `Found.watch`, `window.dsvRunBlock`, `window.dsvRunAnimated`.
- Produces: a button `.ex-watch` in the counterexample row of the last check's result (not in history items). Click: `dsvRunBlock(block - 1)`, skip the block's own steps to the end, then `dsvRunAnimated(found.watch)`; the player starts playing the case from its first step. The editor's code is untouched. A new check or a reload removes the button.

- [ ] **Step 1: Write failing tests**: after the failing palindrome check, `.ex-watch` is visible with the text `Bu girdide izle`; clicking it makes the timeline longer than the block's own steps, the drawing shows a text strip with value `aaabaa` at some step (`dsvState().texts`), the output panel ends with `true` (the student's wrong answer printed by the watch code), the editor's value equals the student's code; in C++ code the watch still runs; the history items contain no `.ex-watch`; a list exercise's watch draws the input list (`dsvState().nodes` holds its values).
- [ ] **Step 2: Run** `-g "counterexamples: watch"` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the whole `tests/exercise.spec.js` → PASS.
- [ ] **Step 5: Commit** `git commit -m "Exercises: watch your code on the counterexample"`.

### Task 6: Cases for the seventeen exercises

**Files:**
- Modify: the 17 exercise pages' `#exercise` JSON (a one-off script in the scratchpad edits the JSON in place; not committed)
- Test: `tests/exercise.spec.js` (`test.describe('counterexamples: every exercise', …)`)

**Interfaces (the `cases` of each page; bounds may be changed only so that the mutants below are still caught, the total stays ≤ 2000 and the solution's search stays under 2 s):**

| Page | call / result / before | inputs |
|---|---|---|
| exPalindrome | `isPalindrome($s)` | s: text `ab` max 6 |
| exAnagram | `isAnagram($a, $b)` | a, b: text `abc` max 2 |
| exLength | `listLength($l)` | l: list `[1,2]` max 4 |
| exReverse | `reverse($l)` / `walk($r)` | l: list `[1,2,3]` max 3 |
| exAppend | `append($l, $v)` / `walk($r)` | l: list `[1,2]` max 3; v: number `[9]` |
| exMiddle | `middle($l).data` | l: list counting, min 1, max 6 |
| exDedupe | `dedupe($l)` / `walk($r)` | l: list `[1,2]` sorted max 4 |
| exIsSorted | `isSorted($l)` | l: list `[1,2,3]` max 3 |
| exHasCycle | `hasCycle($l)` | l: list `[1]` cycle max 4 |
| exStack | ops / pops and `walk(topNode)` / `topNode = null` | ops max 4 values `[1,2]` |
| exArrayMax | `findMax()` | a: array `a`,`n` values `[-2,-1,3]` max 3 |
| exBinarySearch | `search($x)` | a: array sorted values `[1,3,5,7]` max 4 (strictly increasing); x: number `[0,1,3,4,5,7,8]` |
| exBubbleSort | `sortArray()` / `Array.from(a).slice(0, n)` | a: array values `[1,2,3]` max 4 |
| exRowSum | `rowSum($r)` | g: matrix fills (all 1; 1…12; one large cell; negatives); r: number `[0,1,2]` |
| exTreeHeight | `height($t)` | t: tree max 4 |
| exTreeSum | `treeSum($t)` | t: tree max 4 |
| exTrieSearch | `search($root, $w)` | root: trie words `['a','ab','b','ba']` max 2; w: text `ab` max 2 |

- Mutants that pass the fixed tests and must be caught with exactly this first counterexample: exPalindrome two-outer-pairs → `isPalindrome("aaabaa")`; exAnagram "same length and same sum of letter codes" → `isAnagram("ac", "bb")`; exLength counting in pairs (`c = 1`, then `+2` while two more nodes) → the first two-node list; exReverse "a new list n…1 of the same length" → the one-node list `2`; exDedupe delete-and-advance → `1 → 1 → 1`; exArrayMax `var m = 0` start → `a = [-2]`; exAppend "assumes three nodes" (`head.next.next.next = …` when `head.next != null`) → a two-node list with an error row.
- For the other ten pages the mutant is the page's starter code (returns a constant): a counterexample row is shown.

- [ ] **Step 1: Write failing tests**: for each of the 17 pages: the example solution passes with `dsvCasesLast.found === null`, `skipped === 0`, `tried > 5`, `stopped === 'done'`, and `ms < 3000`; the page's mutant shows a counterexample row (exact text for the seven above); the solution also passes in `cpp`, `java`, `turkce` (extend the existing "is solved in … code too" loop to assert `dsvCasesLast.found === null`); in C++ the palindrome counterexample row shows the call as C++ would write it; `exPascal`/`exGridPaths` have `dsvCasesLast` undefined after a check.
- [ ] **Step 2: Run** `-g "counterexamples: every exercise"` → FAIL (no `cases` on the pages).
- [ ] **Step 3: Add** the `cases` blocks; adjust bounds where a mutant is not caught or the time limit is hit; fix generator or search bugs this uncovers (with a test in Task 2/3's describe).
- [ ] **Step 4: Run** the whole `tests/exercise.spec.js` → PASS.
- [ ] **Step 5: Commit** `git commit -m "Counterexample cases for seventeen exercises"`.

### Task 7: Docs, full run, PR

**Files:**
- Modify: `README.md` (the exercise bullets and the tests list), `todo.md` (feature line, test count), `js/exercise.js` header comment (the `cases` field)

- [ ] **Step 1:** Update the docs.
- [ ] **Step 2: Run** `npx playwright test --trace off` → all PASS; note the count.
- [ ] **Step 3: Visual check**: screenshot the failing palindrome check (desktop and 390px, `deviceScaleFactor: 1`) and one list exercise; fix overlaps.
- [ ] **Step 4: Commit, push, open the PR** (title "Exercises: counterexamples from a search of small inputs"; body ends with the PR attribution lines), then stop for the user's merge.
