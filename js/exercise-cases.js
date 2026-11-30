/*
 * Exercise pages: the small inputs that the counterexample search tries (see the design document).
 *
 * window.dsvCases.inputs({inputs: {name: genSpec}}) lists the cases in the order the search tries them: by size
 * (the sum of the inputs' sizes: letters, nodes, cells; a number counts 0), ties by the order of the keys of
 * `inputs` (the first key changes slowest) and each generator's own order (shorter first, then in the order of
 * its letters / values). At most CASE_LIMIT cases come back, and no more than that are ever generated.
 *   Case = {size, args: {name: Arg}}
 *   Arg  = {kind, data, spec, show(lang), code(varName), build()}
 * data is the plain JSON of the input; show is what the student reads; code is the Düğüm that builds the input
 * for the animated run; build() makes the program value, fresh on every call (it uses the engine's Node and
 * TrieNode, and sets the page's own array or matrix and its length variable).
 * An array input is the first n cells of the page's array: build() and code() set those cells, every other cell of
 * the page's array to null and the length variable to n; show() names both (a = [1, 2], n = 2).
 *
 * Generator specs: {type:'text', letters, max, min?}  {type:'list', values, max, min?, sorted?, cycle?, counting?}
 * {type:'array', name, n, values, max, min?, sorted?}  {type:'number', values}  {type:'matrix', name, fills}
 * {type:'tree', max}  {type:'ops', max, values}  {type:'trie', words, max}  {type:'given', items, as}
 * In `call` and `result` $name is the input of that name; $r is the call's result (in `result`), so no input is called r.
 */
(function(){
	var CASE_LIMIT = 2000;
	var TRIE_SUBSET_LIMIT = 20000;   // a trie generator looks at no more word sets than this

	// ---- every generator is {min, max, group(k)}: the data of size k (at most CASE_LIMIT of them, in its own order)

	// the sequences of length k over `count` choices, in lexicographic order; sorted: choices never go down
	function sequences(count, k, sorted){
		var out = [], cur = [];
		function go(from){
			if(out.length >= CASE_LIMIT)
				return;
			if(cur.length == k){ out.push(cur.slice()); return; }
			for(var i = sorted ? from : 0; i < count && out.length < CASE_LIMIT; i++){
				cur.push(i);
				go(i);
				cur.pop();
			}
		}
		go(0);
		return out;
	}

	function range(spec, dflt){
		var min = spec.min === undefined ? 0 : spec.min;
		return {min: Math.min(min, spec.max !== undefined ? spec.max : dflt), max: spec.max !== undefined ? spec.max : dflt};
	}

	function textGen(spec){
		var r = range(spec, 0);
		return {min: r.min, max: r.max, group: function(k){
			return sequences(spec.letters.length, k, false).map(function(seq){ return seq.map(function(i){ return spec.letters.charAt(i); }).join(''); });
		}};
	}

	function listGen(spec){
		var r = range(spec, 0);
		return {min: r.min, max: r.max, group: function(k){
			var seqs, out = [];
			if(spec.counting){
				var all = [];
				for(var i = 1; i <= k; i++) all.push(i);
				seqs = [all];
			}
			else
				seqs = sequences(spec.values.length, k, spec.sorted).map(function(seq){ return seq.map(function(i){ return spec.values[i]; }); });
			for(var s = 0; s < seqs.length && out.length < CASE_LIMIT; s++){
				out.push({values: seqs[s], cycleTo: null});
				if(spec.cycle)
					for(var c = 0; c < k && out.length < CASE_LIMIT; c++)
						out.push({values: seqs[s].slice(), cycleTo: c});
			}
			return out;
		}};
	}

	function arrayGen(spec){
		var r = range(spec, 0);
		return {min: r.min, max: r.max, group: function(k){
			return sequences(spec.values.length, k, spec.sorted).map(function(seq){ return seq.map(function(i){ return spec.values[i]; }); });
		}};
	}

	function numberGen(spec){
		return {min: 0, max: 0, group: function(k){ return k == 0 ? spec.values.slice(0, CASE_LIMIT) : []; }};
	}

	function cells(m){ return m.length ? m.length * m[0].length : 0; }

	// a fixed list of data, sorted into groups of equal size (keeping the given order inside a group)
	function bucketGen(items, sizeOf){
		var groups = {}, min = Infinity, max = 0;
		items.forEach(function(d){
			var n = sizeOf(d);
			(groups[n] = groups[n] || []).push(d);
			min = Math.min(min, n);
			max = Math.max(max, n);
		});
		if(!items.length) min = 0;
		return {min: min, max: max, group: function(k){ return (groups[k] || []).slice(0, CASE_LIMIT); }};
	}

	// binary trees of n nodes: the left subtree gets the larger part first; shapes are {l, r} or null
	function treeGen(spec){
		var memo = {};
		function shapes(n){
			if(n == 0) return [null];
			if(memo[n]) return memo[n];
			var out = [];
			for(var l = n - 1; l >= 0 && out.length < CASE_LIMIT; l--){
				var ls = shapes(l), rs = shapes(n - 1 - l);
				for(var i = 0; i < ls.length && out.length < CASE_LIMIT; i++)
					for(var j = 0; j < rs.length && out.length < CASE_LIMIT; j++)
						out.push({l: ls[i], r: rs[j]});
			}
			return memo[n] = out;
		}
		return {min: 0, max: spec.max, group: function(k){
			return shapes(k).map(function(shape){
				var next = 1;   // values 1, 2, 4, 8 in preorder: every subtree sum tells its nodes apart
				function fill(s){
					if(!s) return null;
					var v = next; next *= 2;
					var l = fill(s.l), r = fill(s.r);
					return {v: v, l: l, r: r};
				}
				return fill(shape);
			});
		}};
	}

	// the calls on a stack: push(value) for each value, then pop(); never a pop on an empty stack
	function opsGen(spec){
		return {min: 0, max: spec.max, group: function(k){
			var out = [], cur = [];
			function go(depth){
				if(out.length >= CASE_LIMIT) return;
				if(cur.length == k){ out.push(cur.map(function(o){ return o.slice(); })); return; }
				for(var i = 0; i < spec.values.length; i++){
					cur.push(['push', spec.values[i]]);
					go(depth + 1);
					cur.pop();
				}
				if(depth > 0){
					cur.push(['pop']);
					go(depth - 1);
					cur.pop();
				}
			}
			go(0);
			return out;
		}};
	}

	// the sets of up to spec.max words from spec.words (fewer words first, pool order); size = letters in all
	function trieGen(spec){
		var sets = [];
		function go(from, cur){
			if(sets.length >= TRIE_SUBSET_LIMIT) return;
			sets.push(cur.slice());
			if(cur.length >= spec.max) return;
			for(var i = from; i < spec.words.length; i++){
				cur.push(spec.words[i]);
				go(i + 1, cur);
				cur.pop();
			}
		}
		go(0, []);
		// the depth-first walk above gives {a}, {a,b}, {b}: sort stably by word count to get "fewer words first"
		var indexed = sets.map(function(s, i){ return {s: s, i: i}; });
		indexed.sort(function(x, y){ return x.s.length - y.s.length || x.i - y.i; });
		return bucketGen(indexed.map(function(e){ return e.s; }), sizeOfTrie);
	}

	function sizeOfTrie(words){ return words.reduce(function(n, w){ return n + w.length; }, 0); }
	function sizeOfTree(t){ return t ? 1 + sizeOfTree(t.l) + sizeOfTree(t.r) : 0; }

	var SIZE_OF = {
		text: function(d){ return d.length; },
		list: function(d){ return d.values.length; },
		array: function(d){ return d.length; },
		number: function(){ return 0; },
		matrix: cells,
		tree: sizeOfTree,
		ops: function(d){ return d.length; },
		trie: sizeOfTrie
	};

	// ---- what the student reads, the Düğüm code and the program value of one input

	// the words of show(lang) live in js/i18n.js (cx...), asked for in the language of the call
	function word(key, lang){ return window.dsv.tIn('cx' + key.charAt(0).toUpperCase() + key.slice(1), lang); }

	function listNodes(data){
		var nodes = [], next = null;
		for(var i = data.values.length - 1; i >= 0; i--){
			next = new window.Node(data.values[i], next);
			nodes[i] = next;
		}
		if(data.cycleTo !== null && nodes.length)
			nodes[nodes.length - 1].next = nodes[data.cycleTo];
		return nodes;
	}

	function treeShow(t){
		if(!t) return '-';
		if(!t.l && !t.r) return String(t.v);
		return t.v + '(' + treeShow(t.l) + ', ' + treeShow(t.r) + ')';
	}
	function treeLines(t, path, out){
		if(t.l){ out.push(path + '.left = new Node(' + t.l.v + ')\n'); treeLines(t.l, path + '.left', out); }
		if(t.r){ out.push(path + '.right = new Node(' + t.r.v + ')\n'); treeLines(t.r, path + '.right', out); }
	}
	function treeBuild(t){
		if(!t) return null;
		var node = new window.Node(t.v);
		node.left = treeBuild(t.l);
		node.right = treeBuild(t.r);
		return node;
	}

	// the trie of the words as a list of steps: {path: [letter numbers], end: bool} (a new node, or a word end)
	function trieSteps(words){
		var seen = {'': true}, steps = [];
		words.forEach(function(w){
			var path = [];
			for(var i = 0; i < w.length; i++){
				path.push(w.charCodeAt(i) - 97);
				if(!seen[path.join(',')]){ seen[path.join(',')] = true; steps.push({path: path.slice(), end: false}); }
			}
			steps.push({path: path.slice(), end: true});
		});
		return steps;
	}
	function trieNodeAt(root, path){
		var node = root;
		path.forEach(function(k){ node = node.raw[k]; });
		return node;
	}

	// how many cells of the page's array an array input sets: all of them (the cells after the input's become null)
	function arraySize(spec, data){
		var arr = window[spec.name];
		return Math.max(spec.max || 0, data.length, Number(arr && arr.length) || 0);
	}

	function makeArg(kind, data, spec){
		var arg = {kind: kind, data: data, spec: spec};
		arg.show = function(lang){
			switch(kind){
				case 'text': return '"' + data + '"';
				case 'list':
					if(!data.values.length) return word('emptyList', lang);
					var s = data.values.join(' → ');
					return data.cycleTo === null ? s : s + ' ↩ ' + word('node', lang) + ' ' + (data.cycleTo + 1);
				case 'array': return spec.name + ' = [' + data.join(', ') + '], ' + spec.n + ' = ' + data.length;
				case 'number': return String(data);
				case 'matrix': return spec.name + ' = [' + data.map(function(row){ return '[' + row.join(', ') + ']'; }).join(', ') + ']';
				case 'tree': return data ? treeShow(data) : word('emptyTree', lang);
				case 'ops':
					return data.length ? data.map(function(o){ return o[0] + '(' + (o.length > 1 ? o[1] : '') + ')'; }).join(', ') : word('noCalls', lang);
				case 'trie': return '{' + data.map(function(w){ return '"' + w + '"'; }).join(', ') + '}';
			}
		};
		arg.code = function(v){
			var out = [], i;
			switch(kind){
				case 'text': return 'var ' + v + ' = ' + JSON.stringify(data) + '\n';
				case 'number': return 'var ' + v + ' = ' + data + '\n';
				case 'list':
					if(!data.values.length) return 'var ' + v + ' = null\n';
					var expr = '';
					for(i = data.values.length - 1; i >= 0; i--)
						expr = 'new Node(' + data.values[i] + (expr ? ', ' + expr : '') + ')';
					out.push('var ' + v + ' = ' + expr + '\n');
					if(data.cycleTo !== null){
						var last = v, target = v;
						for(i = 1; i < data.values.length; i++) last += '.next';
						for(i = 0; i < data.cycleTo; i++) target += '.next';
						out.push(last + '.next = ' + target + '\n');
					}
					return out.join('');
				case 'array':   // the same state as build(): the run must see exactly the array the search used
					for(i = 0; i < arraySize(spec, data); i++) out.push(spec.name + '[' + i + '] = ' + (i < data.length ? data[i] : 'null') + '\n');
					out.push(spec.n + ' = ' + data.length + '\n');
					return out.join('');
				case 'matrix':
					data.forEach(function(row, r){ row.forEach(function(x, c){ out.push(spec.name + '[' + r + '][' + c + '] = ' + x + '\n'); }); });
					return out.join('');
				case 'tree':
					if(!data) return 'var ' + v + ' = null\n';
					out.push('var ' + v + ' = new Node(' + data.v + ')\n');
					treeLines(data, v, out);
					return out.join('');
				case 'ops': return data.map(function(o){ return o[0] + '(' + (o.length > 1 ? o[1] : '') + ')\n'; }).join('');
				case 'trie':
					out.push('var ' + v + ' = new TrieNode()\n');
					trieSteps(data).forEach(function(st){
						var path = v;
						st.path.forEach(function(k, j){ path += (st.end || j < st.path.length - 1) ? '.children[' + k + ']' : ''; });
						if(st.end) out.push(path + '.isEnd = true\n');
						else out.push(path + '.children[' + st.path[st.path.length - 1] + '] = new TrieNode()\n');
					});
					return out.join('');
			}
		};
		arg.build = function(){
			var i;
			switch(kind){
				case 'text': case 'number': return data;
				case 'list': var nodes = listNodes(data); return nodes.length ? nodes[0] : null;
				case 'tree': return treeBuild(data);
				case 'ops': return data.map(function(o){ return o.slice(); });
				case 'array':
					var arr = window[spec.name], size = arraySize(spec, data);
					for(i = 0; i < size; i++) arr[i] = i < data.length ? data[i] : null;
					window[spec.n] = data.length;
					return arr;
				case 'matrix':
					var m = window[spec.name];
					data.forEach(function(row, r){ row.forEach(function(x, c){ m.raw[r][c] = x; }); });
					return m;
				case 'trie':
					var root = new window.TrieNode();
					trieSteps(data).forEach(function(st){
						if(st.end){ trieNodeAt(root, st.path).isEnd = true; return; }
						var parent = trieNodeAt(root, st.path.slice(0, -1)), k = st.path[st.path.length - 1], child = new window.TrieNode();
						parent.raw[k] = child;
						child.parentNode = parent;
						child.letter = k;
					});
					return root;
			}
		};
		return arg;
	}

	// ---- the specs

	function generator(spec){
		var kind = spec.type, g;
		switch(kind){
			case 'text': g = textGen(spec); break;
			case 'list': g = listGen(spec); break;
			case 'array': g = arrayGen(spec); break;
			case 'number': g = numberGen(spec); break;
			case 'matrix': g = bucketGen(spec.fills, cells); break;
			case 'tree': g = treeGen(spec); break;
			case 'ops': g = opsGen(spec); break;
			case 'trie': g = trieGen(spec); break;
			case 'given':
				kind = spec.as;
				g = bucketGen(spec.items, SIZE_OF[kind]);
				break;
			default: throw new Error('unknown generator ' + kind);
		}
		var memo = {};
		return {
			min: g.min, max: g.max,
			group: function(k){
				if(!memo[k]) memo[k] = g.group(k).map(function(d){ return makeArg(kind, d, spec); });
				return memo[k];
			}
		};
	}

	function inputs(cases){
		var names = Object.keys(cases.inputs), gens = names.map(function(n){ return generator(cases.inputs[n]); });
		var totalMax = gens.reduce(function(n, g){ return n + g.max; }, 0), out = [], current = [];
		function go(i, remaining, total){
			if(out.length >= CASE_LIMIT) return;
			if(i == gens.length){
				var args = {};
				names.forEach(function(n, j){ args[n] = current[j]; });
				out.push({size: total, args: args});
				return;
			}
			var g = gens[i], lo = g.min, hi = Math.min(g.max, remaining);
			if(i == gens.length - 1){   // the last one takes what is left
				if(remaining < g.min || remaining > g.max) return;
				lo = hi = remaining;
			}
			for(var k = lo; k <= hi; k++){
				var group = g.group(k);
				for(var j = 0; j < group.length && out.length < CASE_LIMIT; j++){
					current[i] = group[j];
					go(i + 1, remaining - k, total);
				}
			}
		}
		for(var s = 0; s <= totalMax && out.length < CASE_LIMIT; s++)
			go(0, s, s);
		return out;
	}

	// ---- the search: the student's function against the example solution, case after case

	// what a search overwrites on the page: the cells and the length variable of every array input, the cells of every
	// matrix input and the variables `before` assigns. keep(cases) takes them now and returns the function that puts
	// them back; after a program reset it does nothing (what is there then belongs to the new run).
	function keep(cases){
		var runs = window.dsvProgramRuns(), saved = [];
		function variable(name){ saved.push({name: name, had: name in window, value: window[name]}); }
		Object.keys(cases.inputs || {}).forEach(function(key){
			var spec = cases.inputs[key], kind = spec.type == 'given' ? spec.as : spec.type, v = window[spec.name], i;
			if(kind == 'array'){
				variable(spec.name);
				variable(spec.n);
				if(v){
					var cells = [];
					for(i = 0; i < v.length; i++) cells.push(v[i]);
					saved.push({array: v, cells: cells});
				}
			}
			else if(kind == 'matrix'){
				variable(spec.name);
				if(v && v.raw) saved.push({matrix: v, rows: v.raw.map(function(row){ return row.slice(); })});
			}
		});
		String(cases.before || '').split(/[;\n]/).forEach(function(part){
			var m = /^\s*([A-Za-z_]\w*)\s*=(?!=)/.exec(part);
			if(m) variable(m[1]);
		});
		return function restore(){
			if(window.dsvProgramRuns() !== runs) return;
			saved.forEach(function(x){
				if(x.array){
					for(var i = 0; i < x.cells.length; i++) x.array[i] = x.cells[i];
					x.array.length = x.cells.length;
				}
				else if(x.matrix)
					x.rows.forEach(function(row, r){ row.forEach(function(cell, c){ x.matrix.raw[r][c] = cell; }); });
				else if(x.had) window[x.name] = x.value;
				else delete window[x.name];
			});
		};
	}

	var DEFAULT_OPTIONS = {cases: 2000, ms: 5000, slice: 40, delay: 0};

	// walks over code or an expression and hands every piece to f(kind, text): kind is 'string', 'name' or 'hole' ($name or $r);
	// whatever f returns replaces the piece. A name after a dot is a field, not a function: it stays.
	function rewrite(text, f){
		return text.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\$[A-Za-z_]\w*|[A-Za-z_]\w*/g, function(piece, at){
			var kind = piece.charAt(0) == '"' || piece.charAt(0) == "'" ? 'string' : piece.charAt(0) == '$' ? 'hole' : 'name';
			if(kind == 'name' && text.charAt(at - 1) == '.') return piece;
			var out = f(kind, piece);
			return out === undefined ? piece : out;
		});
	}

	// the function definitions of the solution (lines outside functions are dropped) and their names
	function functionsOf(source){
		var lines = String(source).split('\n'), kept = [], names = [], i = 0;
		while(i < lines.length){
			var m = /^\s*function\s+([A-Za-z_]\w*)\s*\(/.exec(lines[i]);
			if(!m){ i++; continue; }
			names.push(m[1]);
			var depth = 0, opened = false;
			for(; i < lines.length; i++){
				kept.push(lines[i]);
				rewrite(lines[i].replace(/\/\/.*$/, ''), function(kind, piece){ return kind == 'string' ? '' : undefined; })   // strings are not counted
					.split('').forEach(function(ch){
						if(ch == '{'){ depth++; opened = true; }
						else if(ch == '}') depth--;
					});
				if(opened && depth <= 0){ i++; break; }
			}
		}
		return {code: kept.join('\n') + '\n', names: names};
	}

	// the calls of a stack case as one expression that gives what every pop gave; each operation is called by its own
	// name (pre + name), so that a missing or broken push is named as push in the student's error
	function opsCalls(list, pre){
		return '(function(){ var __pops = []; ' + list.map(function(o){
			var c = pre + o[0] + '(' + (o.length > 1 ? JSON.stringify(o[1]) : '') + ')';
			return o[0] == 'pop' ? '__pops.push(' + c + ');' : c + ';';
		}).join(' ') + ' return __pops; })()';
	}

	function randomPrefix(){
		var out = '';
		for(var i = 0; i < 6; i++) out += String.fromCharCode(97 + Math.floor(Math.random() * 26));
		return out + '_';
	}

	// the call helpers walk(...) and back(...) are JavaScript only: for the student they read as the call inside
	function unwrapHelpers(text){
		for(;;){
			var m = /(^|[^\w.$])(walk|back)\s*\(/.exec(text);
			if(!m) return text;
			var open = m.index + m[1].length + m[0].length - m[1].length - 1, depth = 0, close = -1, q = null;
			for(var i = open; i < text.length; i++){
				var ch = text.charAt(i);
				if(q){ if(ch == '\\') i++; else if(ch == q) q = null; continue; }
				if(ch == '"' || ch == "'") q = ch;
				else if(ch == '(') depth++;
				else if(ch == ')' && --depth == 0){ close = i; break; }
			}
			if(close < 0) return text;
			text = text.slice(0, m.index + m[1].length) + text.slice(open + 1, close) + text.slice(close + 1);
		}
	}

	function plainJson(value){
		try { return JSON.stringify(value === undefined ? null : value, function(k, x){ return x === undefined ? null : x; }); }
		catch(e) { return JSON.stringify(String(value)); }
	}
	function dataOf(json){
		try { return JSON.parse(json); } catch(e) { return json; }
	}

	function listLiteral(data){
		var expr = '';
		for(var i = data.values.length - 1; i >= 0; i--)
			expr = 'new Node(' + data.values[i] + (expr ? ', ' + expr : '') + ')';
		return expr || 'null';
	}

	// the simple resets of `before` (name = null / number) can also run in the student's animated run
	function watchBefore(before){
		var parts = String(before || '').split(/[;\n]/).map(function(x){ return x.trim(); }).filter(Boolean);
		return parts.every(function(x){ return /^[A-Za-z_]\w*\s*=\s*(null|-?\d+)$/.test(x); }) ? parts.map(function(x){ return x + '\n'; }).join('') : '';
	}

	var WATCH_IN = 'cxin_', WATCH_OUT = 'cxout';

	// the watch's last print shows what was compared, in a form Düğüm prints the same way as the row: the call's value
	// when that is what was compared; the first n cells when the result is Array.from(a).slice(0, n) (written as JSON
	// writes it, [2,1]); nothing when Düğüm has no such print (a list as walk() writes it, or any other result)
	function watchPrint(cases, item){
		var compared = cases.result ? String(cases.result).trim() : '$r';
		if(compared == '$r')
			return unwrapHelpers(cases.call) == cases.call ? 'print ' + WATCH_OUT + '\n' : '';
		var m = /^Array\.from\(\s*([A-Za-z_]\w*)\s*\)\.slice\(\s*0\s*,\s*([A-Za-z_]\w*)\s*\)$/.exec(compared);
		var arg = m && Object.keys(item.args).map(function(n){ return item.args[n]; }).filter(function(a){
			return a.kind == 'array' && a.spec.name == m[1] && a.spec.n == m[2];
		})[0];
		if(!arg) return '';
		var cells = arg.data.map(function(x, i){ return m[1] + '[' + i + ']'; });
		return 'print "[" + ' + (cells.length ? cells.join(' + "," + ') + ' + ' : '') + '"]"\n';
	}

	function foundOf(cases, item, expected, actual, error){
		var names = Object.keys(item.args), expectedData = dataOf(expected);
		var template = unwrapHelpers(cases.call), args = {}, usedNames = {};
		names.forEach(function(n){ args[n] = item.args[n].data; });
		rewrite(cases.call, function(kind, piece){ if(kind == 'hole') usedNames[piece.slice(1)] = true; });
		function fill(how){
			return rewrite(template, function(kind, piece){
				if(kind != 'hole' || !item.args[piece.slice(1)]) return undefined;
				return how(item.args[piece.slice(1)], piece.slice(1));
			});
		}
		var literal = fill(function(arg, name){
			switch(arg.kind){
				case 'text': return JSON.stringify(arg.data);
				case 'number': return String(arg.data);
				case 'list':   // a cycle has no one-expression literal: a neutral notation without words names it (this label is kept in histories)
					return arg.data.cycleTo === null ? listLiteral(arg.data) : arg.data.values.join(' → ') + ' ↩ ' + (arg.data.cycleTo + 1);
				case 'ops': return arg.show('en');
				default: return name;
			}
		});
		var shown = {};
		['tr', 'en', 'de'].forEach(function(lang){
			var line = fill(function(arg){ return arg.show(lang); });
			names.forEach(function(n){   // an array or matrix the call does not name is still part of what the student reads
				var a = item.args[n];
				if((a.kind == 'array' || a.kind == 'matrix') && !usedNames[n]) line = a.show(lang) + '; ' + line;
			});
			shown[lang] = line;
		});
		// the watch plays the case in the student's own animated run: the input is stored under names a student does not
		// use (an array or matrix input is the page's own, set as the search set it), and what was compared is printed last
		var watch = watchBefore(cases.before);
		names.forEach(function(n){
			var arg = item.args[n];
			if(arg.kind != 'ops') watch += arg.code(WATCH_IN + n);
			else watch += arg.data.map(function(o){ return (o[0] == 'pop' ? 'print ' : '') + o[0] + '(' + (o.length > 1 ? o[1] : '') + ')\n'; }).join('');   // every pop is printed
		});
		var watchCall = fill(function(arg, name){ return arg.kind == 'ops' ? '' : WATCH_IN + name; });
		if(watchCall.trim() !== '') watch += 'var ' + WATCH_OUT + ' = ' + watchCall + '\n' + watchPrint(cases, item);
		var shape = window.dsvCompare ? window.dsvCompare.shape(cases.result || cases.call, expectedData)
			: /^\s*(walk|back)\s*\(/.test(cases.result || cases.call) ? 'list' : Array.isArray(expectedData) ? 'array' : 'value';
		return {call: literal, shown: shown, expected: expectedData, actual: error ? null : dataOf(actual), error: error || null,
		        shape: shape, args: args, watch: watch};
	}

	// window.dsvCases.search(cases, solutionSource, helpers, options) -> Promise of
	//   {tried, total, skipped, ms, stopped: 'done'|'limit'|'time'|'reset', found: null | Found}   (see the design document)
	// The solution's functions are defined once under a random prefix, between a scratch region that holds the whole
	// search and one around every case (a case builds nodes and trie nodes the engine only allows so many of).
	function search(cases, solutionSource, helpers, options){
		var opt = {};
		for(var key in DEFAULT_OPTIONS) opt[key] = DEFAULT_OPTIONS[key];
		for(key in (options || {})) if(options[key] !== undefined) opt[key] = options[key];

		return new Promise(function(resolve, reject){
			var all = inputs(cases), total = Math.min(all.length, opt.cases);
			var started = Date.now(), runs = window.dsvProgramRuns(), restore = keep(cases), outer = window.dsvScratchBegin();
			var prefix = randomPrefix(), fns = functionsOf(solutionSource), renamed = {};
			var tried = 0, skipped = 0, found = null, closed = false;

			function close(){   // every way the search ends comes here: the page's own variables get back what they held
				if(closed) return;
				closed = true;
				restore();
				window.dsvScratchEnd(outer);
			}
			function done(stopped){
				close();
				resolve({tried: tried, total: total, skipped: skipped, ms: Date.now() - started, stopped: stopped, found: found});
			}
			function fail(err){
				close();
				reject(err);
			}

			fns.names.forEach(function(n){ renamed[n] = prefix + n; });
			try {
				var defined = window.dsvRunQuiet(rewrite(fns.code, function(kind, piece){ return kind == 'name' ? renamed[piece] : undefined; }));
				if(!defined.ok) throw new Error('example solution: ' + defined.error);
			} catch(err){ return fail(err); }

			// one side of a case: before, build, call; {ok, json} or {ok: false, error}
			function side(item, reference){
				var names = Object.keys(item.args), pre = reference ? prefix : '', built = {}, got;
				var use = function(kind, piece){
					if(kind == 'name') return reference && renamed[piece] ? renamed[piece] : undefined;
					if(kind != 'hole') return undefined;
					if(piece == '$r') return '__r';
					var arg = item.args[piece.slice(1)];
					return arg && arg.kind == 'ops' ? opsCalls(arg.data, pre) : '__a.' + piece.slice(1);
				};
				if(cases.before){
					got = window.dsvEvalQuiet(cases.before, {});
					if(!got.ok) return {ok: false, error: got.error};
				}
				try { names.forEach(function(n){ built[n] = item.args[n].build(); }); }
				catch(err){ return {ok: false, error: String(err && err.message || err)}; }
				var call = rewrite(cases.call, use), expression = call;
				if(cases.result) expression = '(function(__r){ return (' + rewrite(cases.result, use) + '\n); })(' + call + '\n)';
				var env = {__a: built};
				for(var h in (helpers || {})) env[h] = helpers[h];
				got = window.dsvEvalQuiet(expression, env);
				return got.ok ? {ok: true, json: plainJson(got.value)} : {ok: false, error: got.error};
			}

			function runCase(item){
				var token = window.dsvScratchBegin();
				try {
					var ref = side(item, true);
					if(!ref.ok){ skipped++; return; }
					var mine = side(item, false);
					if(!mine.ok) found = foundOf(cases, item, ref.json, null, mine.error);
					else if(mine.json !== ref.json) found = foundOf(cases, item, ref.json, mine.json, null);
				} finally { window.dsvScratchEnd(token); }
			}

			function step(){
				try {
					if(window.dsvProgramRuns() !== runs) return done('reset');   // the student ran the page: the program is not the one we started with
					var sliceEnd = Date.now() + opt.slice, stopped = null;
					do {
						if(tried >= total){ stopped = all.length > total ? 'limit' : 'done'; break; }
						if(Date.now() - started > opt.ms){ stopped = 'time'; break; }
						runCase(all[tried++]);
						if(found){ stopped = 'done'; break; }
					} while(Date.now() < sliceEnd);
					if(!stopped && tried >= total) stopped = all.length > total ? 'limit' : 'done';
					if(opt.onProgress) opt.onProgress(tried, total);
					if(stopped) return done(stopped);
					setTimeout(step, opt.delay);
				} catch(err){ fail(err); }
			}
			step();
		});
	}

	window.dsvCases = {inputs: inputs, search: search, keep: keep};
})();
