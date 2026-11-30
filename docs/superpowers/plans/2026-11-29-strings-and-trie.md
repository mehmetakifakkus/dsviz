# Strings and Tries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Immutable text values (`"kayak"`, `s[i]`, `s.length`, `+`, `'a'`, `s[i] - 'a'`, `char('a' + i)`) and a textbook `TrieNode` (`children[26]`, `isEnd`) in Düğüm, drawn as letter strips and a lettered trie, shown in C++/Java/Türkçe, with palindrome, anagram, trie and autocomplete pages and three exercises.

**Architecture:** Expressions stay JavaScript evaluated by `evalExpr`. A text is a frozen wrapper object (`makeText`) whose numeric reads return interned `Char` objects (one per letter, so `==` is identity and `Symbol.toPrimitive` gives the code for `-`/`<` and the letter for `+`/`==` with a string); reads land in `cellReads` like array reads. Strips belong to variables (globals and the innermost frame) that the page code indexes (`indexUses[name]`, already recorded by `parse`). `TrieNode` is a second node class with a proxied 26-cell `children` array; it has its own layout and drawing branch.

**Tech Stack:** PaperScript engine (`js/linkedlist.js`, ES5: no postfix `++` in expressions, no unary `+`, no arrow functions), PEG.js grammar (`grammer.pegjs` → `npm run build:grammar` → `js/grammar.js`), `js/codelang.js`, Playwright (`npx playwright test`, server `tests/server.js` port 8765).

**Spec:** `docs/superpowers/specs/2026-11-29-strings-and-trie-design.md`

## Global Constraints

- Two PRs, in order: Part A (Tasks 1–6, texts) and Part B (Tasks 7–11, tries). Part B starts after Part A is merged and the branch is synced.
- Alphabet: `a`–`z` only for letter indexing (`c - 'a'` used as an index, `children[k]`, `char(n)`); texts themselves may hold any letters.
- Texts are immutable; at most 40 letters. At most 60 `TrieNode`s.
- Texts live only in variables, parameters and return values: never in an array cell or a node's `data`.
- No whole-text `==` / `!=` (two text operands); letter comparisons are free.
- The only new call is `char(expr)`; no other helper functions. New keywords only `TrieNode` / `TrieDüğümü`.
- Code identifiers in pages and exercises are English (`isPalindrome`, `isAnagram`, `count`, `left`, `right`, `root`, `insert`, `search`, `prefixNode`, `collect`); code is identical in tr/en/de, only comments and text are translated; example words use only `a`–`z`.
- Every new message exists in tr/en/de in `js/i18n.js`; student-language errors go through `ownError(line, key, vars)`.
- Every page runs to its end in tr, en, de, Türkçe code, C++ and Java in `tests/pages.spec.js`; C++/Java views contain no `var `.
- After every grammar change run `npm run build:grammar`.
- Commit footer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01GDn6v6g78qdnQxjMjZB9vR`; no model identifier anywhere else.

## Review Focus

- Texts with Turkish letters, capitals or spaces (`"Merhaba dünya"`) are stored, printed, drawn and compared without error; only using such a letter as an `a`–`z` index errors (`eLetterRange`). Test in Task 2.
- The empty text `""`: `length` 0, `k + c` from it works, `isPalindrome("")` is true, its strip draws as an empty strip without a page error. Tests in Tasks 2 and 3.
- Step back / forward and timeline jumps replay strips (the variable's value at that step, the read cells) and the trie (nodes, ends, edges) exactly. Tests in Tasks 3 and 9.
- Quiet runs (exercise "Kontrol et", `dsvRunQuiet`) and running a block again restore everything new the engine records (text/letter state, trie mode), as `quietly()` does for `indexUses`. Tests in Tasks 6 and 11.
- Deep recursion with text parameters (`collect(p, k)` on a 5-level trie) keeps one value per frame in the variables panel (`"ca"`, `"car"`), and returning pops them. Test in Task 9.

---

## Part A: Texts

### Task 1: Grammar — text and letter literals, `char(...)`

**Files:**
- Modify: `grammer.pegjs` (`Factor` ~line 337, `init_declarator` ~line 212, `condition_operand` ~line 385 region, `index_assignment` ~line 273 rhs, `print_item` stays)
- Regenerate: `js/grammar.js`
- Test: `tests/grammar.spec.js`

**Interfaces:**
- Produces (expression text, evaluated as JS by the engine): `"kayak"` → `"kayak"` (a JS string literal, `JSON.stringify` of the value); `'a'` (exactly one character between single quotes) → `__chr("a")`; `char(<expr>)` → `__toChar(<expr>)`. These appear inside `expression_statement.text`, so declarations, assignments, conditions, returns, call arguments and `print` parts all carry them.
- Produces: `var s = "x"` gives `{type:'declaration', lhs:'s', rhs:'"x"'}` (rhs is the expression text).

- [ ] **Step 1: Write failing tests** in `tests/grammar.spec.js` (style of the neighbouring parse tests): `parse('var s = "kayak"\n')[0].rhs === '"kayak"'`; `parse('var k = ""\n')[0].rhs === '""'`; `parse("var d = s[i] - 'a'\n")[0].rhs === 's[i] - __chr("a")'`; `parse("if(s[i] != s[j])\n  print 1\n")` keeps `s[i] != s[j]`; `parse("if(c == 'a')\n  print 1\n")` condition text contains `__chr("a")`; `parse("var w = k + char('a' + i)\n")[0].rhs === 'k + __toChar(__chr("a") + i)'`; `parse('return isPalindrome("level")\n')` inside a function keeps `"level"`; `parse('print "x" + s\n')` still yields a `string` part and a `var` part; `''` and `'ab'` are parse errors.
- [ ] **Step 2: Run** `npx playwright test tests/grammar.spec.js` → new tests FAIL.
- [ ] **Step 3: Implement** `StringLiteral` / new `CharLiteral` / `char_call` alternatives in `Factor` (before `name`), make `init_declarator` accept an expression that starts with a literal (today `expression_statement` covers it once `Factor` does), regenerate.
- [ ] **Step 4: Run** `tests/grammar.spec.js` and `tests/language.spec.js` → PASS (no regressions).
- [ ] **Step 5: Commit** `git commit -m "Grammar: text and letter literals, char(...)"`.

### Task 2: Engine — text and letter values, errors

**Files:**
- Modify: `js/linkedlist.js` — new section after `makeMatrix` (~line 345): `makeText`, `isText`, `charOf`, `isChar`, `window.__chr`, `window.__toChar`; `setVar`/`assignGlobal` (~66, ~2577) wrap primitive strings; `array assignment`/`matrix assignment`/node data writes and `makeNode` reject texts; index reads/writes through `cellReads`; `formatValue` (~2885); `printedValue`; `processOneItem` branch for `s[i] = …` on a text
- Modify: `js/i18n.js` — keys `eTextImmutable`, `eTextIndex`, `eTextLong`, `eTextStore`, `eTextEquals`, `eCharQuotes`, `eLetterRange`, tr/en/de
- Modify: `js/exercise.js` / `js/exercise-compare.js` only where `expect` values are shown: a text expected value shows as `"..."`
- Test: `tests/language.spec.js` (RESULTS rows and error-message tests)

**Interfaces:**
- Produces: `makeText(str: string): Text` — frozen object, `dsvText: true`, `value: string`, `length: number`; property `"<digit…>"` returns `charOf(value[i])` and pushes `cellReads.push({text: obj, index: i})`; out of range throws `ownError(currentLine, 'eTextIndex', {name, i, n})`; `Symbol.toPrimitive` returns `value`; `toString()` returns `value`. Longer than 40 → `eTextLong`.
- Produces: `charOf(ch: string): Char` — interned per character (`charOf('a') === charOf('a')`), `dsvChar: true`, `ch`, `code`; `Symbol.toPrimitive(hint)` → `hint === 'number' ? code : ch`.
- Produces: `window.__chr(ch) = charOf(ch)`; `window.__toChar(n)` → `charOf(String.fromCharCode(Number(n)))` when `97 <= Number(n) <= 122`, else `ownError(currentLine, 'eLetterRange', {value})`.
- Produces: any value stored by `setVar` / a `return` that is a primitive JS string becomes `makeText(value)`; a `Char` stays a `Char`.
- Produces: `formatValue(text) === '"' + value + '"'`, `formatValue(char) === "'" + ch + "'"`; `printedValue` gives the bare letters.
- Error rules (exact keys): `s[i] = x` on a text → `eTextImmutable`; a text or a letter stored into an array cell or as node data → `eTextStore`; a condition `A == B` / `A != B` where both sides evaluate to texts → `eTextEquals` (detect in the condition evaluation path by evaluating each side of a top-level `==`/`!=`; letters and a text vs `null` are fine); an expression whose value is `NaN` and whose code contains a one-letter double-quoted literal next to `-` → `eCharQuotes`; an array index that is out of range and whose index expression contains `__chr(` → `eLetterRange` instead of the generic array error.

- [ ] **Step 1: Write failing tests** — add `RESULTS` rows in `tests/language.spec.js`: `['text length and letters', ['var s = "kayak"\nvar n = s.length\nvar c = s[1]\n'], '[n, String(c), s[0] == s[4]]', [5, 'a', true]]`; `['letter index', ["var s = \"cab\"\nvar d = s[0] - 'a'\n"], 'd', 2]`; `['concatenation builds a new text', ['var k = ""\nvar s = "ab"\nk = k + s[1]\nk = k + "x"\n'], 'String(k)', 'bx']`; `['letters compare by code', ["var r = 'b' < 'm'\n"], 'r', true]`; `['char of an index', ["var c = char('a' + 3)\n"], 'String(c)', 'd']`; `['text parameter and return', ['function first(s)\n{\n  return s[0]\n}\nvar f = first("hello")\n'], 'String(f)', 'h']`; `['turkish letters are kept', ['var s = "Merhaba dünya"\nvar n = s.length\n'], 'n', 13]`; `['empty text', ['var e = ""\nvar n = e.length\n'], 'n', 0]`. Error tests (Turkish text in `#output`, in the existing error-message describe): `s[0] = 'x'` → contains `değiştirilemez`; `var t = new Array(2)\nt[0] = "kedi"` → `eTextStore` text; `var a = "ab"\nvar b = "ab"\nif(a == b)\n  print 1` → `eTextEquals` text (says to compare letter by letter); `var d = s[0] - "a"` → `eCharQuotes` text (mentions `'a'`); `var c = new Array(26)\nvar s = "ç"\nc[s[0] - 'a'] = 1` → `eLetterRange` text (mentions `a–z`); `s[9]` on `"kayak"` → `eTextIndex` text naming `s`, `9` and `0 ile 4`; a 41-letter literal → `eTextLong`. Variables panel test in `tests/ui.spec.js`: after `var s = "kayak"\nvar c = s[0]` the panel shows `s = "kayak"` and `c = 'k'`; `print s + c` prints `kayakk`.
- [ ] **Step 2: Run** `npx playwright test tests/language.spec.js tests/ui.spec.js -g "text|letter|char|concatenation|turkish letters|empty text"` → FAIL.
- [ ] **Step 3: Implement** the interfaces above. `with(__frame)` evaluation already reads `s.length` and `s[i]` from the wrapper; keep `isNode`/`isArray` false for texts.
- [ ] **Step 4: Run** `tests/language.spec.js`, `tests/ui.spec.js`, `tests/exercise.spec.js` fully → PASS.
- [ ] **Step 5: Commit** `git commit -m "Engine: immutable texts and letters, with their errors"`.

### Task 3: Drawing — letter strips and lettered counters

**Files:**
- Modify: `js/linkedlist.js` — `layoutArrays`/`rowBand`/`topOffset` (~374–460) take text strips into the band list; new `textStrips()` and `drawTextStrip(strip, x0, top, items)` next to `drawRowArrays` (~495); `markersOf` reused for the strip's index variables (`indexUses[name]` and `BOUND_NAMES`); reads from `cellReads` entries with `.text`; `resetVisuals`/replay keep a per-step snapshot of each strip's value; `dsvState` gains `texts`; 26-cell number arrays indexed by an expression containing `__chr(` get letter headers
- Test: `tests/ui.spec.js` (new `test.describe('texts', …)`)

**Interfaces:**
- Consumes: Task 2 `isText`, `cellReads` entries `{text, index}`, `indexUses` (recorded in `parse`, ~line 3008).
- Produces: `textStrips(): [{name, scope, value, reads: [i…]}]` — one entry per variable (globals first, then the innermost frame) whose current value `isText` and whose name is a key of `indexUses`; drawn in layout order after arrays, each band `ROW_BAND` tall, name on the left, cells `ROW_CELL_W` wide with the letter, index numbers under the cells, markers like arrays.
- Produces: `dsvState().texts: [{name, value, reads, markers}]` (markers as `{name: index}` like `arrays`); `dsvState().arrays[k].letters: true` for a 26-cell array that the code indexes with `__chr(`.
- Rules: a strip follows its variable (reassignment and a second call redraw the same strip; nothing accumulates); a local's strip exists only while its frame is the innermost; texts never indexed in the code have no strip.

- [ ] **Step 1: Write failing tests** in `tests/ui.spec.js` `describe('texts')`: (a) `var s = "kayak"\nvar left = 0\nvar right = 4\nvar same = s[left] == s[right]` → `texts` equals `[{name:'s', value:'kayak', reads:[0,4], markers:{left:0, right:4}}]`, `stats.compare` counts the comparison; (b) `var k = "ab"` alone (never indexed) → `texts` is `[]`; (c) a function `f(s)` that reads `s[0]`, called with `"abc"` then `"xy"`: after the run `texts` is `[]` (frame gone), stepping back into the second call shows `[{name:'s', value:'xy', …}]` once (no second strip), and one more call back shows `'abc'`; (d) `var c = new Array(26)` filled by `c[s[i] - 'a'] = c[s[i] - 'a'] + 1` style code → `arrays[0].letters === true`; (e) `var e = ""\nvar x = e[0]` errors but `var e = ""\nvar n = e.length\nvar ok = n == 0` with `indexUses` for `e` from a later line draws an empty strip without page error; (f) back/forward over a reassignment `s = "ab"` → `"abc"` shows each value at its step.
- [ ] **Step 2: Run** `npx playwright test tests/ui.spec.js -g "texts"` → FAIL.
- [ ] **Step 3: Implement** strips and letter headers; screenshot-check (`deviceScaleFactor: 1`, desktop and 390px) a 5-letter palindrome strip with markers and a 26-cell lettered counter, fix overlaps.
- [ ] **Step 4: Run** full `tests/ui.spec.js` → PASS.
- [ ] **Step 5: Commit** `git commit -m "Drawing: letter strips that follow their variable, lettered counters"`.

### Task 4: Code languages — `string`, `char` in C++ and Java

**Files:**
- Modify: `js/codelang.js` — type inference (`typeOf` ~128: `"…"` → `string`, `__chr`/one-letter literal and `s[i]` of a `string` → `char`, `char(...)` → `char`, `+` with a `string` operand → `string`); `cType` (~317) maps to `string`/`String`, `char`/`char`; expression output: Java `s[i]` → `s.charAt(i)` when `s` is a `string`, `s.length` → `s.length()` in both languages, `char(x)` → C++ `char(x)` / Java `(char)(x)`; reverse (`fromCpp`, `fromJava`): `string`/`String`/`char` declarations become `var`, `s.length()` → `s.length`, `s.charAt(i)` → `s[i]`, `(char)(x)` → `char(x)`, `#include <string>` and `using namespace std` skipped; Türkçe view unchanged except keywords already mapped
- Test: `tests/grammar.spec.js` (the existing `toCpp`/`toJava` round-trip tests)

**Interfaces:**
- Consumes: Düğüm from Tasks 1–2 (literal forms as written in source: `"…"`, `'a'`, `char(…)` — the translator works on source text, not on `__chr`).
- Produces: for `function isPalindrome(s)\n{\n  var left = 0\n  var right = s.length - 1\n  …\n  if(s[left] != s[right])\n    return false\n  …\n  return true\n}\nvar r = isPalindrome("level")`: C++ `bool isPalindrome(string s)`, `int right = s.length() - 1;`, `if (s[left] != s[right])`, `bool r = isPalindrome("level");`; Java `static boolean isPalindrome(String s)`, `s.charAt(left) != s.charAt(right)`, `boolean r = isPalindrome("level");`; `var c = s[0]` → `char c = s[0];` / `char c = s.charAt(0);`; `var k = ""` → `string k = "";` / `String k = "";`; `k = k + char('a' + i)` → `k = k + char('a' + i);` / `k = k + (char)('a' + i);`.

- [ ] **Step 1: Write failing tests** in `tests/grammar.spec.js`: the forward outputs above (exact lines); the reverse: running the C++ and the Java version of the same block on the page gives the same `r`, `c`, `k` values as Düğüm (use `window.dsvCode.fromCpp`/`fromJava` then `parse`, compare with `valueOf`).
- [ ] **Step 2: Run** `npx playwright test tests/grammar.spec.js -g "string|char"` → FAIL.
- [ ] **Step 3: Implement** the rules above next to the existing type rules.
- [ ] **Step 4: Run** `tests/grammar.spec.js` and `tests/language.spec.js` fully → PASS.
- [ ] **Step 5: Commit** `git commit -m "Code languages: string and char in C++ and Java"`.

### Task 5: Pages — palindrome and anagram, menu group, language guide

**Files:**
- Create: `palindrome.html`, `anagram.html` (shape of `binarySearch.html`; generator script in the scratchpad like `gen17.py`, not committed)
- Modify: `js/layout.js` EXAMPLES — new group after "Hash tablosu": `{tr: 'Metinler ve Trie', en: 'Strings and tries', de: 'Zeichenketten und Tries'}` with `['palindrome.html', {tr: 'Palindrom: iki uçtan karşılaştırma', en: 'Palindrome: comparing from both ends', de: 'Palindrom: von beiden Enden vergleichen'}]`, `['anagram.html', {tr: 'Anagram: harf sayaçları', en: 'Anagram: letter counters', de: 'Anagramm: Buchstabenzähler'}]`
- Modify: `tests/pages.spec.js` `EXPECTED` (and `EXPECTED_CPP` if the C++ view differs), `language.html` (new "Metinler" section tr/en/de; remove "metin yalnızca print içinde" in the variables paragraph and in the C++/Java "String değişkeni yoktur" sentences; limits: immutable, 40 letters, `a`–`z` for indexing, no whole-text `==`, `'a' + 'b'` / `'a' + 1` give text in Düğüm but a number in C++/Java)
- Test: `tests/pages.spec.js`, `tests/ui.spec.js` (drawer link count unchanged formula `examples + 3`)

**Interfaces:**
- `palindrome.html`: block 1 defines `isPalindrome(s)` with `left`/`right` two pointers; block 2 runs `var a = isPalindrome("level")`, `var b = isPalindrome("kayak")`, `var c = isPalindrome("hello")`, prints them. `EXPECTED['palindrome.html'] = ['[a, b, c, output()]', [true, true, false, 'true,true,false']]`.
- `anagram.html`: block 1 defines `isAnagram(a, b)` (length check, `var count = new Array(26)` zeroed by a loop, `count[a[i] - 'a']++`-equivalent `count[a[i] - 'a'] = count[a[i] - 'a'] + 1`, decrement for `b`, all zero); block 2 runs `x = isAnagram("listen", "silent")`, `y = isAnagram("earth", "heart")`, `z = isAnagram("hello", "world")`. `EXPECTED['anagram.html'] = ['[x, y, z, output()]', [true, true, false, 'true,true,false']]`.

- [ ] **Step 1: Write failing tests**: add both `EXPECTED` entries; run `npx playwright test tests/pages.spec.js -g "every page has an expected"` → FAIL.
- [ ] **Step 2: Create** both pages (three-language text explaining two pointers / counters, comments translated) and the menu group; update `language.html`.
- [ ] **Step 3: Run** `npx playwright test tests/pages.spec.js` → PASS in all six views.
- [ ] **Step 4: Visual check**: screenshot the last step of each page at desktop and 390px (`deviceScaleFactor: 1`), and `language.html`'s new section; fix overlaps.
- [ ] **Step 5: Commit** `git commit -m "Pages: palindrome and anagram; strings in the language guide"`.

### Task 6: Exercises, docs, full run, PR A

**Files:**
- Create: `exPalindrome.html`, `exAnagram.html` (shape of `exTreeHeight.html`: JSON `#exercise` `{block, test, expect}`, `#ex-solution`, `.ex-hints` per language)
- Modify: `js/layout.js` "Alıştırmalar" group (two items: `{tr: 'Palindrom mu?', en: 'Is it a palindrome?', de: 'Ist es ein Palindrom?'}`, `{tr: 'Anagram mı?', en: 'Is it an anagram?', de: 'Ist es ein Anagramm?'}`), `js/linkedlist.js` `quietly()` keeps/restores any new engine state from Tasks 2–3, `README.md` (feature list, test count), `todo.md`
- Test: `tests/exercise.spec.js`

**Interfaces:**
- `exPalindrome.html` expect (hidden test after the student's `isPalindrome`): `isPalindrome("level") → true`, `isPalindrome("abca") → false`, `isPalindrome("a") → true`, `isPalindrome("") → true`, `isPalindrome("abba") → true` (even length).
- `exAnagram.html` expect: `isAnagram("listen", "silent") → true`, `isAnagram("aab", "abb") → false` (same letters, different counts), `isAnagram("abc", "ab") → false` (different length), `isAnagram("", "") → true`.

- [ ] **Step 1: Write failing tests** in `tests/exercise.spec.js` (style of the existing per-exercise tests): the `#ex-solution` code passes "Kontrol et"; a wrong anagram that only compares lengths and sorted-ness-free letter presence (`for each letter of a, it occurs in b`) fails on `"aab"/"abb"`; a palindrome that checks only the first and last letter fails on `"abca"`; after a check the page's own animation still draws its strips (quiet run restored state).
- [ ] **Step 2: Run** `npx playwright test tests/exercise.spec.js -g "palindrome|anagram"` → FAIL.
- [ ] **Step 3: Create** both exercise pages and menu items; update README and todo.
- [ ] **Step 4: Run the full suite** `npx playwright test` → all PASS (report the count).
- [ ] **Step 5: Commit, push, open PR A** (title "Strings: texts and letters, palindrome and anagram"; body ends with the PR attribution lines), then stop for the user's merge.

## Part B: Tries

### Task 7: Grammar — `TrieNode`, `children[k]`

**Files:**
- Modify: `grammer.pegjs` — `new TrieNode()` / `yeni TrieDüğümü()` as a declaration/assignment rhs (next to `array_constructor`); `index_access` extended to `object_poperty` subscripts (`p.children[k]`, `root.children[w[i] - 'a']`) for reads; new statement `field_index_assignment`: `p.children[k] = <rhs>` (rhs: `new TrieNode()`, `null`, a name, an expression); pointer assignment `p = p.children[k]` stays an `assignment` with rhs text
- Regenerate: `js/grammar.js`
- Test: `tests/grammar.spec.js`

**Interfaces:**
- Produces: rhs `{type: 'trie node', lineNumber}`; statement `{type: 'field index assignment', '#evaluation': 0, target: 'p', field: 'children', index: 'k', rhs, text, lineNumber}` where `rhs` is `{type:'trie node'}` or an expression text.
- Produces: `p.children[k]` inside any expression stays as JS text `p.children[k]`.

- [ ] **Step 1: Write failing tests**: `parse('var root = new TrieNode()\n')[0].rhs.type === 'trie node'`; `parse('p.children[k] = new TrieNode()\n')[0]` has `type 'field index assignment'`, `target 'p'`, `index 'k'`; `parse("p.children[w[i] - 'a'] = null\n")` keeps `index` with `__chr("a")`; `parse('p = p.children[k]\n')[0].rhs === 'p.children[k]'`; `parse('if(p.children[k] == null)\n  return false\n')` (inside a function) keeps the condition; `parse('p.isEnd = true\n')` is the existing field assignment.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**, regenerate. **Step 4: Run** `tests/grammar.spec.js`, `tests/language.spec.js` → PASS.
- [ ] **Step 5: Commit** `git commit -m "Grammar: new TrieNode() and children[k]"`.

### Task 8: Engine — trie nodes

**Files:**
- Modify: `js/linkedlist.js` — `TrieNode` constructor next to `Node` (~156; `window.TrieNode`), `isTrieNode`, `allTrieNodes`, `trieRequested` (set in `parse` when the text contains `TrieNode`, kept/restored by `quietly()`), `processOneItem` branches for the `trie node` rhs and `field index assignment`, `isEnd` writes through the existing field-assignment path, `formatValue` (`t('trieNodeValue', {path})`), errors
- Modify: `js/i18n.js` — `eTrieField` (a `Node` field on a `TrieNode` or `children`/`isEnd` on a `Node`), `eTrieMany` (more than 60), `trieNodeValue`, narration keys `nTrieNew`, `nTrieChild`, `nTrieEnd`, tr/en/de
- Test: `tests/language.spec.js`

**Interfaces:**
- Produces: `TrieNode()` — `id`, `children` (array of 26 `null`, proxied: numeric reads push `cellReads.push({trie: node, index})`, out-of-range index throws `eLetterRange` when the index code contains `__chr(`, else `eArrayIndex`-style own error), `isEnd: false`, visual fields (`shown`, `position`, `parent`, `letter`: the index it hangs under, `shownEnd`).
- Produces: `trieWords(root): string[]` (engine helper for tests and narration: words of `isEnd` nodes in alphabetical order) exposed as `window.dsvTrieWords`.
- Produces: narration: new child — "`p.children[2]` ('c') yeni düğüme bağlandı"; `isEnd = true` — "'car' kelimesinin sonu işaretlendi".

- [ ] **Step 1: Write failing tests** (`RESULTS` rows): inserting "car", "cat" with an `insert(root, w)` function → `dsvTrieWords(root)` is `['car','cat']` and `root.children[2] != null`; `search` returns true/false/false for "car", "ca" (prefix, not a word), "dog"; errors: `root.next = null` → `eTrieField`; `var n = new Node(1)\nn.children[0] = null` → `eTrieField`; `root.children[26] = null` → own index error; inserting a word with `ç` → `eLetterRange`; 61 `new TrieNode()` → `eTrieMany`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `tests/language.spec.js`, `tests/ui.spec.js` → PASS.
- [ ] **Step 5: Commit** `git commit -m "Engine: trie nodes with children[26] and isEnd"`.

### Task 9: Drawing — the trie

**Files:**
- Modify: `js/linkedlist.js` — `trieLayout()` (n-ary tidy layout: a leaf takes the next free slot, a parent sits over the middle of its children, children in letter order; same idea as `forestOf` ~403), `drawTrie(items)` in `drawGraphics`/`layout`, `Pointer` and `redrawPointers` accept `TrieNode` targets, ghosts/focus for a new child edge and an `isEnd` change, `resetVisuals` replay of `children`/`isEnd`, `dsvState().trie`
- Test: `tests/ui.spec.js` (new `test.describe('trie', …)`)

**Interfaces:**
- Produces: drawing — node: circle radius 14 (`PAL.node` fill, `PAL.stroke`), `isEnd` node: second ring (radius 18); edge: line parent→child with the letter at its middle (12px, `PAL.text`); pointer labels as for nodes; new node/edge in the focus colour for its step; placed below the array bands (`topOffset()`), scaled by `fitCanvas` on phones.
- Produces: `dsvState().trie: {nodes: ['', 'c', 'ca', 'car', 'cat'], ends: ['car', 'cat'], pointers: {root: '', p: 'ca'}, focus: 'car'|null}` (nodes as prefix paths in breadth-first, letter order) and `dsvState().trieX: {'c': x, 'ca': x, …}` (for the ordering test).

- [ ] **Step 1: Write failing tests**: after inserting "car", "card", "care", "cat", "dog" the state's `nodes`/`ends` are exactly the prefixes / the five words; `trieX` keeps letter order (`trieX.car < trieX.cat`, `trieX.c < trieX.d`) and each parent is within its children's x range; stepping back over the `isEnd = true` of "card" removes `'card'` from `ends` and over the last `children[k] = new TrieNode()` removes that node; `pointers.p` follows the walk; `collect(p, k)` recursion: in the step where `k` is `"car"` the variables panel shows three `k` values (`"c"`, `"ca"`, `"car"` in the frames) and after the return only two; phone width (390px) draws without page error.
- [ ] **Step 2: Run** `npx playwright test tests/ui.spec.js -g "trie"` → FAIL.
- [ ] **Step 3: Implement**; screenshot-check the 5-word trie at desktop and 390px (`deviceScaleFactor: 1`).
- [ ] **Step 4: Run** full `tests/ui.spec.js` → PASS.
- [ ] **Step 5: Commit** `git commit -m "Drawing: the trie with lettered edges and word ends"`.

### Task 10: Code languages — `TrieNode` in C++, Java, Türkçe

**Files:**
- Modify: `js/codelang.js` — type `TrieNode*` (C++) / `TrieNode` (Java) from `new TrieNode()`, from `x.children[k]` and from parameters passed such values; `->children[k]` / `->isEnd` in C++; Türkçe view: `TrieNode` → `TrieDüğümü`, `.children` → `.çocuklar`, `.isEnd` → `.kelimeSonu` (both directions, in the field-name map used for `.veri`/`.sonraki`); reverse for C++ (`TrieNode* x = new TrieNode();`, `->`), Java (`TrieNode x = new TrieNode();`), and skipping a user-written `struct TrieNode {…}` / `class TrieNode {…}` like `struct Node`
- Test: `tests/grammar.spec.js`

**Interfaces:**
- Produces (forward, exact): `var root = new TrieNode()` → C++ `TrieNode* root = new TrieNode();`, Java `TrieNode root = new TrieNode();`, Türkçe `değişken root = yeni TrieDüğümü()`; `p.children[k] = new TrieNode()` → `p->children[k] = new TrieNode();` / `p.children[k] = new TrieNode();` / `p.çocuklar[k] = yeni TrieDüğümü()`; `p.isEnd = true` → `p->isEnd = true;` / `p.isEnd = true;` / `p.kelimeSonu = doğru`; `function insert(root, w)` → `void insert(TrieNode* root, string w)` / `static void insert(TrieNode root, String w)`; `function search(root, w)` returning `false`/`p.isEnd` → `bool` / `boolean`.

- [ ] **Step 1: Write failing tests** for the forward lines above and a reverse round trip (C++, Java, Türkçe source of `insert`/`search` runs to the same `dsvTrieWords(root)`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `tests/grammar.spec.js`, `tests/language.spec.js` → PASS.
- [ ] **Step 5: Commit** `git commit -m "Code languages: TrieNode in C++, Java and Türkçe"`.

### Task 11: Pages, exercise, docs, full run, PR B

**Files:**
- Create: `trie.html`, `autocomplete.html`, `exTrieSearch.html`
- Modify: `js/layout.js` (group "Metinler ve Trie": `['trie.html', {tr: 'Trie: ekleme ve arama', en: 'Trie: insert and search', de: 'Trie: einfügen und suchen'}]`, `['autocomplete.html', {tr: 'Trie ile otomatik tamamlama', en: 'Autocomplete with a trie', de: 'Autovervollständigung mit einem Trie'}]`; "Alıştırmalar": `['exTrieSearch.html', {tr: "Trie'de kelime ara", en: 'Search a word in a trie', de: 'Ein Wort im Trie suchen'}]`), `tests/pages.spec.js`, `language.html` (Trie section: predefined `struct TrieNode`/`class TrieNode`, fields, limits 60 nodes, `a`–`z`), `README.md`, `todo.md`
- Test: `tests/pages.spec.js`, `tests/exercise.spec.js`

**Interfaces:**
- `trie.html`: block 1 `insert(root, w)`; block 2 inserts "car", "card", "care", "cat", "dog" (separate calls); block 3 `search` for "car", "ca", "cow" printed. `EXPECTED['trie.html'] = ['[dsvTrieWords(root).join(","), output()]', ['car,card,care,cat,dog', 'true,false,false']]`.
- `autocomplete.html`: reuses `insert`; `prefixNode(root, prefix)`; `collect(p, k)` prints `k` at `isEnd` nodes, loops `i` 0–25 over non-null children with `collect(p.children[i], k + char('a' + i))`; block runs `collect(prefixNode(root, "car"), "car")`. `EXPECTED['autocomplete.html'] = ['output()', 'car,card,care']`.
- `exTrieSearch.html` expect: `search(root, "card") → true`, `search(root, "ca") → false` (prefix only), `search(root, "cart") → false`, `search(root, "") → false` (root is not a word end), setup inserts "car", "card", "cat".

- [ ] **Step 1: Write failing tests**: the three `EXPECTED`/exercise entries; an exercise test where a `search` that ignores `isEnd` fails on `"ca"`; a quiet-run test: after "Kontrol et" the page's own trie drawing (`dsvState().trie.nodes`) is as before.
- [ ] **Step 2: Run** → FAIL. **Step 3: Create** the pages, menu items, guide section, README/todo.
- [ ] **Step 4: Visual check** (desktop and 390px) of both pages' last steps; then the full suite `npx playwright test` → all PASS (report the count).
- [ ] **Step 5: Commit, push, open PR B** (title "Tries: insert, search and autocomplete"), then stop for the user's merge.
