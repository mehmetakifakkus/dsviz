/*
 * Exercise pages: the student writes code in one block and presses "Kontrol et" (Check).
 *
 * The page holds the machine part as <script type="application/json" id="exercise">:
 *   {"block": 2,                    1-based number of the student's block
 *    "test": "<Düğüm>",             hidden code that runs after the student's block (builds data, calls functions)
 *    "expect": [[expression, expectedJSON, labelTr, labelEn, labelDe], ...],
 *    "cases": {...}}                optional: the counterexample search, {call, inputs, result?, before?} (js/exercise-cases.js)
 * the example solution as <script type="text/plain" id="ex-solution"> (Düğüm) and the hints as
 * <ol class="ex-hints" data-lang="tr|en|de"><li>...</li></ol>.
 * An expression is JavaScript over the program's variables; walk(h), back(h) and output() are helpers.
 * "cases": call is the call to compare, e.g. "isPalindrome($s)"; each $name in it is the input of that name from
 * `inputs` ({name: generator spec}, see js/exercise-cases.js). result (default: the call) is the expression whose
 * value is compared, where $r is the call's value (so no input is named r), e.g. "walk($r)". before is Düğüm that
 * resets the page's own variables before every case, e.g. "topNode = null".
 *
 * Checking: the student's block runs the normal way (animated, errors in the output panel); then the test and
 * the expressions run quietly (see dsvRunQuiet / dsvEvalQuiet in js/linkedlist.js), so the student's drawing
 * stays as it was. Unless the hidden test code itself fails (and when the page has "cases"), the check also searches
 * small inputs for one where the solution and the example solution differ, whether or not the expressions passed:
 * that counterexample is shown and kept first (a result {counter: true, i: -1, label: call, shown: {tr, en, de}, ...}).
 * The page's variables that the hidden test and the search overwrite (see dsvCases.keep) get back what the student's
 * run left in them. What the student did is kept in localStorage 'dsv-exercises': {file: {done, attempts}}.
 */
(function(){
	var KEY = 'dsv-exercises';

	function start(){
		var spec, lesson = document.querySelector('main.lesson'), node = document.getElementById('exercise');
		if(!lesson || !node || !window.dsv)
			return;
		try { spec = JSON.parse(node.textContent); } catch(e) { return; }
		var t = window.dsv.t, file = decodeURIComponent(location.pathname.split('/').pop()) || 'index.html';
		var langIndex = {tr: 2, en: 3, de: 4}[window.dsv.settings.lang] || 2;
		var card = document.querySelectorAll('.code-card')[(spec.block || 1) - 1];
		if(!card || !window.dsvRunBlock)
			return;

		function read(){
			try { var all = JSON.parse(localStorage.getItem(KEY) || '{}'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; }
			catch(e) { return {}; }
		}
		// what the student did: loaded from the browser's storage once, kept here, written back after every check
		// (a browser that will not store anything still gets its hints and solution)
		var record = (function(){ var r = read()[file]; return r && typeof r === 'object' ? {done: r.done === true, attempts: Number(r.attempts) || 0} : {done: false, attempts: 0}; })();
		function mine(){ return {done: record.done, attempts: record.attempts}; }
		function save(rec){
			record = {done: rec.done, attempts: rec.attempts};
			var all = read();
			all[file] = record;
			try { localStorage.setItem(KEY, JSON.stringify(all)); } catch(e) {}
		}

		function mk(tag, cls, text){
			var e = document.createElement(tag);
			if(cls) e.className = cls;
			if(text !== undefined) e.textContent = text;
			return e;
		}
		var panel = mk('div', 'exercise-panel');
		var bar = mk('div', 'ex-bar');
		var check = mk('button', 'ex-check', t('exCheck'));
		check.type = 'button';
		var status = mk('span', 'ex-status'), attemptsText = mk('span', 'ex-attempts');
		bar.appendChild(check); bar.appendChild(status); bar.appendChild(attemptsText);
		var result = mk('div', 'ex-result');
		result.setAttribute('role', 'status');
		result.setAttribute('aria-live', 'polite');
		result.hidden = true;
		var actions = mk('div', 'ex-actions');
		var hintBtn = mk('button', 'ex-hint-btn'), solutionBtn = mk('button', 'ex-solution-btn', t('exSolution'));
		hintBtn.type = solutionBtn.type = 'button';
		var hintNote = mk('span', 'ex-hint-note', t('exHintLocked'));
		actions.appendChild(hintBtn); actions.appendChild(hintNote); actions.appendChild(solutionBtn);
		var hintList = mk('ol', 'ex-hint-list');
		var solution = mk('details', 'ex-solution');
		solution.hidden = true;
		solution.appendChild(mk('summary', '', t('exSolutionTitle')));
		var solutionCode = mk('pre');
		solution.appendChild(solutionCode);
		[bar, result, actions, hintList, solution].forEach(function(e){ panel.appendChild(e); });
		var slot = document.querySelector('.exercise-slot'); // made by layout.js: a part of lesson mode with the block
		if(slot) slot.appendChild(panel);
		else card.parentNode.insertBefore(panel, card.nextSibling);   // under the card: its buttons are placed over the card's bottom edge

		var hints = [].map.call(document.querySelectorAll('.ex-hints li'), function(li){ return li.textContent; });
		var shown = 0;

		function refresh(){
			var rec = mine();
			status.textContent = rec.done ? t('exDone') : '';
			attemptsText.textContent = rec.attempts ? (rec.attempts === 1 ? t('exAttemptOne') : t('exAttempts', {n: rec.attempts})) : '';
			var unlocked = Math.min(hints.length, rec.done ? hints.length : rec.attempts);
			hintBtn.hidden = hints.length === 0;
			hintBtn.textContent = t('exHint', {i: Math.min(shown + 1, hints.length), n: hints.length});
			hintBtn.disabled = shown >= unlocked;
			hintNote.hidden = !(hintBtn.disabled && shown < hints.length);   // say why the button waits (a tooltip does not reach touch or screen readers)
			solutionBtn.hidden = !(rec.attempts >= 2 || rec.done) || !solutionText();
		}

		function solutionText(){
			var src = document.getElementById('ex-solution');
			if(!src) return '';
			var code = src.textContent.replace(/^\n/, '');
			var lang = window.dsvCode && window.dsvCode.langs && window.dsvCode.langs[window.dsvCodeLang];
			try { return lang ? lang.to([code])[0] : code; } catch(e) { return code; }
		}

		hintBtn.addEventListener('click', function(){
			if(shown < hints.length){
				hintList.appendChild(mk('li', '', hints[shown]));
				shown++;
			}
			refresh();
		});
		solutionBtn.addEventListener('click', function(){
			solutionCode.textContent = solutionText();
			solution.hidden = false;
			solution.open = true;
		});

		var sawNonList = false, nonListValue; // walk() was given something that is not a list: the drawing shows that value
		function walk(h, field){
			if(h !== null && h !== undefined && typeof h !== 'object'){ sawNonList = true; nonListValue = h; return String(h); }   // a number, a string, true...: not a list, say what it is
			var out = [];
			for(var n = h; n && out.length < 50; n = n[field || 'next']) out.push(n.data);
			return out.join('>');
		}
		function back(h){ return walk(h, 'prev'); }
		// a value as JSON data for the drawing and the history: something that is not JSON (a function, a node with
		// a cycle) or very large comes back as its text
		function asData(v){
			var p = plain(v);
			if(p === undefined) return String(v);
			if(p.length > 2000) return p.slice(0, 2000) + '…';
			try { return JSON.parse(p); } catch(e) { return p; }
		}
		function plain(v){
			try { return JSON.stringify(v === undefined ? null : v, function(k, x){ return x === undefined ? null : x; }); }
			catch(e) { return String(v); }
		}
		function show(ok, text, lines){
			result.hidden = false;
			result.className = 'ex-result ' + (ok ? 'ok' : 'bad');
			result.textContent = text;
			if(lines && lines.length){
				var ul = mk('ul');
				lines.forEach(function(l){
					var li = mk('li', '', typeof l === 'string' ? l : l.text);
					if(l.watch) li.appendChild(watchButton(l.watch));
					var drawing = typeof l === 'string' ? null : drawingOf(l.result);
					if(drawing) li.appendChild(drawing);
					ul.appendChild(li);
				});
				result.appendChild(ul);
			}
		}

		// "watch on this input": the student's block runs as usual but is skipped to its end, then only the case plays
		// (the case's own print makes the student's answer the last line of the output panel)
		function watchButton(code){
			var b = mk('button', 'ex-watch', t('exWatch'));
			b.type = 'button';
			b.addEventListener('click', function(){
				if(searching || !window.dsvSkipSteps) return;
				if(!window.dsvRunBlock((spec.block || 1) - 1)) return;   // the student's own error is explained in the output panel
				window.dsvSkipSteps();
				window.dsvRunAnimated(code);   // a failing case explains itself in the output panel
			});
			return b;
		}

		// a failing expectation, as drawn and kept in the history: {i, label, expected, actual, shape, nonList}
		function drawingOf(r){
			if(!r || !window.dsvCompare || r.failed) return null;   // no value: the expression itself failed
			return window.dsvCompare.draw(r.shape, r.expected, r.actual, r.nonList);
		}

		// ---- the attempt history: every check, kept in this browser ('dsv-attempts': {file: [record...]}, newest first)
		var HKEY = 'dsv-attempts', HMAX = 10, CODE_MAX = 5000;
		var LANG_NAMES = {dugum: 'Düğüm', turkce: 'Düğüm (Türkçe)', cpp: 'C++', java: 'Java'};
		function readHistory(){
			try { var all = JSON.parse(localStorage.getItem(HKEY) || '{}'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; }
			catch(e) { return {}; }
		}
		// a saved entry that is not what this page writes (edited by hand, an older format) is left out
		function cleanEntry(h){
			if(!h || typeof h !== 'object' || Array.isArray(h)) return null;
			var results = Array.isArray(h.results) ? h.results.filter(function(r){ return r && typeof r === 'object' && !Array.isArray(r); }) : [];
			results.forEach(function(r){ if(r.shown !== undefined && (!r.shown || typeof r.shown !== 'object' || Array.isArray(r.shown))) delete r.shown; });   // counterexamples keep their `shown`; an old record has neither
			return {t: String(h.t || ''), lang: String(h.lang || 'dugum'), code: String(h.code || ''), kind: h.kind === 'pass' || h.kind === 'error' ? h.kind : 'fail',
			        error: h.error ? String(h.error) : null, results: results};
		}
		var history = (function(){ var h = readHistory()[file]; return Array.isArray(h) ? h.map(cleanEntry).filter(Boolean).slice(0, HMAX) : []; })(); // kept here too: a browser that stores nothing still shows the visit's attempts
		function editorOf(){ var cm = card.querySelector('.CodeMirror'); return cm && cm.CodeMirror; }
		function snapshot(){ var ed = editorOf(); return {lang: window.dsvCodeLang || 'dugum', code: ed ? ed.getValue() : ''}; }
		// `was` is the code and language as they were when the check started (a search takes time, the student may type meanwhile)
		function remember(kind, error, results, was){
			was = was || snapshot();
			history.unshift({t: new Date().toISOString(), lang: was.lang, code: was.code.slice(0, CODE_MAX),
			                 kind: kind, error: error || null, results: results || []});
			history = history.slice(0, HMAX);
			var made = history[0];
			var all = readHistory();
			all[file] = history;
			try { localStorage.setItem(HKEY, JSON.stringify(all)); } catch(e) {}
			renderHistory();
			toClass(made);
		}

		// ---- the class: a student who joined one (plan.html#…&class=CODE) sends the checks of the class plan's
		// exercises to the teacher (js/classroom.js). Without a membership nothing is requested.
		var C = window.dsvClassroom;
		var member = C && C.enabled() ? C.membership() : null;
		if(member){
			var inPlan = window.dsvPlan && window.dsvPlan.fromHash('#' + (member.plan || ''));
			if(!inPlan || inPlan.plan.items.map(function(x){ return x.file; }).indexOf(file) < 0) member = null;
		}
		var classLine = null, classStatus = null;
		if(member){
			classLine = mk('div', 'ex-class');
			classLine.appendChild(mk('span', 'ex-class-who', t('exClassSending', {nick: member.nick})));
			var change = mk('a', 'ex-class-change', t('exClassChange'));
			change.href = 'plan.html#' + member.plan + '&class=' + member.code;
			classLine.appendChild(change);
			classStatus = mk('span', 'ex-class-status');
			classStatus.setAttribute('role', 'status');
			classLine.appendChild(classStatus);
			panel.appendChild(classLine);
		}
		function classResult(r){
			if(!classStatus || !r) return;
			if(r.removed){ classStatus.textContent = t('exClassRemoved'); classLine.querySelector('.ex-class-who').hidden = true; classLine.querySelector('.ex-class-change').hidden = true; member = null; }
			else if(r.queued) classStatus.textContent = t('exClassQueued');
			else if(r.sent) classStatus.textContent = t('exClassSent');
		}
		function toClass(h){
			if(!member || !h) return;
			C.send(file, h).then(classResult);   // the class counts the checks made since joining (not this browser's earlier work)
		}
		if(member && (function(){ try { return (JSON.parse(localStorage.getItem('dsv-class-queue') || '[]') || []).length > 0; } catch(e) { return false; } })())
			C.flush().then(classResult);   // what could not be sent last time

		function labelOf(r){ var c = window.dsvCompare && window.dsvCompare.counterLabel(r); if(c) return c; var e = (spec.expect || [])[r.i]; return (e && (e[langIndex] || e[2])) || r.label; } // in today's language
		function firstIssue(h){
			if(h.results && h.results.length) return labelOf(h.results[0]);
			if(h.error) return String(h.error).split('\n')[0];
			return t(h.kind === 'pass' ? 'exHistPass' : h.kind === 'error' ? 'exHistError' : 'exHistFail');
		}
		function when(iso){
			var d = new Date(iso);
			if(isNaN(d.getTime())) return '';
			try { return d.toLocaleString(window.dsv.settings.lang || 'tr', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}); }
			catch(e) { return d.toISOString().slice(0, 16).replace('T', ' '); }
		}
		var historyBox = mk('details', 'ex-history');
		var historySummary = mk('summary');
		historyBox.appendChild(historySummary);
		var historyList = mk('div', 'ex-hist-list');
		historyBox.appendChild(historyList);
		var clearBtn = mk('button', 'ex-hist-clear', t('exHistClear'));
		clearBtn.type = 'button';
		historyBox.appendChild(clearBtn);
		panel.parentNode.insertBefore(historyBox, panel.nextSibling);
		clearBtn.addEventListener('click', function(){
			history = [];
			var all = readHistory();
			delete all[file];
			try { localStorage.setItem(HKEY, JSON.stringify(all)); } catch(e) {}
			renderHistory();
		});
		function renderHistory(){
			historyBox.hidden = history.length === 0;
			historySummary.textContent = t('exHistory', {n: history.length});
			historyList.textContent = '';
			history.forEach(function(h){
				var same = h.lang === (window.dsvCodeLang || 'dugum');
				var item = window.dsvAttemptView(h, {label: labelOf, issue: firstIssue, when: when,
					load: same ? function(x){ var ed = editorOf(); if(ed){ ed.setValue(x.code); ed.focus(); } } : null,
					note: same ? null : t('exHistOtherLang', {lang: LANG_NAMES[h.lang] || h.lang})});
				historyList.appendChild(item);
			});
		}
		renderHistory();

		// ---- the counterexample search: while it runs the check button is off and a loading screen (after 300 ms)
		// covers the code card and the drawing card; a click on a Çalıştır button cannot start anything meanwhile
		var searching = false;
		document.addEventListener('click', function(e){
			if(searching && e.target.closest && e.target.closest('.dsv-run')){ e.stopPropagation(); e.preventDefault(); }
		}, true);
		function loadingScreen(){
			var veil = null, box = mk('div', 'ex-searching'), text = mk('span', 'ex-searching-text'), bar = mk('progress');
			box.setAttribute('role', 'status');
			box.setAttribute('aria-busy', 'true');
			box.appendChild(text); box.appendChild(bar);
			var viz = document.querySelector('.card.viz');
			var screen = {
				show: function(){ card.appendChild(box); if(viz){ veil = mk('div', 'ex-searching-veil'); veil.setAttribute('aria-hidden', 'true'); viz.appendChild(veil); } },
				progress: function(tried, total){ text.textContent = t('exSearching', {tried: tried, total: total}); bar.max = total || 1; bar.value = tried; },
				remove: function(){ if(box.parentNode) box.parentNode.removeChild(box); if(veil && veil.parentNode) veil.parentNode.removeChild(veil); }
			};
			return screen;
		}
		// -> Promise of {tried, skipped, ms, stopped, found}; a search that fails itself finds nothing
		function searchCounter(){
			var screen = loadingScreen(), last = [0, 0], timer = setTimeout(function(){ screen.progress(last[0], last[1]); screen.show(); }, 300);
			var options = {onProgress: function(tried, total){ last = [tried, total]; screen.progress(tried, total); }};
			for(var k in (window.dsvCasesOptions || {})) options[k] = window.dsvCasesOptions[k];
			var source = document.getElementById('ex-solution');
			var done = function(){ clearTimeout(timer); screen.remove(); };
			return window.dsvCases.search(spec.cases, source ? source.textContent : '', {walk: walk, back: back}, options).then(function(r){ done(); return r; },
				function(err){
					done();
					if(window.console) console.warn('counterexample search failed:', err && err.message || err);   // a bug of the search must not look like a clean pass
					return {tried: 0, total: 0, skipped: 0, ms: 0, stopped: 'error', found: null};
				});
		}
		// the counterexample as a result record and as the text of its row
		function counterResult(found){
			var res = {counter: true, i: -1, label: found.call, shown: found.shown, expected: found.expected, actual: found.actual, shape: found.shape, nonList: false};
			var lang = window.dsv.settings.lang, call = found.shown && found.shown[lang] || found.call, text;
			if(found.error){ res.failed = true; res.error = found.error; text = t('exCounterError', {call: call, error: found.error}); }
			else text = t('exCounter', {call: call, expected: plain(found.expected), actual: plain(found.actual)});
			return {text: text, result: res, watch: found.watch};
		}

		check.addEventListener('click', function(){
			if(searching) return;
			var rec = mine(), was = snapshot();
			if(!window.dsvRunBlock((spec.block || 1) - 1)){ // the student's own error: explained in the output panel, not an attempt
				var out = document.getElementById('output');
				remember('error', out ? out.textContent.trim() : '');
				show(false, t('exRunError'));
				return;
			}
			var typed = window.dsvPrintedText();      // what the student's run printed (the output panel fills only while it is animated)
			var failures = [];
			// the page's arrays, matrices and stack top as the student's run left them: the hidden test and the search change them
			var restore = spec.cases && window.dsvCases ? window.dsvCases.keep(spec.cases) : function(){};
			var ran = spec.test ? window.dsvRunQuiet(spec.test) : {ok: true, error: ''};
			var testError = ran.ok ? null : ran.error;
			if(!ran.ok)
				failures.push(t('exTestError', {error: ran.error}));
			else
				(spec.expect || []).forEach(function(e, i){
					sawNonList = false;
					var got = window.dsvEvalQuiet(e[0], {walk: walk, back: back, output: function(){ return typed; }});
					var actual = got.ok ? plain(got.value) : got.error;
					if(!got.ok || actual !== plain(e[1])){
						var label = e[langIndex] || e[2] || e[0];
						var shape = window.dsvCompare ? window.dsvCompare.shape(e[0], e[1]) : 'value';
						var raw = sawNonList && shape === 'list' ? nonListValue : got.value;   // a list check that got a number shows the number
						var res = {i: i, label: label, expected: e[1], actual: got.ok ? asData(raw) : null, shape: shape, nonList: sawNonList};
						if(!got.ok){ res.failed = true; res.error = got.error; }   // its own explained error (a real null result is drawn)
						failures.push({text: t('exExpected', {label: label, expected: plain(e[1]), actual: actual}), result: res});
					}
				});

			function finish(found){
				restore();
				if(found)
					failures.unshift(counterResult(found));
				rec.attempts += 1;
				if(!failures.length){
					rec.done = true;
					save(rec);
					remember('pass', null, null, was);
					show(true, t('exOk'));
					var link = document.querySelector('.drawer a[href="' + file + '"]');          // the menu shows it now, not at the next load
					if(link && !link.querySelector('.ex-mark')){
						var mark = mk('span', 'ex-mark', ' ✓');
						mark.title = t('exDone');
						link.appendChild(mark);
					}
					if(window.dsvPlanDone) window.dsvPlanDone();
				}
				else {
					save(rec);
					var kept = failures.map(function(f){ return f.result; }).filter(Boolean);
					var firstError = testError || (kept.filter(function(r){ return r.error; })[0] || {}).error || null;
					remember('fail', firstError, kept, was);
					show(false, t('exBad'), failures);
				}
				refresh();
			}

			if(testError || !spec.cases || !window.dsvCases){
				window.dsvCasesLast = null;
				finish(null);
				return;
			}
			searching = true;
			check.disabled = true;
			result.hidden = true;
			searchCounter().then(function(r){
				searching = false;
				check.disabled = false;
				window.dsvCasesLast = {tried: r.tried, skipped: r.skipped, ms: r.ms, stopped: r.stopped, found: r.found};
				if(r.stopped === 'reset') return;   // the program was reset meanwhile: nothing of this search is true any more
				finish(r.found);
			});
		});

		refresh();
	}

	function wait(){ if(window.dsvReady === true) start(); else setTimeout(wait, 50); }
	wait();
})();
