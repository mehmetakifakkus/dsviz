// Exercise pages (ex*.html): the starter fails, the example solution passes, attempts and hints behave,
// progress is kept, errors are not attempts, plans count a solved exercise only.
const { test } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { expect, openPage, skipToEnd, runBlock, runCode, valueOf, outputText } = require('./helpers');

const ROOT = path.resolve(__dirname, '..');
const FILES = fs.readdirSync(ROOT).filter(f => /^ex[A-Z].*\.html$/.test(f)).sort();
const solutionOf = file => /<script type="text\/plain" id="ex-solution">\n([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(ROOT, file), 'utf8'))[1];
const setStudent = (page, code) => page.evaluate(code => document.querySelectorAll('.CodeMirror')[1].CodeMirror.setValue(code), code);
const progress = page => page.evaluate(() => JSON.parse(localStorage.getItem('dsv-exercises') || '{}'));
const check = page => page.locator('.ex-check').click();
const planLink = (plan, file, i) => '/' + file + '#plan=' + Buffer.from(JSON.stringify(plan)).toString('base64url') + '&i=' + i;

test('there are nineteen exercises and the menu lists them', () => {
	expect(FILES).toEqual(['exAnagram.html', 'exAppend.html', 'exArrayMax.html', 'exBinarySearch.html', 'exBubbleSort.html', 'exDedupe.html', 'exGridPaths.html', 'exHasCycle.html', 'exIsSorted.html',
		'exLength.html', 'exMiddle.html', 'exPalindrome.html', 'exPascal.html', 'exReverse.html', 'exRowSum.html', 'exStack.html', 'exTreeHeight.html', 'exTreeSum.html', 'exTrieSearch.html']);
});

for (const file of FILES) {
	test(`${file}: the starter does not pass, the example solution does and is remembered`, async ({ page }) => {
		const problems = await openPage(page, file);
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		expect((await progress(page))[file]).toEqual({ done: false, attempts: 1 });

		await setStudent(page, solutionOf(file));
		await check(page);
		await expect(page.locator('.ex-result.ok')).toHaveText('Doğru! Alıştırma tamam.');
		await expect(page.locator('.ex-status')).toHaveText('Yapıldı ✓');
		expect((await progress(page))[file]).toEqual({ done: true, attempts: 2 });
		await page.reload();                                                  // the menu shows what was solved the next time it is built
		await page.waitForFunction(() => window.dsvReady === true);
		await expect(page.locator('.ex-status')).toHaveText('Yapıldı ✓');
		await expect(page.locator(`.drawer a[href="${file}"] .ex-mark`)).toHaveCount(1);
		expect(problems).toEqual([]);
	});
}

test('a failing check says what was expected, not what the hidden test is', async ({ page }) => {
	const problems = await openPage(page, 'exReverse.html');
	await setStudent(page, 'function reverse(head)\n{\n  return head\n}\n');
	await check(page);
	const text = await page.locator('.ex-result').textContent();
	expect(text).toContain('Henüz değil.');
	expect(text).toContain('beklenen "4>3>2>1", senin sonucun "1>2>3>4"');
	expect(text).not.toMatch(/build|new Node/);
	expect(problems).toEqual([]);
});

test('hints open one by one after attempts, the solution after two failed attempts', async ({ page }) => {
	const problems = await openPage(page, 'exReverse.html');
	await expect(page.locator('.ex-hint-btn')).toBeDisabled();       // nothing tried yet
	await expect(page.locator('.ex-solution-btn')).toBeHidden();
	await check(page);
	await expect(page.locator('.ex-hint-btn')).toBeEnabled();
	await page.locator('.ex-hint-btn').click();
	await expect(page.locator('.ex-hint-list li')).toHaveCount(1);
	await expect(page.locator('.ex-hint-btn')).toBeDisabled();       // the next one needs another attempt
	await expect(page.locator('.ex-solution-btn')).toBeHidden();
	await check(page);
	await expect(page.locator('.ex-hint-btn')).toBeEnabled();
	await expect(page.locator('.ex-solution-btn')).toBeVisible();
	await page.locator('.ex-solution-btn').click();
	await expect(page.locator('.ex-solution pre')).toContainText('function reverse(head)');
	expect(await page.evaluate(() => document.querySelectorAll('.CodeMirror')[1].CodeMirror.getValue())).not.toContain('var prev'); // the editor is left alone
	expect(problems).toEqual([]);
});

test('an error in the student\'s code is explained and is not an attempt', async ({ page }) => {
	const problems = await openPage(page, 'exReverse.html');
	await setStudent(page, 'var q = nothing\n');
	await check(page);
	await expect(page.locator('.ex-result.bad')).toContainText('Kodunda bir hata var');
	await expect(page.locator('#output')).toContainText('nothing');
	expect((await progress(page))['exReverse.html']).toBeUndefined();
	await setStudent(page, 'var i = 0\nwhile(i < 5)\n{\n}\n');           // an endless loop ends with the engine's own error
	await check(page);
	await expect(page.locator('.ex-result.bad')).toContainText('Kodunda bir hata var');
	expect((await progress(page))['exReverse.html']).toBeUndefined();
	expect(problems).toEqual([]);
});

test('a student function that fails only in the hidden test is a failed attempt with the explained error', async ({ page }) => {
	const problems = await openPage(page, 'exMiddle.html');
	await setStudent(page, 'function middle(head)\n{\n  return head.next.next.next.next.next\n}\n');   // fine for the 5-node sample, null pointer for short lists
	await check(page);
	await expect(page.locator('.ex-result.bad')).toBeVisible();
	expect((await progress(page))['exMiddle.html'].attempts).toBe(1);
	await expect(page.locator('.dsv-error-line')).toHaveCount(0);       // the hidden test's failure does not mark the student's line
	expect(problems).toEqual([]);
});

test('hints and the solution open even when the browser will not store anything', async ({ page }) => {
	await page.addInitScript(() => {
		const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
		Storage.prototype.getItem = function(k){ if (k === 'dsv-exercises') throw new Error('blocked'); return get.call(this, k); };
		Storage.prototype.setItem = function(k, v){ if (k === 'dsv-exercises') throw new Error('quota'); return set.call(this, k, v); };
	});
	const problems = await openPage(page, 'exReverse.html');
	await check(page);
	await expect(page.locator('.ex-hint-btn')).toBeEnabled();
	await check(page);
	await expect(page.locator('.ex-solution-btn')).toBeVisible();
	await expect(page.locator('.ex-attempts')).toHaveText('2 deneme');
	await setStudent(page, solutionOf('exReverse.html'));
	await check(page);
	await expect(page.locator('.ex-status')).toHaveText('Yapıldı ✓');
	expect(problems).toEqual([]);
});

test('in lesson mode the check belongs to the student\'s block and shows only with it', async ({ page }) => {
	const problems = await openPage(page, 'exReverse.html', { lessonMode: true });
	await expect(page.locator('.exercise-panel')).toBeHidden();         // the first part: the given list
	await page.locator('.lesson-next').click();
	await expect(page.locator('.exercise-panel')).toBeVisible();        // the second part: the student's block and its check
	await expect(page.locator('.ex-check')).toBeVisible();
	await page.locator('.lesson-prev').click();
	await expect(page.locator('.exercise-panel')).toBeHidden();
	expect(problems).toEqual([]);
});

test('a misnamed function is explained without a line number of the hidden test', async ({ page }) => {
	const problems = await openPage(page, 'exMiddle.html');
	await setStudent(page, 'function mid(head)\n{\n  return head\n}\n');
	await check(page);
	const text = await page.locator('.ex-result').textContent();
	expect(text).toContain('"middle" tanımlı değil');
	expect(text).not.toMatch(/Satır \d+: "middle"/);
	expect(problems).toEqual([]);
});

test('Pascal and grid paths cannot be passed by writing only the checked cells', async ({ page }) => {
	let problems = await openPage(page, 'exGridPaths.html');
	await setStudent(page, 'dp[2][3] = 10\ndp[4][4] = 70\ndp[1][1] = 2\n');
	await check(page);
	await expect(page.locator('.ex-result.bad')).toBeVisible();
	expect(problems).toEqual([]);
	problems = await openPage(page, 'exPascal.html');
	await setStudent(page, 'p[5][0] = 1\np[5][1] = 5\np[5][2] = 10\np[5][3] = 10\np[5][4] = 5\np[5][5] = 1\np[2][1] = 2\np[3][3] = 1\n');
	await check(page);
	await expect(page.locator('.ex-result.bad')).toBeVisible();
	expect(problems).toEqual([]);
});

test('Pascal: filling the cells beyond the triangle is wrong too', async ({ page }) => {
	const problems = await openPage(page, 'exPascal.html');
	await setStudent(page, solutionOf('exPascal.html') + 'p[0][5] = 0\n');
	await check(page);
	await expect(page.locator('.ex-result.bad')).toBeVisible();
	expect(problems).toEqual([]);
});

test('small things: "1 deneme", the locked-hint reason is written next to the button, the menu mark is live, walk of a number', async ({ page }) => {
	const problems = await openPage(page, 'exReverse.html');
	await expect(page.locator('.ex-hint-note')).toHaveText('Bir sonraki ipucu bir denemeden sonra açılır.');
	await setStudent(page, 'function reverse(head)\n{\n  return 5\n}\n');
	await check(page);
	await expect(page.locator('.ex-attempts')).toHaveText('1 deneme');
	await expect(page.locator('.ex-result')).toContainText('senin sonucun "5"');   // not an empty text
	await expect(page.locator('.ex-hint-note')).toBeHidden();
	await expect(page.locator('.drawer a[href="exReverse.html"] .ex-mark')).toHaveCount(0);
	await setStudent(page, solutionOf('exReverse.html'));
	await check(page);
	await expect(page.locator('.drawer a[href="exReverse.html"] .ex-mark')).toHaveCount(1);   // without a reload
	expect(problems).toEqual([]);
});

test('broken saved progress does not break the page', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('dsv-exercises', '{{{'));
	const problems = await openPage(page, 'exLength.html');
	await setStudent(page, solutionOf('exLength.html'));
	await check(page);
	await expect(page.locator('.ex-result.ok')).toBeVisible();
	expect(problems).toEqual([]);
});

test('the check leaves the student\'s own animation drawn', async ({ page }) => {
	const problems = await openPage(page, 'exReverse.html');
	const solution = solutionOf('exReverse.html');
	await setStudent(page, solution);
	await page.locator('button.dsv-run').nth(1).click();
	await skipToEnd(page);
	const plain = await page.evaluate(() => window.dsvState());
	await check(page);
	await skipToEnd(page);
	await expect(page.locator('.ex-result.ok')).toBeVisible();
	expect(await page.evaluate(() => window.dsvState())).toEqual(plain);
	await page.locator('button.dsv-run').nth(1).click();               // running again starts clean
	await skipToEnd(page);
	expect(await page.evaluate(() => window.dsvState())).toEqual(plain);
	expect(problems).toEqual([]);
});

for (const lang of ['turkce', 'cpp', 'java'])
	for (const file of FILES)
		test(`${file} is solved in ${lang} code too`, async ({ page }) => {
			const problems = await openPage(page, file, { codeLang: lang });
			const w = solutionOf(file);
			const shown = await page.evaluate(([code, id]) => window.dsvCode.langs[id].to([code])[0], [w, lang]);
			await setStudent(page, shown);
			await check(page);
			await expect(page.locator('.ex-result.ok')).toBeVisible();
			if (!/^ex(Pascal|GridPaths)\.html$/.test(file)) expect((await page.evaluate(() => window.dsvCasesLast)).found).toBeNull();   // the search finds nothing in this code language either
			await page.locator('.ex-solution-btn').click();
			const text = await page.locator('.ex-solution pre').textContent();
			if (lang !== 'turkce') expect(text).not.toMatch(/\bvar\b/);
			expect(problems).toEqual([]);
		});

test('in a lesson plan an exercise counts when it is solved, not when it is run', async ({ page }) => {
	const plan = { v: 1, t: 'Deneme', d: '', i: [['exReverse.html'], ['stack.html']], c: 'dugum', m: 0 };
	await page.addInitScript(() => localStorage.setItem('dsv-tour-done', '1'));
	const problems = [];
	page.on('pageerror', e => problems.push(e.message));
	await page.goto(planLink(plan, 'exReverse.html', 0));
	await page.waitForFunction(() => window.dsvReady === true);
	await page.locator('button.dsv-run').nth(1).click();               // only run
	await skipToEnd(page);
	expect(await page.evaluate(() => localStorage.getItem('dsv-plan-progress'))).toBeNull();
	await check(page);                                                  // the starter fails
	expect(await page.evaluate(() => localStorage.getItem('dsv-plan-progress'))).toBeNull();
	await setStudent(page, solutionOf('exReverse.html'));
	await check(page);
	await expect(page.locator('.ex-result.ok')).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('dsv-plan-progress'))).toContain('exReverse.html');
	expect(problems).toEqual([]);
});

test.describe('comparison drawing', () => {
	const draw = (page, args) => page.evaluate(a => {
		const el = window.dsvCompare.draw(...a);
		if (!el) return null;
		const side = s => {
			const box = el.querySelector(`.ex-cmp-side[data-side="${s}"]`);
			return {
				items: box.querySelectorAll('.ex-cmp-item').length,
				diff: box.querySelectorAll('.ex-cmp-item.diff').length,
				extra: box.querySelectorAll('.ex-cmp-item.extra').length,
				missing: box.querySelectorAll('.ex-cmp-item.missing').length,
				values: [...box.querySelectorAll('.ex-cmp-value')].map(v => v.textContent),
				empty: box.querySelectorAll('.ex-cmp-empty').length
			};
		};
		return { expected: side('expected'), actual: side('actual') };
	}, args);

	test('the shape of an expectation comes from the expression and the expected value', async ({ page }) => {
		const problems = await openPage(page, 'exReverse.html');
		expect(await page.evaluate(() => [
			window.dsvCompare.shape('walk(reverse(build(4)))', '4>3>2>1'),
			window.dsvCompare.shape('back(t)', '1'),
			window.dsvCompare.shape('Array.from(a)', [1, 2]),
			window.dsvCompare.shape('Array.from(p).map(function(r){ return Array.from(r); })', [[1], [2]]),
			window.dsvCompare.shape('search(7)', -1)
		])).toEqual(['list', 'list', 'array', 'grid', 'value']);
		expect(problems).toEqual([]);
	});

	test('lists: different, missing and extra nodes are marked; an empty list is "empty"', async ({ page }) => {
		const problems = await openPage(page, 'exReverse.html');
		let d = await draw(page, ['list', '4>3>2>1', '1>2>3>4', false]);
		expect(d.expected).toMatchObject({ items: 4, diff: 4 });
		expect(d.actual).toMatchObject({ items: 4, diff: 4 });
		d = await draw(page, ['list', '1>2>3', '1>2', false]);
		expect(d.expected).toMatchObject({ items: 3, missing: 1, diff: 0 });
		expect(d.actual).toMatchObject({ missing: 1 });
		d = await draw(page, ['list', '1>2', '1>2>3', false]);
		expect(d.actual).toMatchObject({ items: 3, extra: 1, diff: 0 });
		d = await draw(page, ['list', '', '1', false]);
		expect(d.expected).toMatchObject({ items: 0, empty: 1 });
		expect(d.actual).toMatchObject({ items: 1, extra: 1 });
		d = await draw(page, ['list', '1', '', false]);                           // the student's list is empty: said so
		expect(d.actual).toMatchObject({ empty: 1, missing: 1 });
		d = await draw(page, ['list', '4>3>2>1', 5, true]);                       // not a list: one value per side
		expect(d.expected.values).toEqual(['"4>3>2>1"']);
		expect(d.actual.values).toEqual(['5']);
		expect(problems).toEqual([]);
	});

	test('grids, arrays, values and the limits', async ({ page }) => {
		const problems = await openPage(page, 'exReverse.html');
		let d = await draw(page, ['grid', [[1, null], [1, 1]], [[1, 0], [1, 1]], false]);
		expect(d.expected).toMatchObject({ items: 4, diff: 1 });
		expect(d.actual).toMatchObject({ items: 4, diff: 1 });
		d = await draw(page, ['grid', [[1], [2]], [[1]], false]);
		expect(d.expected).toMatchObject({ missing: 1 });
		d = await draw(page, ['array', [3, 7, 12], [7, 3, 12], false]);
		expect(d.expected).toMatchObject({ items: 3, diff: 2 });
		d = await draw(page, ['array', [1, 2], 7, false]);                         // an array was expected, a number came
		expect(d.actual.values).toEqual(['7']);
		d = await draw(page, ['value', 9, 8, false]);
		expect(d.expected.values).toEqual(['9']);
		expect(d.actual.values).toEqual(['8']);
		expect(await draw(page, ['list', '1', undefined, false])).toBeNull();      // no value: nothing to draw
		expect(await draw(page, ['list', Array.from({ length: 51 }, (_, i) => i).join('>'), '1', false])).toBeNull();
		expect(await draw(page, ['grid', Array.from({ length: 13 }, () => [1]), [[1]], false])).toBeNull();
		expect(problems).toEqual([]);
	});
	test('a failed check draws each failing expectation under its text', async ({ page }) => {
		const problems = await openPage(page, 'exReverse.html');
		await setStudent(page, 'function reverse(head)\n{\n  return head\n}\n');
		await check(page);
		await expect(page.locator('.ex-result li').first()).toContainText('Karşı örnek: reverse(1 → 2)');   // the counterexample comes first, the fixed rows follow
		const first = page.locator('.ex-result li').nth(1);
		await expect(first).toContainText('beklenen "4>3>2>1", senin sonucun "1>2>3>4"');   // the text stays
		await expect(first.locator('.ex-cmp-side[data-side="expected"] .ex-cmp-item.diff')).toHaveCount(4);
		await expect(first.locator('.ex-cmp-side[data-side="actual"] .ex-cmp-item.diff')).toHaveCount(4);

		await setStudent(page, 'function reverse(head)\n{\n  return 5\n}\n');                // not a list: values
		await check(page);
		await expect(page.locator('.ex-result li').nth(1).locator('.ex-cmp-side[data-side="actual"] .ex-cmp-value')).toHaveText('5');
		expect(problems).toEqual([]);
	});

	test('arrays and grids are drawn too, and nothing hidden shows', async ({ page }) => {
		let problems = await openPage(page, 'exBubbleSort.html');
		await setStudent(page, 'function sortArray()\n{\n}\n');
		await check(page);
		const sample = page.locator('.ex-result li').first();
		await expect(sample.locator('.ex-cmp-shape-array')).toHaveCount(1);
		expect(await sample.locator('.ex-cmp-side[data-side="actual"] .ex-cmp-item.diff').count()).toBeGreaterThan(0);
		expect(problems).toEqual([]);

		problems = await openPage(page, 'exPascal.html');
		await setStudent(page, 'p[0][0] = 1\n');
		await check(page);
		await expect(page.locator('.ex-result .ex-cmp-grid')).toHaveCount(2);
		expect(await page.locator('.ex-result .ex-cmp-item.missing, .ex-result .ex-cmp-item.diff').count()).toBeGreaterThan(0);
		expect(await page.locator('.ex-result').textContent()).not.toMatch(/Array\.from|build|load\d/);
		expect(problems).toEqual([]);
	});

	test('no drawing when the student\'s function has no value to show', async ({ page }) => {
		const problems = await openPage(page, 'exMiddle.html');
		await setStudent(page, 'function middle(head)\n{\n  return head.next.next.next.next.next\n}\n');
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		await expect(page.locator('.ex-result .ex-compare')).toHaveCount(0);
		expect(problems).toEqual([]);
	});
});

test.describe('attempt history', () => {
	const items = page => page.locator('.ex-history .ex-hist-item');
	const kinds = page => items(page).evaluateAll(els => els.map(e => e.getAttribute('data-kind')));
	const setSetting = (page, key, value) => page.evaluate(([k, v]) => {
		const s = JSON.parse(localStorage.getItem('dsv-settings') || '{}'); s[k] = v; localStorage.setItem('dsv-settings', JSON.stringify(s));
	}, [key, value]);
	const reload = async page => { await page.reload(); await page.waitForFunction(() => window.dsvReady === true); };

	test('every check is kept, newest first; a code that does not run is kept but is not an attempt', async ({ page }) => {
		const problems = await openPage(page, 'exReverse.html');
		await expect(page.locator('.ex-history')).toBeHidden();             // nothing yet
		await check(page);                                                  // the starter fails
		await setStudent(page, 'var q = nothing\n');
		await check(page);                                                  // does not run
		await setStudent(page, solutionOf('exReverse.html'));
		await check(page);                                                  // passes
		await expect(page.locator('.ex-history summary').first()).toHaveText('Önceki denemelerim (3)');
		expect(await kinds(page)).toEqual(['pass', 'error', 'fail']);
		expect((await progress(page))['exReverse.html'].attempts).toBe(2);
		expect(problems).toEqual([]);
	});

	test('an attempt shows its code, its drawing and its first issue in the current language; its code can be loaded back', async ({ page }) => {
		const problems = await openPage(page, 'exReverse.html');
		const wrong = 'function reverse(head)\n{\n  return head\n}\n';
		await setStudent(page, wrong);
		await check(page);
		await page.locator('.ex-history > summary').click();
		const item = items(page).first();
		await expect(item.locator('summary')).toContainText('Karşı örnek: reverse(1 → 2)');   // the counterexample is the first issue
		await item.locator('summary').click();
		await expect(item.locator('pre.ex-hist-code')).toHaveText(wrong);
		await expect(item.locator('.ex-compare')).toHaveCount(2);   // the counterexample's drawing and the one of the fixed expectation

		await setStudent(page, 'something else\n');
		await item.locator('.ex-hist-load').click();
		expect(await page.evaluate(() => document.querySelectorAll('.CodeMirror')[1].CodeMirror.getValue())).toBe(wrong);

		await setSetting(page, 'lang', 'en');
		await reload(page);
		await expect(items(page)).toHaveCount(1);                            // kept after a reload
		await expect(items(page).first().locator('summary')).toContainText('Counterexample: reverse(1 → 2)');
		expect(problems).toEqual([]);
	});

	test('an attempt written in another code language cannot be loaded, but its code is shown', async ({ page }) => {
		const problems = await openPage(page, 'exReverse.html');
		await check(page);
		await setSetting(page, 'codeLang', 'cpp');
		await reload(page);
		const item = items(page).first();
		await page.locator('.ex-history > summary').click();
		await item.locator('summary').click();
		await expect(item.locator('.ex-hist-load')).toHaveCount(0);
		await expect(item.locator('.ex-hist-lang')).toContainText('Düğüm');
		await expect(item.locator('pre.ex-hist-code')).toContainText('function reverse(head)');
		expect(problems).toEqual([]);
	});

	test('ten attempts are kept, long code is cut, the history can be cleared without touching progress', async ({ page }) => {
		const problems = await openPage(page, 'exLength.html');
		for (let k = 0; k < 11; k++) await check(page);
		await expect(items(page)).toHaveCount(10);
		await setStudent(page, solutionOf('exLength.html') + '// ' + 'x'.repeat(6000) + '\n');
		await check(page);
		const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dsv-attempts'))['exLength.html'][0].code.length);
		expect(saved).toBe(5000);
		await page.locator('.ex-history > summary').click();
		await page.locator('.ex-hist-clear').click();
		await expect(page.locator('.ex-history')).toBeHidden();
		await expect(page.locator('.ex-status')).toHaveText('Yapıldı ✓');
		expect((await progress(page))['exLength.html'].done).toBe(true);
		expect(problems).toEqual([]);
	});

	test('a crash only on hidden inputs is a failed attempt with its error, and nothing hidden is kept', async ({ page }) => {
		const problems = await openPage(page, 'exMiddle.html');
		await setStudent(page, 'function middle(head)\n{\n  return head.next.next.next.next.next\n}\n');
		await check(page);
		expect(await kinds(page)).toEqual(['fail']);
		const stored = await page.evaluate(() => localStorage.getItem('dsv-attempts'));
		expect(stored).toContain('null');                                  // the explained null-pointer message
		expect(stored).not.toMatch(/build|walk\(|load\d/);
		expect(await page.locator('.ex-history').textContent()).not.toMatch(/build|walk\(|load\d/);
		expect(problems).toEqual([]);
	});

	test('with storage blocked the history still works during the visit', async ({ page }) => {
		await page.addInitScript(() => {
			const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
			Storage.prototype.getItem = function(k){ if (k === 'dsv-attempts') throw new Error('blocked'); return get.call(this, k); };
			Storage.prototype.setItem = function(k, v){ if (k === 'dsv-attempts') throw new Error('quota'); return set.call(this, k, v); };
		});
		const problems = await openPage(page, 'exReverse.html');
		await check(page);
		await check(page);
		await expect(items(page)).toHaveCount(2);
		expect(problems).toEqual([]);
	});
});

test.describe('mistakes: review fixes', () => {
	test('a value that cannot be written as JSON (a function, a node with a cycle) still gives a result and a history entry', async ({ page }) => {
		const problems = await openPage(page, 'exReverse.html');
		await setStudent(page, 'function reverse(head)\n{\n  return reverse\n}\n');
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		await expect(page.locator('.ex-history .ex-hist-item')).toHaveCount(1);
		expect(problems).toEqual([]);
	});

	test('an error in a checked call keeps its explained message in the history', async ({ page }) => {
		const problems = await openPage(page, 'exMiddle.html');
		await setStudent(page, 'function middle(head)\n{\n  return head.next.next.next.next.next\n}\n');
		await check(page);
		const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('dsv-attempts'))['exMiddle.html'][0]);
		expect(JSON.stringify(stored)).toContain('pointer');                  // the explained null-pointer message
		await page.locator('.ex-history > summary').click();
		await page.locator('.ex-hist-item summary').first().click();
		await expect(page.locator('.ex-hist-item').first()).toContainText('pointer');
		expect(problems).toEqual([]);
	});

	test('a null result is drawn like any other value', async ({ page }) => {
		const problems = await openPage(page, 'exStack.html');
		await check(page);                                                  // the starter's pop() returns null
		await expect(page.locator('.ex-result li').first()).toContainText('Karşı örnek: ');   // the counterexample row comes first
		const first = page.locator('.ex-result li').filter({ hasText: 'Üç değer koyup birini çıkarınca' });
		await expect(first.locator('.ex-cmp-side[data-side="expected"] .ex-cmp-value')).toHaveText('3');
		await expect(first.locator('.ex-cmp-side[data-side="actual"] .ex-cmp-value')).toHaveText('null');
		expect(problems).toEqual([]);
	});

	test('broken history entries do not stop the exercise', async ({ page }) => {
		await page.addInitScript(() => localStorage.setItem('dsv-attempts', JSON.stringify({ 'exLength.html': [null, { results: 'x' }, { results: [null], kind: 'fail', code: 'a' }, 5,
			{ t: '2026-11-13T10:00:00Z', lang: 'dugum', code: 'print 1\n', kind: 'fail', error: null, results: [] }] })));
		const problems = await openPage(page, 'exLength.html');
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		expect(await page.locator('.ex-history .ex-hist-item').count()).toBeGreaterThan(1);
		expect(problems).toEqual([]);
	});

	test('on a phone long values and long result lines stay inside the page', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 900 });
		const problems = await openPage(page, 'exReverse.html');
		await setStudent(page, 'function reverse(head)\n{\n  var p = head\n  while(p.next != null)\n  {\n    p = p.next\n  }\n  p.next = head\n  return head\n}\n');   // a cycle: a 50-node text
		await check(page);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
		const box = await page.evaluate(() => {
			const el = window.dsvCompare.draw('value', 3, { data: 1, next: { data: 2, next: { data: 3, next: null } }, note: 'x'.repeat(80) }, false).querySelector('[data-side="actual"] .ex-cmp-value');
			document.querySelector('.exercise-panel').appendChild(el);
			return { scroll: el.scrollHeight, client: el.clientHeight };
		});
		expect(box.scroll).toBeLessThanOrEqual(box.client + 1);               // the text fits its box
		expect(problems).toEqual([]);
	});
});

test('texts: a palindrome check of only the outer letters and an anagram check of only which letters occur are caught', async ({ page }) => {
	let problems = await openPage(page, 'exPalindrome.html');
	await setStudent(page, 'function isPalindrome(s)\n{\n  if(s.length == 0)\n    return true\n  return s[0] == s[s.length - 1]\n}\n');
	await check(page);
	await expect(page.locator('.ex-result.bad')).toBeVisible();
	await expect(page.locator('.ex-result')).toContainText('"abca"');
	expect(problems).toEqual([]);

	problems = await openPage(page, 'exAnagram.html');
	await setStudent(page, "function isAnagram(a, b)\n{\n  if(a.length != b.length)\n    return false\n  var seen = new Array(26)\n  for(var i = 0; i < 26; i++)\n    seen[i] = 0\n  for(var i = 0; i < b.length; i++)\n    seen[b[i] - 'a'] = 1\n  for(var i = 0; i < a.length; i++)\n  {\n    if(seen[a[i] - 'a'] == 0)\n      return false\n  }\n  return true\n}\n");
	await check(page);
	await expect(page.locator('.ex-result.bad')).toBeVisible();
	await expect(page.locator('.ex-result')).toContainText('"aab"');
	expect(problems).toEqual([]);
});

test("texts: after a check the page's own run still draws the text strips", async ({ page }) => {
	const problems = await openPage(page, 'exPalindrome.html');
	await setStudent(page, solutionOf('exPalindrome.html'));
	await check(page);
	await expect(page.locator('.ex-result.ok')).toBeVisible();
	await page.locator('button.dsv-run').nth(1).click();
	await skipToEnd(page);
	let seen = false;
	while (!seen && await page.locator('.dsv-player button[title="Geri adım"]').isEnabled()) {
		await page.locator('.dsv-player button[title="Geri adım"]').click();
		seen = (await page.evaluate(() => window.dsvState().texts)).length > 0;
	}
	expect(seen).toBe(true);
	expect(problems).toEqual([]);
});

test('trie search: a search that forgets isEnd is caught, and a check leaves the drawn trie as it was', async ({ page }) => {
	const problems = await openPage(page, 'exTrieSearch.html');
	await page.locator('button.dsv-run').nth(0).click();
	await skipToEnd(page);
	const before = (await page.evaluate(() => window.dsvState())).trie;
	expect(before.nodes.length).toBeGreaterThan(1);
	await setStudent(page, "function search(root, w)\n{\n  var p = root\n  for(var i = 0; i < w.length; i++)\n  {\n    var k = w[i] - 'a'\n    if(p.children[k] == null)\n      return false\n    p = p.children[k]\n  }\n  return true\n}\n");
	await check(page);
	await expect(page.locator('.ex-result.bad')).toBeVisible();
	await expect(page.locator('.ex-result')).toContainText('"ca"');
	expect((await page.evaluate(() => window.dsvState())).trie).toEqual(before);
	expect(problems).toEqual([]);
});

test.describe('counterexamples: inputs', () => {
	const inputs = (page, spec) => page.evaluate(s => window.dsvCases.inputs(s).map(c => ({ size: c.size, data: Object.fromEntries(Object.entries(c.args).map(([k, a]) => [k, a.data])) })), spec);
	const datas = async (page, spec, key) => (await inputs(page, spec)).map(c => c.data[key]);

	test('texts: shorter first, then by letters; two texts by total size', async ({ page }) => {
		await openPage(page, 'exPalindrome.html');
		expect(await datas(page, { inputs: { s: { type: 'text', letters: 'ab', max: 2 } } }, 's')).toEqual(['', 'a', 'b', 'aa', 'ab', 'ba', 'bb']);
		const pairs = await inputs(page, { inputs: { a: { type: 'text', letters: 'ab', max: 1 }, b: { type: 'text', letters: 'ab', max: 1 } } });
		expect(pairs.length).toBe(9);
		expect(pairs.map(c => c.size)).toEqual([0, 1, 1, 1, 1, 2, 2, 2, 2]);
		expect(pairs.slice(0, 4).map(c => [c.data.a, c.data.b])).toEqual([['', ''], ['', 'a'], ['', 'b'], ['a', '']]);
		expect(await datas(page, { inputs: { s: { type: 'text', letters: 'ab', max: 2, min: 1 } } }, 's')).toEqual(['a', 'b', 'aa', 'ab', 'ba', 'bb']);
	});

	test('lists: sorted, cycle, counting', async ({ page }) => {
		await openPage(page, 'exPalindrome.html');
		const vals = async spec => (await datas(page, { inputs: { l: spec } }, 'l')).map(d => d.values);
		expect(await vals({ type: 'list', values: [1, 2], max: 2 })).toEqual([[], [1], [2], [1, 1], [1, 2], [2, 1], [2, 2]]);
		expect(await vals({ type: 'list', values: [1, 2], max: 2, sorted: true })).toEqual([[], [1], [2], [1, 1], [1, 2], [2, 2]]);
		const cyc = await datas(page, { inputs: { l: { type: 'list', values: [1], max: 2, cycle: true } } }, 'l');
		expect(cyc).toEqual([
			{ values: [], cycleTo: null },
			{ values: [1], cycleTo: null }, { values: [1], cycleTo: 0 },
			{ values: [1, 1], cycleTo: null }, { values: [1, 1], cycleTo: 0 }, { values: [1, 1], cycleTo: 1 }
		]);
		expect(await vals({ type: 'list', values: [], counting: true, max: 3, min: 1 })).toEqual([[1], [1, 2], [1, 2, 3]]);
	});

	test('trees, ops, caps and other kinds', async ({ page }) => {
		await openPage(page, 'exPalindrome.html');
		expect(await datas(page, { inputs: { t: { type: 'tree', max: 2 } } }, 't')).toEqual([
			null, { v: 1, l: null, r: null }, { v: 1, l: { v: 2, l: null, r: null }, r: null }, { v: 1, l: null, r: { v: 2, l: null, r: null } }
		]);
		expect(await datas(page, { inputs: { o: { type: 'ops', max: 2, values: [1] } } }, 'o')).toEqual([
			[], [['push', 1]], [['push', 1], ['push', 1]], [['push', 1], ['pop']]
		]);
		const big = await inputs(page, { inputs: { l: { type: 'list', values: [1, 2, 3, 4, 5, 6, 7, 8, 9], max: 12 }, t: { type: 'text', letters: 'abcdefgh', max: 12 } } });
		expect(big.length).toBe(2000);
		expect(big[0].size).toBe(0);
		expect(await datas(page, { inputs: { n: { type: 'number', values: [3, 5] } } }, 'n')).toEqual([3, 5]);
		expect(await datas(page, { inputs: { w: { type: 'trie', words: ['ab', 'b'], max: 2 } } }, 'w')).toEqual([[], ['b'], ['ab'], ['ab', 'b']]);
		expect(await datas(page, { inputs: { g: { type: 'given', as: 'text', items: ['xy', 'z'] } } }, 'g')).toEqual(['z', 'xy']);
		expect(await datas(page, { inputs: { m: { type: 'matrix', name: 'g', fills: [[[1, 0], [0, 1]]] } } }, 'm')).toEqual([[[1, 0], [0, 1]]]);
		expect(await datas(page, { inputs: { a: { type: 'array', name: 'a', n: 'n', values: [1, 2], max: 2, min: 1, sorted: true } } }, 'a')).toEqual([[1], [2], [1, 1], [1, 2], [2, 2]]);
	});

	test('show, code and build', async ({ page }) => {
		await openPage(page, 'exPalindrome.html');
		const r = await page.evaluate(() => {
			const one = (spec, f) => window.dsvCases.inputs({ inputs: { x: spec } }).map(c => f(c.args.x));
			const lists = window.dsvCases.inputs({ inputs: { x: { type: 'list', values: [1, 2], max: 2, cycle: true } } }).map(c => c.args.x);
			const l12 = lists.find(a => a.data.values.join() === '1,2' && a.data.cycleTo === null);
			const lc = lists.find(a => a.data.cycleTo === 0 && a.data.values.join() === '1,2');
			const b1 = l12.build(), b2 = l12.build();
			const cb = lc.build();
			return {
				emptyTr: lists[0].show('tr'), emptyEn: lists[0].show('en'), emptyDe: lists[0].show('de'),
				plain: l12.show('en'), cyc: lc.show('tr'),
				code: l12.code('cx'), emptyCode: lists[0].code('cx'), cycCode: lc.code('cx'),
				walked: (() => { const o = []; for (let n = b1; n && o.length < 50; n = n.next) o.push(n.data); return o.join('>'); })(), distinct: b1 !== b2 && b1.next !== b2.next, cycleBuilt: cb.next.next === cb,
				text: one({ type: 'text', letters: 'a', max: 1 }, a => [a.show('en'), a.code('cx'), a.build()]),
				tree: one({ type: 'given', as: 'tree', items: [{ v: 4, l: { v: 2, l: null, r: null }, r: { v: 8, l: null, r: null } }] }, a => [a.show('en'), a.code('cx'), a.build().left.data]),
				trie: one({ type: 'given', as: 'trie', items: [['ab', 'b']] }, a => { const t = a.build(); return [a.show('en'), a.code('cx'), t.raw[0].raw[1].isEnd, t.raw[1].isEnd, t.raw[0].letter, t.raw[0].parentNode === t]; }),
				ops: one({ type: 'ops', max: 2, values: [1] }, a => a.show('en') + '|' + a.code('cx'))
			};
		});
		expect(r.emptyTr).toBe('boş liste');
		expect(r.emptyEn).toBe('empty list');
		expect(r.emptyDe).toBe('leere Liste');
		expect(r.plain).toBe('1 → 2');
		expect(r.cyc).toContain('↩');
		expect(r.code).toBe('var cx = new Node(1, new Node(2))\n');
		expect(r.emptyCode).toBe('var cx = null\n');
		expect(r.cycCode).toBe('var cx = new Node(1, new Node(2))\ncx.next.next = cx\n');
		expect(r.walked).toBe('1>2');
		expect(r.distinct).toBe(true);
		expect(r.cycleBuilt).toBe(true);
		expect(r.text).toEqual([['""', 'var cx = ""\n', ''], ['"a"', 'var cx = "a"\n', 'a']]);
		expect(r.tree[0]).toEqual(['4(2, 8)', 'var cx = new Node(4)\ncx.left = new Node(2)\ncx.right = new Node(8)\n', 2]);
		expect(r.trie[0]).toEqual(['{"ab", "b"}', 'var cx = new TrieNode()\ncx.children[0] = new TrieNode()\ncx.children[0].children[1] = new TrieNode()\ncx.children[0].children[1].isEnd = true\ncx.children[1] = new TrieNode()\ncx.children[1].isEnd = true\n', true, true, 0, true]);
	});

	test('array and matrix are set on the page', async ({ page }) => {
		await openPage(page, 'exArrayMax.html');
		await runBlock(page, 0);
		const r = await page.evaluate(() => {
			const a = window.dsvCases.inputs({ inputs: { a: { type: 'array', name: 'a', n: 'n', values: [3, 1, 2], max: 3, min: 3 } } }).find(c => c.args.a.data.join() === '3,1,2').args.a;
			a.build();
			return { show: a.show('en'), code: a.code('cx'), cells: [0, 1, 2, 3, 7].map(i => window.a[i]), n: window.n };
		});
		expect(r.show).toBe('a = [3, 1, 2], n = 3');
		expect(r.code).toBe('a[0] = 3\na[1] = 1\na[2] = 2\na[3] = null\na[4] = null\na[5] = null\na[6] = null\na[7] = null\nn = 3\n');   // the whole page array, as build() leaves it
		expect(r.cells).toEqual([3, 1, 2, null, null]);
		expect(r.n).toBe(3);
		await openPage(page, 'exRowSum.html');
		await runBlock(page, 0);
		const m = await page.evaluate(() => {
			const x = window.dsvCases.inputs({ inputs: { g: { type: 'matrix', name: 'g', fills: [[[1, 2], [3, 4]]] } } })[0].args.g;
			x.build();
			return { show: x.show('en'), code: x.code('c'), raw: window.g.raw.slice(0, 2).map(r => r.slice(0, 2)) };
		});
		expect(m.show).toBe('g = [[1, 2], [3, 4]]');
		expect(m.code).toBe('g[0][0] = 1\ng[0][1] = 2\ng[1][0] = 3\ng[1][1] = 4\n');
		expect(m.raw).toEqual([[1, 2], [3, 4]]);
	});

	test('code() runs in the engine and gives the same value as build()', async ({ page }) => {
		await openPage(page, 'exPalindrome.html');
		const code = await page.evaluate(() => {
			const get = (spec, f) => window.dsvCases.inputs({ inputs: { x: spec } }).map(c => c.args.x).find(f);
			return {
				list: get({ type: 'list', values: [1, 2], max: 2, cycle: true }, a => a.data.cycleTo === 1).code('cx'),
				tree: get({ type: 'tree', max: 3 }, a => a.data && a.data.l && a.data.r).code('tx'),
				trie: get({ type: 'trie', words: ['ab', 'b'], max: 2 }, a => a.data.length === 2).code('rx')
			};
		});
		await runCode(page, code.list + code.tree + code.trie);
		expect(await valueOf(page, 'cx.next.next === cx.next')).toBe(true);
		expect(await valueOf(page, 'tx.data + ":" + tx.left.data + ":" + tx.right.data')).toBe('1:2:4');
		expect(await valueOf(page, 'rx.raw[0].raw[1].isEnd && rx.raw[1].isEnd && !rx.raw[0].isEnd')).toBe(true);
		expect(await outputText(page)).not.toMatch(/rror|hata/i);
	});
});

test.describe('counterexamples: search', () => {
	const PAL = { call: 'isPalindrome($s)', inputs: { s: { type: 'text', letters: 'ab', max: 6 } } };
	const REV = { call: 'walk(reverse($l))', inputs: { l: { type: 'list', values: [1, 2], max: 3 } } };
	const DEDUPE = { call: 'walk(dedupe($l))', inputs: { l: { type: 'list', values: [1, 2], max: 4, sorted: true } } };
	const STACK = { call: '$ops', result: '[$r, walk(topNode)]', before: 'topNode = null', inputs: { ops: { type: 'ops', max: 4, values: [1, 2] } } };
	const TRIE = { call: 'search($root, $w)', inputs: { root: { type: 'trie', words: ['ab', 'ba', 'abb', 'bab'], max: 4 }, w: { type: 'text', letters: 'ab', max: 3 } } };

	// opens the page, puts `code` into the student's editor and runs the page's blocks up to it (the search needs the page's own globals)
	async function prepare(page, file, code) {
		const problems = await openPage(page, file);
		await setStudent(page, code === undefined ? solutionOf(file) : code);
		await page.evaluate(() => window.dsvRunBlock(1));
		return problems;
	}
	// the helpers of js/exercise.js are not reachable from outside: the tests pass their own walk
	async function run(page, file, cases, options) {
		return page.evaluate(([c, o, src]) => {
			const walk = h => { const out = []; for (let n = h; n && out.length < 50; n = n.next) out.push(n.data); return out.join('>'); };
			return window.dsvCases.search(c, src, { walk, back: h => walk(h) }, o);
		}, [cases, options, solutionOf(file)]);
	}
	const clean = r => ({ found: r.found, skipped: r.skipped, stopped: r.stopped });

	test('the example solution itself finds nothing, on every kind of page', async ({ page }) => {
		for (const [file, cases] of [['exPalindrome.html', PAL], ['exReverse.html', REV], ['exDedupe.html', DEDUPE], ['exStack.html', STACK]]) {
			const problems = await prepare(page, file);
			const r = await run(page, file, cases);
			expect(clean(r), file).toEqual({ found: null, skipped: 0, stopped: 'done' });
			expect(r.tried).toBe(r.total);
			expect(problems).toEqual([]);
		}
	});

	test('a palindrome check of two pairs fails first on "aaabaa"', async ({ page }) => {
		await prepare(page, 'exPalindrome.html', 'function isPalindrome(s)\n{\n  var n = s.length\n  if(n < 2)\n  {\n    return true\n  }\n  if(s[0] != s[n - 1])\n  {\n    return false\n  }\n  if(s[1] != s[n - 2])\n  {\n    return false\n  }\n  return true\n}\n');
		const r = await run(page, 'exPalindrome.html', PAL);
		expect(r.stopped).toBe('done');
		expect(r.found.call).toBe('isPalindrome("aaabaa")');
		expect(r.found.expected).toBe(false);
		expect(r.found.actual).toBe(true);
		expect(r.found.error).toBeNull();
		expect(r.found.shape).toBe('value');
		expect(r.found.args).toEqual({ s: 'aaabaa' });
		expect(r.found.shown).toEqual({ tr: 'isPalindrome("aaabaa")', en: 'isPalindrome("aaabaa")', de: 'isPalindrome("aaabaa")' });
		expect(r.found.watch).toBe('var cxin_s = "aaabaa"\nvar cxout = isPalindrome(cxin_s)\nprint cxout\n');
	});

	test('reverse that returns head: the first counterexample is the list 1 -> 2', async ({ page }) => {
		await prepare(page, 'exReverse.html', 'function reverse(head)\n{\n  return head\n}\n');
		const r = await run(page, 'exReverse.html', REV);
		expect(r.found.shape).toBe('list');
		expect(r.found.expected).toBe('2>1');
		expect(r.found.actual).toBe('1>2');
		expect(r.found.args).toEqual({ l: { values: [1, 2], cycleTo: null } });
		expect(r.found.shown.en).toBe('reverse(1 → 2)');
		expect(r.found.shown.tr).toBe('reverse(1 → 2)');
		expect(r.found.call).toBe('reverse(new Node(1, new Node(2)))');
		expect(r.found.watch).toBe('var cxin_l = new Node(1, new Node(2))\nvar cxout = reverse(cxin_l)\n');   // walk() was compared: Düğüm prints a node otherwise, so nothing is printed
	});

	test('the watch code runs in the engine', async ({ page }) => {
		await prepare(page, 'exReverse.html', 'function reverse(head)\n{\n  return head\n}\n');
		const r = await run(page, 'exReverse.html', REV);
		await page.evaluate(w => { window.dsvRunBlock(1); return window.dsvRunAnimated(w); }, r.found.watch);
		expect(await valueOf(page, 'walk(cxout)')).toBe('1>2');
	});

	test('dedupe that also advances after a delete fails on 1, 1, 1', async ({ page }) => {
		await prepare(page, 'exDedupe.html', 'function dedupe(head)\n{\n  var p = head\n  while(p != null && p.next != null)\n  {\n    if(p.data == p.next.data)\n    {\n      p.next = p.next.next\n    }\n    p = p.next\n  }\n  return head\n}\n');
		const r = await run(page, 'exDedupe.html', DEDUPE);
		expect(r.found.args.l.values).toEqual([1, 1, 1]);
		expect(r.found.expected).toBe('1');
		expect(r.found.actual).toBe('1>1');
	});

	test('a stack: pops and the final stack are compared, topNode is reset before each side', async ({ page }) => {
		await prepare(page, 'exStack.html', 'function push(v)\n{\n  var node = new Node(v)\n  node.next = topNode\n  topNode = node\n}\nfunction pop()\n{\n  return topNode.data\n}\n');
		const r = await run(page, 'exStack.html', STACK);
		expect(r.found.args.ops).toEqual([['push', 1], ['pop']]);
		expect(r.found.expected).toEqual([[1], '']);
		expect(r.found.actual).toEqual([[1], '1']);
		expect(r.found.shape).toBe('array');
		expect(r.found.shown.en).toBe('push(1), pop()');
		expect(r.found.watch).toBe('topNode = null\npush(1)\nprint pop()\n');
	});

	test('an endless loop is reported with the engine message, fast', async ({ page }) => {
		await prepare(page, 'exReverse.html', 'function reverse(head)\n{\n  while(true)\n  {\n  }\n}\n');
		const t0 = Date.now();
		const r = await run(page, 'exReverse.html', REV);
		expect(Date.now() - t0).toBeLessThan(3000);
		expect(r.found.error).toMatch(/1000/);
		expect(r.found.actual).toBeNull();
		expect(r.found.args.l.values).toEqual([]);
	});

	test('a student function that destroys its input still gets a fresh list in the next case', async ({ page }) => {
		await prepare(page, 'exReverse.html', 'function reverse(head)\n{\n  var out = null\n  var p = head\n  while(p != null)\n  {\n    var n = p.next\n    out = new Node(p.data, out)\n    p.next = null\n    p = n\n  }\n  return out\n}\n');
		const r = await run(page, 'exReverse.html', REV);
		expect(clean(r)).toEqual({ found: null, skipped: 0, stopped: 'done' });
	});

	test('limits: cases, slices and progress', async ({ page }) => {
		await prepare(page, 'exPalindrome.html');
		const a = await run(page, 'exPalindrome.html', PAL, { cases: 5 });
		expect(a.stopped).toBe('limit');
		expect(a.tried).toBe(5);
		const progress = await page.evaluate(([c, src]) => {
			const calls = [];
			return window.dsvCases.search(c, src, {}, { slice: 1, onProgress: (tried, total) => calls.push([tried, total]) }).then(r => ({ calls, r: { tried: r.tried, total: r.total } }));
		}, [PAL, solutionOf('exPalindrome.html')]);
		expect(progress.r.total).toBe(127);
		expect(progress.calls.length).toBeGreaterThan(1);
		expect(new Set(progress.calls.map(c => c[1]))).toEqual(new Set([127]));
		for (let i = 1; i < progress.calls.length; i++) expect(progress.calls[i][0]).toBeGreaterThan(progress.calls[i - 1][0]);
		const slow = await run(page, 'exPalindrome.html', PAL, { slice: 1, delay: 30, ms: 60 });
		expect(slow.stopped).toBe('time');
		expect(slow.tried).toBeLessThan(127);
	});

	test('running a block while a search is pending ends it with "reset"', async ({ page }) => {
		await prepare(page, 'exPalindrome.html');
		const r = await page.evaluate(src => {
			const p = window.dsvCases.search({ call: 'isPalindrome($s)', inputs: { s: { type: 'text', letters: 'ab', max: 6 } } }, src, {}, { slice: 1, delay: 5 });
			window.dsvRunBlock(1);
			return p;
		}, solutionOf('exPalindrome.html'));
		expect(r.stopped).toBe('reset');
		expect(r.found).toBeNull();
	});

	test('the same search twice gives the same counterexample and leaves the program as it was', async ({ page }) => {
		await prepare(page, 'exReverse.html', 'function reverse(head)\n{\n  return head\n}\n');
		const before = await page.evaluate(() => JSON.stringify(window.dsvState()));
		const a = await run(page, 'exReverse.html', REV);
		const b = await run(page, 'exReverse.html', REV);
		expect(a.found.call).toBe(b.found.call);
		expect(await page.evaluate(() => JSON.stringify(window.dsvState()))).toBe(before);
		expect(await page.evaluate(() => Object.keys(window).filter(k => /^[a-z]+_/.test(k)))).toEqual([]);
	});

	test('more than sixty trie nodes over all cases still work (every case is its own scratch region)', async ({ page }) => {
		await prepare(page, 'exTrieSearch.html');
		const r = await run(page, 'exTrieSearch.html', TRIE);
		expect(r.total).toBeGreaterThan(100);
		expect(clean(r)).toEqual({ found: null, skipped: 0, stopped: 'done' });
	});

	test('a reference error skips the case', async ({ page }) => {
		await prepare(page, 'exPalindrome.html');
		const r = await page.evaluate(src => window.dsvCases.search({ call: 'isPalindrome($s)', inputs: { s: { type: 'text', letters: 'ab', max: 2 } } }, src.replace('left < right', 'left < right && s[left].nothing.x'), {}), solutionOf('exPalindrome.html'));
		expect(r.skipped).toBeGreaterThan(0);
		expect(r.found).toBeNull();
	});

	test('a cyclic input is named in found.call with the arrow notation', async ({ page }) => {
		const CYC = { call: 'hasCycle($l)', inputs: { l: { type: 'list', values: [1], max: 3, cycle: true } } };
		await prepare(page, 'exHasCycle.html', 'function hasCycle(head)\n{\n  return false\n}\n');
		let r = await run(page, 'exHasCycle.html', CYC);
		expect(r.found.call).toBe('hasCycle(1 ↩ 1)');
		expect(r.found.shown.en).toBe('hasCycle(1 ↩ node 1)');
		await prepare(page, 'exHasCycle.html', 'function hasCycle(head)\n{\n  return head != null && head.next == head\n}\n');
		r = await run(page, 'exHasCycle.html', CYC);
		expect(r.found.call).toBe('hasCycle(1 → 1 ↩ 1)');
		expect(r.found.args.l).toEqual({ values: [1, 1], cycleTo: 0 });
	});

	test('found.error never shows the search\'s internal names', async ({ page }) => {
		await prepare(page, 'exReverse.html', 'function reverse(head)\n{\n  return head.next.next\n}\n');
		let r = await run(page, 'exReverse.html', REV);
		expect(r.found.error).toBeTruthy();
		expect(r.found.error).not.toMatch(/__|[a-z]{6}_/);
		await prepare(page, 'exReverse.html', 'var q = 1\n');
		r = await run(page, 'exReverse.html', REV);
		expect(r.found.error).toBeTruthy();
		expect(r.found.error).not.toMatch(/__|[a-z]{6}_/);
	});
});

test.describe('counterexamples: check', () => {
	const PAL = { call: 'isPalindrome($s)', inputs: { s: { type: 'text', letters: 'ab', max: 6 } } };
	const REV = { call: 'walk(reverse($l))', inputs: { l: { type: 'list', values: [1, 2], max: 3 } } };
	const TRIE = { call: 'search($root, $w)', inputs: { root: { type: 'trie', words: ['ab', 'ba', 'abb', 'bab'], max: 4 }, w: { type: 'text', letters: 'ab', max: 3 } } };
	const MID = { call: 'middle($l)', inputs: { l: { type: 'list', values: [1], max: 3 } } };
	const TWO_PAIRS = 'function isPalindrome(s)\n{\n  var n = s.length\n  if(n < 2)\n  {\n    return true\n  }\n  if(s[0] != s[n - 1])\n  {\n    return false\n  }\n  if(s[1] != s[n - 2])\n  {\n    return false\n  }\n  return true\n}\n';
	const lastRun = page => page.evaluate(() => window.dsvCasesLast);

	// the tests put their own `cases` into the page's JSON (the pages carry theirs now)
	async function withCases(page, file, cases) {
		await page.route('**/' + file, async route => {
			const res = await route.fetch();
			const body = (await res.text()).replace(/(<script type="application\/json" id="exercise">\n)([\s\S]*?)(\n<\/script>)/, (m, a, json, c) => a + JSON.stringify({ ...JSON.parse(json), cases }) + c);   // the test's cases replace the page's own
			await route.fulfill({ response: res, body });
		});
	}
	async function open(page, file, cases, settings) {
		await withCases(page, file, cases);
		return openPage(page, file, settings);
	}

	test('a solution that passes every fixed test still fails on the counterexample, shown first', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, TWO_PAIRS);
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		const first = page.locator('.ex-result li').first();
		await expect(first).toContainText('Karşı örnek: isPalindrome("aaabaa") — beklenen false, senin sonucun true');
		expect(await first.evaluate(e => e.textContent.startsWith('Karşı örnek: isPalindrome("aaabaa") — beklenen false, senin sonucun true'))).toBe(true);
		await expect(page.locator('.ex-result li')).toHaveCount(1);
		await expect(first.locator('.ex-compare')).toHaveCount(1);
		expect((await progress(page))['exPalindrome.html']).toEqual({ done: false, attempts: 1 });
		await expect(page.locator('.ex-status')).toHaveText('');
		const run = await lastRun(page);
		expect(run).toMatchObject({ stopped: 'done', skipped: 0 });
		expect(run.found.call).toBe('isPalindrome("aaabaa")');
		await expect(page.locator('.ex-history > summary')).toHaveText('Önceki denemelerim (1)');
		await page.locator('.ex-history > summary').click();
		await expect(page.locator('.ex-hist-item summary .ex-hist-issue').first()).toHaveText('Karşı örnek: isPalindrome("aaabaa")');
		const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('dsv-attempts'))['exPalindrome.html'][0]);
		expect(stored.kind).toBe('fail');
		expect(stored.results[0]).toMatchObject({ counter: true, i: -1, label: 'isPalindrome("aaabaa")', expected: false, actual: true });
		expect(stored.results[0].shown.en).toBe('isPalindrome("aaabaa")');
		expect(JSON.stringify(stored)).not.toMatch(/build|load\b|d1/);
		expect(problems).toEqual([]);
	});

	test('fixed failures come after the counterexample', async ({ page }) => {
		const problems = await open(page, 'exReverse.html', REV);
		await check(page);                                                  // the starter
		const rows = page.locator('.ex-result li');
		await expect(rows.first()).toContainText('Karşı örnek: reverse(1 → 2)');
		expect(await rows.count()).toBeGreaterThan(1);
		await expect(rows.nth(1)).toContainText('beklenen "4>3>2>1"');
		expect(problems).toEqual([]);
	});

	test('in English the row and the history say Counterexample', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL, { lang: 'en' });
		await setStudent(page, TWO_PAIRS);
		await check(page);
		await expect(page.locator('.ex-result li').first()).toContainText('Counterexample: isPalindrome("aaabaa") — expected false, your result true');
		await page.locator('.ex-history > summary').click();
		await expect(page.locator('.ex-hist-issue').first()).toHaveText('Counterexample: isPalindrome("aaabaa")');
		expect(problems).toEqual([]);
	});

	test('a block without the function: fixed failures and a counterexample row with the explained error', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, 'var z = 1\n');
		await check(page);
		const first = page.locator('.ex-result li').first();
		await expect(first).toContainText('Karşı örnek: isPalindrome("');
		await expect(first).toContainText('kodun bu girdide hata verdi');
		await expect(first).toContainText('isPalindrome');
		await expect(first.locator('.ex-compare')).toHaveCount(0);
		expect(await page.locator('.ex-result li').count()).toBeGreaterThan(1);
		expect((await progress(page))['exPalindrome.html'].attempts).toBe(1);
		expect(problems).toEqual([]);
	});

	test('a student function or variable named like a helper still gets a normal result', async ({ page }) => {
		const problems = await open(page, 'exReverse.html', REV);
		const base = solutionOf('exReverse.html');
		for (const extra of ['function walk(h)\n{\n  return 5\n}\n', 'var sequences = 1\nvar inputs = 2\nvar prefix = 3\nvar __a = 4\n']) {
			await page.evaluate(() => { window.dsvCasesLast = 'old'; });
			await setStudent(page, base + extra);
			await check(page);
			await expect(page.locator('.ex-result')).toBeVisible();
			await expect.poll(() => lastRun(page).then(r => r !== 'old' && r && r.stopped)).toBe('done');
			await expect(page.locator('.ex-check')).toBeEnabled();
			expect((await lastRun(page)).found).toBeNull();
		}
		expect(problems).toEqual([]);
	});

	test('two checks in a row work (the trie page: the second does not run out of nodes)', async ({ page }) => {
		const problems = await open(page, 'exTrieSearch.html', TRIE);
		await setStudent(page, solutionOf('exTrieSearch.html'));
		await check(page);
		await expect(page.locator('.ex-result.ok')).toBeVisible();
		await page.evaluate(() => { window.dsvCasesLast = 'old'; });
		await check(page);
		await expect.poll(() => lastRun(page).then(r => r !== 'old' && r && r.stopped)).toBe('done');
		await expect(page.locator('.ex-result.ok')).toHaveText('Doğru! Alıştırma tamam.');
		expect(problems).toEqual([]);
	});

	test('the example solution is correct and the search finds nothing', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, solutionOf('exPalindrome.html'));
		await check(page);
		await expect(page.locator('.ex-result.ok')).toHaveText('Doğru! Alıştırma tamam.');
		expect(await lastRun(page)).toMatchObject({ found: null, stopped: 'done' });
		expect((await progress(page))['exPalindrome.html']).toEqual({ done: true, attempts: 1 });
		expect(problems).toEqual([]);
	});

	test('a search that stopped at its limit does not claim more than the fixed tests', async ({ page }) => {
		await page.addInitScript(() => { window.dsvCasesOptions = { cases: 10 }; });
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, TWO_PAIRS);
		await check(page);
		await expect(page.locator('.ex-result.ok')).toHaveText('Doğru! Alıştırma tamam.');
		expect(await lastRun(page)).toMatchObject({ found: null, stopped: 'limit', tried: 10 });
		expect(problems).toEqual([]);
	});

	test('a failing hidden test skips the search', async ({ page }) => {
		await page.route('**/exMiddle.html', async route => {      // the hidden test itself fails
			const res = await route.fetch();
			const body = (await res.text()).replace('\n "test":', '\n "cases": ' + JSON.stringify(MID) + ', "test": "var q = nothing\\n", "oldTest":');
			await route.fulfill({ response: res, body });
		});
		const problems = await openPage(page, 'exMiddle.html');
		await setStudent(page, solutionOf('exMiddle.html'));
		await check(page);
		await expect(page.locator('.ex-result.bad')).toContainText('Kontrol çalışırken kodun bir hata verdi');
		await expect(page.locator('.ex-result')).not.toContainText('Karşı örnek');
		expect(await lastRun(page)).toBeNull();
		expect(problems).toEqual([]);
	});

	test('a page without cases behaves as before', async ({ page }) => {
		const problems = await openPage(page, 'exPascal.html');
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		expect(await lastRun(page)).toBeNull();
		expect(problems).toEqual([]);
	});

	test('while the search runs the loading screen counts, nothing can be clicked, and it goes with the result', async ({ page }) => {
		await page.addInitScript(() => { window.dsvCasesOptions = { slice: 1, delay: 50, cases: 60 }; });
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, solutionOf('exPalindrome.html'));
		await check(page);
		const screen = page.locator('.ex-searching');
		await expect(screen).toBeVisible();
		await expect(screen).toHaveAttribute('role', 'status');
		await expect(screen).toHaveAttribute('aria-busy', 'true');
		await expect(screen).toContainText('Karşı örnek aranıyor… ');
		await expect(screen.locator('progress')).toHaveCount(1);
		const tried = () => screen.textContent().then(t => Number(/… (\d+) \//.exec(t)[1])).catch(() => -1);
		const a = await tried();
		await expect.poll(tried).toBeGreaterThan(a);
		await expect(page.locator('.ex-check')).toBeDisabled();
		await expect(page.locator('button.dsv-run').nth(1).click({ trial: true, timeout: 500 })).rejects.toThrow();   // the screen swallows it
		await page.evaluate(() => document.querySelectorAll('button.dsv-run')[1].click());                              // even a click that gets through starts nothing
		await expect(page.locator('.ex-result.ok')).toBeVisible();
		await expect(screen).toHaveCount(0);
		await expect(page.locator('.ex-check')).toBeEnabled();
		expect((await progress(page))['exPalindrome.html']).toEqual({ done: true, attempts: 1 });
		expect(await lastRun(page)).toMatchObject({ stopped: 'limit', tried: 60 });
		expect(problems).toEqual([]);
	});

	test('a search shorter than 300 ms never shows the loading screen', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, solutionOf('exPalindrome.html'));
		await page.evaluate(() => {
			window.__seen = 0;
			new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && (n.matches('.ex-searching') || n.querySelector('.ex-searching'))) window.__seen++; })))
				.observe(document.body, { childList: true, subtree: true });
		});
		await check(page);
		await expect(page.locator('.ex-result.ok')).toBeVisible();
		expect((await lastRun(page)).ms).toBeLessThan(300);
		expect(await page.evaluate(() => window.__seen)).toBe(0);
		expect(problems).toEqual([]);
	});

	test('a search ended by a program reset shows nothing and counts nothing', async ({ page }) => {
		await page.addInitScript(() => { window.dsvCasesOptions = { slice: 1, delay: 30 }; });
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, solutionOf('exPalindrome.html'));
		await check(page);
		await expect(page.locator('.ex-searching')).toBeVisible();
		await page.evaluate(() => window.dsvRunBlock(1));                    // the program is reset behind the search's back
		await expect.poll(() => lastRun(page).then(r => r && r.stopped)).toBe('reset');
		await expect(page.locator('.ex-searching')).toHaveCount(0);
		await expect(page.locator('.ex-check')).toBeEnabled();
		await expect(page.locator('.ex-result')).toBeHidden();
		expect((await progress(page))['exPalindrome.html']).toBeUndefined();
		expect(problems).toEqual([]);
	});
});

test.describe('counterexamples: watch', () => {
	const PAL = { call: 'isPalindrome($s)', inputs: { s: { type: 'text', letters: 'ab', max: 6 } } };
	const REV = { call: 'walk(reverse($l))', inputs: { l: { type: 'list', values: [1, 2], max: 3 } } };
	const STACK = { call: '$ops', result: '[$r, walk(topNode)]', before: 'topNode = null', inputs: { ops: { type: 'ops', max: 4, values: [1, 2] } } };
	const TWO_PAIRS = 'function isPalindrome(s)\n{\n  var n = s.length\n  if(n < 2)\n  {\n    return true\n  }\n  if(s[0] != s[n - 1])\n  {\n    return false\n  }\n  if(s[1] != s[n - 2])\n  {\n    return false\n  }\n  return true\n}\n';
	const TWO_PAIRS_CPP = 'bool isPalindrome(string s)\n{\n  int n = s.length();\n  if(n < 2)\n  {\n    return true;\n  }\n  if(s[0] != s[n - 1])\n  {\n    return false;\n  }\n  if(s[1] != s[n - 2])\n  {\n    return false;\n  }\n  return true;\n}\n';
	const studentCode = page => page.evaluate(() => document.querySelectorAll('.CodeMirror')[1].CodeMirror.getValue());
	const steps = page => page.evaluate(() => Number(/\/ (\d+)/.exec(document.querySelector('.dsv-counter').textContent)[1]));

	async function open(page, file, cases, settings) {
		await page.route('**/' + file, async route => {
			const res = await route.fetch();
			const body = (await res.text()).replace(/(<script type="application\/json" id="exercise">\n)([\s\S]*?)(\n<\/script>)/, (m, a, json, c) => a + JSON.stringify({ ...JSON.parse(json), cases }) + c);   // the test's cases replace the page's own
			await route.fulfill({ response: res, body });
		});
		return openPage(page, file, settings);
	}
	// the texts of the drawing at any step, found by stepping back from the end
	const textsSeen = async page => {
		const seen = new Set();
		const back = page.locator('.dsv-player button[title="Geri adım"]');
		for (;;) {
			(await page.evaluate(() => window.dsvState().texts)).forEach(x => seen.add(JSON.stringify(x)));
			if (!await back.isEnabled()) break;
			await back.click();
		}
		return [...seen].join('|');
	};

	test('the button is in the counterexample row, plays the case after the block and prints the wrong answer', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, TWO_PAIRS);
		await check(page);
		const button = page.locator('.ex-result li').first().locator('button.ex-watch');
		await expect(button).toBeVisible();
		await expect(button).toHaveText('Bu girdide izle');
		expect(await button.getAttribute('type')).toBe('button');
		await page.evaluate(() => window.dsvRunBlock(1));
		await skipToEnd(page);
		const own = await steps(page);
		await button.click();
		expect(await steps(page)).toBeGreaterThan(own);
		await skipToEnd(page);
		expect((await outputText(page)).trim().split('\n').pop()).toBe('true');
		expect(await textsSeen(page)).toContain('aaabaa');
		expect(await studentCode(page)).toBe(TWO_PAIRS);
		expect(problems).toEqual([]);
	});

	test('the block is not replayed slowly: the player stands at the end of the block and plays the case', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, TWO_PAIRS);
		await check(page);
		await page.locator('button.ex-watch').click();
		const cursor = await page.evaluate(() => Number(/(\d+) \//.exec(document.querySelector('.dsv-counter').textContent)[1]));
		const total = await steps(page);
		const own = await page.evaluate(() => { window.dsvRunBlock(1); return Number(/\/ (\d+)/.exec(document.querySelector('.dsv-counter').textContent)[1]); });
		expect(cursor).toBeGreaterThanOrEqual(own);   // the block's own steps are behind the cursor
		expect(total).toBeGreaterThan(own);
		expect(problems).toEqual([]);
	});

	test('a pressed key on the button works too, and the history items have no such button', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, TWO_PAIRS);
		await check(page);
		await check(page);
		await page.locator('.ex-history > summary').click();
		await page.locator('.ex-hist-item summary').first().click();
		await expect(page.locator('.ex-history .ex-watch')).toHaveCount(0);
		await page.locator('button.ex-watch').focus();
		await page.keyboard.press('Enter');
		await skipToEnd(page);
		expect((await outputText(page)).trim().split('\n').pop()).toBe('true');
		expect(problems).toEqual([]);
	});

	test('a new check removes the button when nothing is found', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, TWO_PAIRS);
		await check(page);
		await expect(page.locator('button.ex-watch')).toHaveCount(1);
		await setStudent(page, solutionOf('exPalindrome.html'));
		await check(page);
		await expect(page.locator('.ex-result.ok')).toBeVisible();
		await expect(page.locator('button.ex-watch')).toHaveCount(0);
		expect(problems).toEqual([]);
	});

	test('the watch does not overwrite the student variables', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, TWO_PAIRS + 'var s = 7\nvar answer = 8\nvar l = 9\n');
		await check(page);
		await page.locator('button.ex-watch').click();
		await skipToEnd(page);
		expect(await valueOf(page, 's')).toBe(7);
		expect(await valueOf(page, 'answer')).toBe(8);
		expect(await valueOf(page, 'l')).toBe(9);
		expect(problems).toEqual([]);
	});

	test('in C++ code the watch still runs', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL, { codeLang: 'cpp' });
		await setStudent(page, TWO_PAIRS_CPP);
		await check(page);
		await expect(page.locator('.ex-result li').first()).toContainText('isPalindrome("aaabaa")');
		await page.locator('button.ex-watch').click();
		await skipToEnd(page);
		expect((await outputText(page)).trim().split('\n').pop()).toBe('true');
		expect(await textsSeen(page)).toContain('aaabaa');
		expect(problems).toEqual([]);
	});

	test('a list exercise draws the input list', async ({ page }) => {
		const problems = await open(page, 'exReverse.html', REV);
		await check(page);
		await page.locator('button.ex-watch').click();
		await skipToEnd(page);
		const nodes = await page.evaluate(() => window.dsvState().nodes);
		expect(nodes).toEqual(expect.arrayContaining([1, 2]));
		expect(problems).toEqual([]);
	});

	test('a stack case prints every pop', async ({ page }) => {
		const problems = await open(page, 'exStack.html', STACK);
		await setStudent(page, 'function push(v)\n{\n  var node = new Node(v)\n  node.next = topNode\n  topNode = node\n}\nfunction pop()\n{\n  return topNode.data\n}\n');
		await check(page);
		await page.locator('button.ex-watch').click();
		await skipToEnd(page);
		expect((await outputText(page)).trim().split('\n').pop()).toBe('1');
		expect(problems).toEqual([]);
	});

	test('a student code that fails on the input shows its error in the output panel, without a page error', async ({ page }) => {
		const problems = await open(page, 'exReverse.html', REV);
		await setStudent(page, 'function reverse(head)\n{\n  return head.next.next.next\n}\n');
		await check(page);
		await expect(page.locator('.ex-result li').first()).toContainText('hata verdi');
		await page.locator('button.ex-watch').click();
		await skipToEnd(page);
		expect((await outputText(page)).trim().length).toBeGreaterThan(0);
		expect(await outputText(page)).not.toMatch(/^true$/m);
		expect(problems).toEqual([]);
	});

	test('a click while the search runs does nothing; a second click replays instead of piling up', async ({ page }) => {
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, TWO_PAIRS);
		await check(page);
		const button = page.locator('button.ex-watch');
		await button.click();
		const once = await steps(page);
		await button.click();
		expect(await steps(page)).toBe(once);   // the program starts afresh each time: the same number of steps
		await page.addInitScript(() => { window.dsvCasesOptions = { slice: 1, delay: 30 }; });
		await page.evaluate(() => { window.dsvCasesOptions = { slice: 1, delay: 30 }; });
		await check(page);
		await expect(page.locator('.ex-searching')).toBeVisible();
		await page.evaluate(() => { const b = document.querySelector('button.ex-watch'); if (b) b.click(); });
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		await expect(page.locator('.ex-searching')).toHaveCount(0);
		expect(problems).toEqual([]);
	});

	test('the stored attempt holds the code that was checked, not what the editor has when the search ends', async ({ page }) => {
		await page.addInitScript(() => { window.dsvCasesOptions = { slice: 1, delay: 30 }; });
		const problems = await open(page, 'exPalindrome.html', PAL);
		await setStudent(page, TWO_PAIRS);
		await check(page);
		await expect(page.locator('.ex-searching')).toBeVisible();
		await setStudent(page, '// changed while searching\n');
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('dsv-attempts'))['exPalindrome.html'][0]);
		expect(stored.code).toBe(TWO_PAIRS);
		expect(stored.kind).toBe('fail');
		expect(problems).toEqual([]);
	});
});

test.describe('counterexamples: every exercise', () => {
	const WITH_CASES = FILES.filter(f => !/^ex(Pascal|GridPaths)\.html$/.test(f));
	const lastRun = page => page.evaluate(() => window.dsvCasesLast);
	const SUM_LETTERS = 'function isAnagram(a, b)\n{\n  if(a.length != b.length)\n  {\n    return false\n  }\n  var sa = 0\n  var sb = 0\n  for(var i = 0; i < a.length; i++)\n  {\n    sa = sa + (a[i] - \'a\')\n    sb = sb + (b[i] - \'a\')\n  }\n  return sa == sb\n}\n';
	const TWO_PAIRS = 'function isPalindrome(s)\n{\n  var n = s.length\n  if(n < 2)\n  {\n    return true\n  }\n  if(s[0] != s[n - 1])\n  {\n    return false\n  }\n  if(s[1] != s[n - 2])\n  {\n    return false\n  }\n  return true\n}\n';
	// each mutant passes every fixed expectation of its page (asserted below: no fixed row appears in the result)
	const MUTANTS = {
		'exPalindrome.html': { code: TWO_PAIRS, call: 'isPalindrome("aaabaa")', outcome: 'beklenen false, senin sonucun true' },
		'exAnagram.html': { code: SUM_LETTERS, call: 'isAnagram("ac", "bb")', outcome: 'beklenen false, senin sonucun true' },
		'exLength.html': { code: 'function listLength(head)\n{\n  if(head == null)\n  {\n    return 0\n  }\n  var c = 1\n  var p = head\n  while(p.next != null && p.next.next != null)\n  {\n    c = c + 2\n    p = p.next.next\n  }\n  return c\n}\n', call: 'listLength(1 → 1)', outcome: 'beklenen 2, senin sonucun 1' },
		'exReverse.html': { code: 'function reverse(head)\n{\n  var n = 0\n  var p = head\n  while(p != null)\n  {\n    n++\n    p = p.next\n  }\n  var h = null\n  for(var i = 1; i <= n; i++)\n  {\n    h = new Node(i, h)\n  }\n  return h\n}\n', call: 'reverse(2)', outcome: 'beklenen "2", senin sonucun "1"' },
		'exAppend.html': { code: 'function append(head, v)\n{\n  var node = new Node(v)\n  if(head == null)\n  {\n    return node\n  }\n  if(head.next == null)\n  {\n    head.next = node\n    return head\n  }\n  head.next.next.next = node\n  return head\n}\n', call: 'append(1 → 1, 9)', error: true },
		'exDedupe.html': { code: 'function dedupe(head)\n{\n  var p = head\n  while(p != null && p.next != null)\n  {\n    if(p.data == p.next.data)\n    {\n      p.next = p.next.next\n    }\n    p = p.next\n  }\n  return head\n}\n', call: 'dedupe(1 → 1 → 1)', outcome: 'beklenen "1", senin sonucun "1>1"' },
		'exArrayMax.html': { code: 'function findMax()\n{\n  var m = 0\n  for(var i = 0; i < n; i++)\n  {\n    if(a[i] > m)\n    {\n      m = a[i]\n    }\n  }\n  return m\n}\n', call: 'a = [-2], n = 1; findMax()', outcome: 'beklenen -2, senin sonucun 0' }
	};

	for (const file of WITH_CASES)
		test(`${file}: the example solution finds nothing, quickly and without skipped cases`, async ({ page }) => {
			const problems = await openPage(page, file);
			await setStudent(page, solutionOf(file));
			await check(page);
			await expect(page.locator('.ex-result.ok')).toHaveText('Doğru! Alıştırma tamam.');
			const run = await lastRun(page);
			expect(run.found).toBeNull();
			expect(run.skipped).toBe(0);
			expect(run.tried).toBeGreaterThan(5);
			expect(run.stopped).toBe('done');
			expect(run.ms).toBeLessThan(3000);
			expect(problems).toEqual([]);
		});

	for (const file of WITH_CASES.filter(f => !MUTANTS[f]))
		test(`${file}: the starter code shows a counterexample first`, async ({ page }) => {
			const problems = await openPage(page, file);
			await check(page);
			await expect(page.locator('.ex-result.bad')).toBeVisible();
			await expect(page.locator('.ex-result li').first()).toContainText('Karşı örnek: ');
			expect((await lastRun(page)).found).not.toBeNull();
			expect(problems).toEqual([]);
		});

	for (const [file, m] of Object.entries(MUTANTS))
		test(`${file}: a solution that passes the fixed tests is caught with the smallest counterexample`, async ({ page }) => {
			const problems = await openPage(page, file);
			await setStudent(page, m.code);
			await check(page);
			await expect(page.locator('.ex-result.bad')).toBeVisible();
			const rows = page.locator('.ex-result li');
			await expect(rows).toHaveCount(1);                              // no fixed expectation fails: the mutant passes them all
			const text = await rows.first().textContent();
			expect(text.startsWith('Karşı örnek: ' + m.call + ' — ')).toBe(true);
			if (m.error) expect(text).toContain('kodun bu girdide hata verdi');
			else expect(text).toContain(m.outcome);
			expect((await lastRun(page)).found.shown.tr).toBe(m.call);
			expect(problems).toEqual([]);
		});

	test('the shown call is written the same in C++ code', async ({ page }) => {
		const problems = await openPage(page, 'exPalindrome.html', { codeLang: 'cpp' });
		const code = await page.evaluate(src => window.dsvCode.toCpp([src])[0], TWO_PAIRS);
		await setStudent(page, code);
		await check(page);
		const first = page.locator('.ex-result li').first();
		await expect(first).toContainText('Karşı örnek: isPalindrome("aaabaa") — beklenen false, senin sonucun true');
		await expect(page.locator('.ex-result li')).toHaveCount(1);
		expect(problems).toEqual([]);
	});

	test('the exercises without cases never search', async ({ page }) => {
		for (const file of ['exPascal.html', 'exGridPaths.html']) {
			const problems = await openPage(page, file);
			await check(page);
			await expect(page.locator('.ex-result.bad')).toBeVisible();
			expect(await lastRun(page)).toBeNull();
			expect(problems).toEqual([]);
		}
	});
});

test.describe('counterexamples: arrays, the page state and the watch', () => {
	const lastLine = async page => (await outputText(page)).trim().split('\n').pop();
	const firstRow = page => page.locator('.ex-result li').first().evaluate(li => li.childNodes[0].textContent);   // the row's own text, without its button
	const ARRAY_ROW = /^Karşı örnek: a = \[([^\]]*)\], n = (\d+); (.*?) — beklenen (\S+), senin sonucun (\S+)$/;
	const stackOf = page => page.evaluate(() => { const o = []; for (let p = window.topNode; p && o.length < 20; p = p.next) o.push(p.data); return o; });

	// the row names the cells and n; the watch plays exactly that case and prints the row's "senin sonucun"
	async function watchReproducesRow(page) {
		const text = await firstRow(page);
		const m = ARRAY_ROW.exec(text);
		expect(m, text).not.toBeNull();
		expect(m[1] === '' ? 0 : m[1].split(', ').length).toBe(Number(m[2]));
		await page.locator('.ex-result li').first().locator('button.ex-watch').click();
		await skipToEnd(page);
		expect(await lastLine(page)).toBe(m[5]);
		expect(await valueOf(page, 'n')).toBe(Number(m[2]));
		return m;
	}

	test('exBinarySearch: a search over a.length gets a row with n, and the watch prints its result', async ({ page }) => {
		const problems = await openPage(page, 'exBinarySearch.html');
		await setStudent(page, solutionOf('exBinarySearch.html').replace('var high = n - 1', 'var high = a.length - 1'));
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		const m = await watchReproducesRow(page);
		expect(m[3]).toMatch(/^search\(\d+\)$/);
		expect(problems).toEqual([]);
	});

	test('the array tasks say the function works on the first n cells', () => {
		for (const file of ['exBinarySearch.html', 'exArrayMax.html', 'exBubbleSort.html']) {
			const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
			for (const [lang, words] of [['tr', 'ilk <code>n</code> hücre'], ['en', 'first <code>n</code> cells'], ['de', 'ersten <code>n</code> Zellen']]) {
				const task = new RegExp('<p data-lang="' + lang + '"><strong>(Görev|Task|Aufgabe)\\.</strong>(.*)</p>').exec(html);
				expect(task, file + ' ' + lang).not.toBeNull();
				expect(task[2], file + ' ' + lang).toContain(words);
			}
		}
	});

	test('exArrayMax: a loop over a.length gets a row with n, and the watch prints its result', async ({ page }) => {
		const problems = await openPage(page, 'exArrayMax.html');
		await setStudent(page, solutionOf('exArrayMax.html').replace('i < n', 'i < a.length').replace(/print findMax\(\)\n$/, ''));
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		await watchReproducesRow(page);
		expect(problems).toEqual([]);
	});

	test('exBubbleSort: the watch of a sort that does nothing prints the unsorted cells, and arrays start at one cell', async ({ page }) => {
		const problems = await openPage(page, 'exBubbleSort.html');
		await setStudent(page, 'function sortArray()\n{\n}\n');
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		const text = await firstRow(page);
		expect(text).toBe('Karşı örnek: a = [2, 1], n = 2; sortArray() — beklenen [1,2], senin sonucun [2,1]');
		await page.locator('button.ex-watch').click();
		await skipToEnd(page);
		expect(await lastLine(page)).toBe('[2,1]');
		expect(await outputText(page)).not.toContain('tanımsız');
		const lengths = await page.evaluate(() => window.dsvCases.inputs(JSON.parse(document.getElementById('exercise').textContent).cases).map(c => c.args.a.data.length));
		expect(Math.min(...lengths)).toBe(1);
		expect(problems).toEqual([]);
	});

	test('exBinarySearch: no case has an empty array', async ({ page }) => {
		await openPage(page, 'exBinarySearch.html');
		const lengths = await page.evaluate(() => window.dsvCases.inputs(JSON.parse(document.getElementById('exercise').textContent).cases).map(c => c.args.a.data.length));
		expect(Math.min(...lengths)).toBe(1);
	});

	test('exBinarySearch: after a passed check the page array, n and search(56) are as after the student\'s run', async ({ page }) => {
		const problems = await openPage(page, 'exBinarySearch.html');
		await setStudent(page, solutionOf('exBinarySearch.html'));
		await page.evaluate(() => window.dsvRunBlock(1));
		const own = await page.evaluate(() => ({ a: Array.from(window.a), n: window.n }));
		await check(page);
		await expect(page.locator('.ex-result.ok')).toBeVisible();
		expect(await page.evaluate(() => ({ a: Array.from(window.a), n: window.n }))).toEqual(own);
		await runCode(page, 'print search(56)\n');
		expect(await lastLine(page)).toBe('8');
		expect(problems).toEqual([]);
	});

	test('exRowSum: after a passed check the matrix is as after the student\'s run', async ({ page }) => {
		const problems = await openPage(page, 'exRowSum.html');
		await setStudent(page, solutionOf('exRowSum.html'));
		await page.evaluate(() => window.dsvRunBlock(1));
		const own = await page.evaluate(() => window.g.raw.map(r => r.slice()));
		await check(page);
		await expect(page.locator('.ex-result.ok')).toBeVisible();
		expect(await page.evaluate(() => window.g.raw.map(r => r.slice()))).toEqual(own);
		expect(problems).toEqual([]);
	});

	test('exStack: after a failed check topNode is the student\'s own stack again', async ({ page }) => {
		const problems = await openPage(page, 'exStack.html');
		await setStudent(page, 'function push(v)\n{\n  var node = new Node(v)\n  node.next = topNode\n  topNode = node\n}\nfunction pop()\n{\n  if(topNode == null)\n  {\n    return null\n  }\n  return topNode.data\n}\npush(10)\npush(20)\nprint pop()\n');
		await page.evaluate(() => window.dsvRunBlock(1));
		const own = await stackOf(page);
		expect(own).toEqual([20, 10]);
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		await expect(page.locator('.ex-result li').first()).toContainText('Karşı örnek: ');
		expect(await stackOf(page)).toEqual(own);
		expect(problems).toEqual([]);
	});

	test('exStack: a missing push is named in the row, not an internal name', async ({ page }) => {
		const problems = await openPage(page, 'exStack.html');
		await setStudent(page, 'function pop()\n{\n  return null\n}\n');
		await check(page);
		await expect(page.locator('.ex-result.bad')).toBeVisible();
		const text = await firstRow(page);
		expect(text).toMatch(/^Karşı örnek: /);
		expect(text).toContain('push');
		expect(text).not.toMatch(/\bfn\b/);
		expect(problems).toEqual([]);
	});

	test('a search that fails itself writes a warning with the reason, and the check still ends', async ({ page }) => {
		await page.addInitScript(() => { window.dsvCasesOptions = { onProgress: () => { throw new Error('probe failure'); } }; });
		const warnings = [];
		page.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()); });
		const problems = await openPage(page, 'exPalindrome.html');
		await setStudent(page, solutionOf('exPalindrome.html'));
		await check(page);
		await expect(page.locator('.ex-result.ok')).toBeVisible();
		expect(await page.evaluate(() => window.dsvCasesLast.stopped)).toBe('error');
		expect(warnings.some(w => w.includes('probe failure'))).toBe(true);
		expect(problems).toEqual([]);
	});

	test('on a short window the loading screen stays under the whole top bar and still covers the editor', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 480 });
		await page.addInitScript(() => { window.dsvCasesOptions = { slice: 1, delay: 50 }; });
		const problems = await openPage(page, 'exPalindrome.html');
		await setStudent(page, solutionOf('exPalindrome.html'));
		await page.evaluate(() => document.querySelector('.ex-check').click());
		await expect(page.locator('.ex-searching')).toBeAttached();
		await page.evaluate(() => { const c = document.querySelector('.ex-searching').parentNode; window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 20); });   // the code card's top passes under the top bar
		await page.waitForTimeout(100);
		const g = await page.evaluate(() => {
			const top = document.querySelector('.topbar').getBoundingClientRect(), card = document.querySelector('.ex-searching').parentNode.getBoundingClientRect();
			const missed = [];
			for (let i = 0; i < 32; i++) {
				const x = top.left + (i + 0.5) * top.width / 32, y = top.top + top.height / 2, hit = document.elementFromPoint(x, y);
				if (!(hit && hit.closest('.topbar'))) missed.push([Math.round(x), hit && hit.className]);
			}
			const editor = document.querySelector('.ex-searching').parentNode.querySelector('.CodeMirror').getBoundingClientRect();
			const ey = Math.max(editor.top, top.bottom) + 10, onEditor = document.elementFromPoint(editor.left + editor.width / 2, ey);
			const viz = document.querySelector('.card.viz').getBoundingClientRect(), onViz = document.elementFromPoint(viz.left + viz.width / 2, viz.top + 20);
			return { cardTop: card.top, missed, editorCovered: !!(onEditor && onEditor.closest('.ex-searching')), vizCovered: !!(onViz && onViz.closest('.ex-searching-veil')) };
		});
		expect(g.cardTop).toBeLessThan(56);
		expect(g.missed).toEqual([]);
		expect(g.editorCovered).toBe(true);
		expect(g.vizCovered).toBe(true);
		await expect(page.locator('.ex-result.ok')).toBeVisible({ timeout: 20000 });
		expect(problems).toEqual([]);
	});

	for (const [w, h] of [[1280, 900], [390, 844]])
		test(`the loading screen covers the code card and the drawing card, not the top bar (${w} px)`, async ({ page }) => {
			await page.setViewportSize({ width: w, height: h });
			await page.addInitScript(() => { window.dsvCasesOptions = { slice: 1, delay: 50 }; });
			const problems = await openPage(page, 'exPalindrome.html');
			await setStudent(page, solutionOf('exPalindrome.html'));
			await page.evaluate(() => document.querySelector('.ex-check').click());
			await expect(page.locator('.ex-searching-veil')).toBeAttached();
			await page.evaluate(() => window.scrollTo(0, 400));
			await page.waitForTimeout(100);
			const g = await page.evaluate(() => {
				const box = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
				const screen = document.querySelector('.ex-searching'), viz = document.querySelector('.card.viz'), top = document.querySelector('.topbar').getBoundingClientRect();
				const v = viz.getBoundingClientRect(), hit = document.elementFromPoint(v.left + v.width / 2, top.top + top.height / 2);
				return { veil: box(document.querySelector('.ex-searching-veil')), viz: box(viz), screen: box(screen), code: box(screen.parentNode),
				         isCode: screen.parentNode.matches('.code-card'), topbarHit: !!(hit && hit.closest('.topbar')) };
			});
			const covers = (a, b) => a.forEach((x, i) => expect(Math.abs(x - b[i]), JSON.stringify([a, b])).toBeLessThanOrEqual(2));   // up to the card's border
			covers(g.veil, g.viz);
			expect(g.isCode).toBe(true);
			covers(g.screen, g.code);
			expect(g.topbarHit).toBe(true);
			await expect(page.locator('.ex-result.ok')).toBeVisible({ timeout: 20000 });
			await expect(page.locator('.ex-searching-veil')).toHaveCount(0);
			expect(problems).toEqual([]);
		});
});
