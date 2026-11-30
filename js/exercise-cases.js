/*
 * Exercise pages: the small inputs that the counterexample search tries (see the design document).
 *
 * window.dsvCases.inputs({inputs: {name: genSpec}}) lists the cases in the order the search tries them: by size
 * (the sum of the inputs' sizes: letters, nodes, cells; a number counts 0), ties by the order of the keys of
 * `inputs` (the first key changes slowest) and each generator's own order (shorter first, then in the order of
 * its letters / values). At most CASE_LIMIT cases come back, and no more than that are ever generated.
 *   Case = {size, args: {name: Arg}}
 *   Arg  = {kind, data, show(lang), code(varName), build()}
 * data is the plain JSON of the input; show is what the student reads; code is the Düğüm that builds the input
 * for the animated run; build() makes the program value, fresh on every call (it uses the engine's Node and
 * TrieNode, and sets the page's own array or matrix and its length variable).
 *
 * Generator specs: {type:'text', letters, max, min?}  {type:'list', values, max, min?, sorted?, cycle?, counting?}
 * {type:'array', name, n, values, max, min?, sorted?}  {type:'number', values}  {type:'matrix', name, fills}
 * {type:'tree', max}  {type:'ops', max, values}  {type:'trie', words, max}  {type:'given', items, as}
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

	var WORDS = {
		emptyList: {tr: 'boş liste', en: 'empty list', de: 'leere Liste'},
		emptyTree: {tr: 'boş ağaç', en: 'empty tree', de: 'leerer Baum'},
		noCalls: {tr: 'çağrı yok', en: 'no calls', de: 'keine Aufrufe'},
		node: {tr: 'düğüm', en: 'node', de: 'Knoten'}
	};
	function word(key, lang){ return WORDS[key][lang] || WORDS[key].en; }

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

	function makeArg(kind, data, spec){
		var arg = {kind: kind, data: data};
		arg.show = function(lang){
			switch(kind){
				case 'text': return '"' + data + '"';
				case 'list':
					if(!data.values.length) return word('emptyList', lang);
					var s = data.values.join(' → ');
					return data.cycleTo === null ? s : s + ' ↩ ' + word('node', lang) + ' ' + (data.cycleTo + 1);
				case 'array': return spec.name + ' = [' + data.join(', ') + ']';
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
				case 'array':
					data.forEach(function(x, j){ out.push(spec.name + '[' + j + '] = ' + x + '\n'); });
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
					var arr = window[spec.name], size = Math.max(spec.max || 0, data.length, Number(arr && arr.length) || 0);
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

	window.dsvCases = {inputs: inputs};
})();
