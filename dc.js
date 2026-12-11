/* Мини-движок для страниц MedFact: {{ дырки }}, sc-if, sc-for, onClick/onChange, setState. */
(function () {
  var H = {};
  function get(scope, path) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return parseFloat(path);
    var parts = path.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  function esc(v) {
    if (v == null || v === false) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // Разбор шаблона в дерево: строки и блоки sc-if / sc-for
  function parse(src) {
    var re = /<sc-(if|for)\b([^>]*)>|<\/sc-(if|for)>/g, root = { kids: [] }, stack = [root], last = 0, m;
    while ((m = re.exec(src))) {
      stack[stack.length - 1].kids.push(src.slice(last, m.index));
      last = re.lastIndex;
      if (m[1]) {
        var a = m[2], node = { type: m[1], kids: [] };
        var val = /\b(?:value|list)="\{\{\s*([^}]+?)\s*\}\}"/.exec(a);
        node.expr = val ? val[1] : 'false';
        var as = /\bas="([^"]+)"/.exec(a);
        node.as = as ? as[1] : 'item';
        stack[stack.length - 1].kids.push(node);
        stack.push(node);
      } else stack.pop();
    }
    root.kids.push(src.slice(last));
    return root;
  }
  var EV = { onClick: 'click', onChange: 'change', onInput: 'change' };
  function renderText(str, scope) {
    str = str.replace(/\s(on[A-Z]\w*)="\{\{\s*([^}]+?)\s*\}\}"/g, function (_, ev, ex) {
      var fn = get(scope, ex);
      if (typeof fn !== 'function') return '';
      var id = 'h' + (H.n++);
      H.map[id] = fn;
      return ' data-dc-' + (EV[ev] || ev.slice(2).toLowerCase()) + '="' + id + '"';
    });
    return str.replace(/\{\{\s*([^}]+?)\s*\}\}/g, function (_, ex) { return esc(get(scope, ex)); });
  }
  function render(node, scope) {
    var out = '';
    node.kids.forEach(function (k) {
      if (typeof k === 'string') out += renderText(k, scope);
      else if (k.type === 'if') { if (get(scope, k.expr)) out += render(k, scope); }
      else {
        var list = get(scope, k.expr) || [];
        list.forEach(function (it, i) {
          var s = Object.create(scope); s[k.as] = it; s.index = i;
          out += render(k, s);
        });
      }
    });
    return out;
  }
  window.DCLogic = function DCLogic(props) { this.props = props || {}; this.state = {}; };
  DCLogic.prototype.setState = function (p) {
    var self = this;
    this.state = Object.assign({}, this.state, typeof p === 'function' ? p(this.state) : p);
    if (!this._q) { this._q = true; Promise.resolve().then(function () { self._q = false; self._draw(); }); }
  };
  window.DCMount = function (Comp, tplId, rootId) {
    var tree = parse(document.getElementById(tplId).textContent), root = document.getElementById(rootId);
    var c = new Comp({});
    c._draw = function () {
      H.n = 0; H.map = {};
      var html = render(tree, c.renderVals() || {});
      var map = H.map;
      morphdom(root, '<div id="' + rootId + '">' + html + '</div>', {
        onBeforeElUpdated: function (from, to) {
          if (from === document.activeElement && (from.tagName === 'INPUT' || from.tagName === 'TEXTAREA') && from.type !== 'range' && from.type !== 'checkbox') {
            to.value = from.value;
          }
          return true;
        }
      });
      c._map = map;
    };
    function fire(attr, e) {
      var el = e.target.closest ? e.target.closest('[' + attr + ']') : null;
      if (!el || !c._map) return;
      var fn = c._map[el.getAttribute(attr)];
      if (fn) fn({ target: el, currentTarget: el, preventDefault: function () { e.preventDefault(); }, nativeEvent: e });
    }
    document.addEventListener('click', function (e) { fire('data-dc-click', e); });
    document.addEventListener('input', function (e) {
      var t = e.target; if (t.type !== 'checkbox' && t.type !== 'radio' && t.tagName !== 'SELECT') fire('data-dc-change', e);
    });
    document.addEventListener('change', function (e) {
      var t = e.target; if (t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT') fire('data-dc-change', e);
    });
    c._draw();
    if (c.componentDidMount) c.componentDidMount();
  };
})();
