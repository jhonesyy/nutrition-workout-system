/* NutriFit safe Markdown renderer (no dependencies, XSS-safe).
 * - Normalizes UTF-8 / reverses obvious mojibake.
 * - Un-escapes double-escaped Markdown (\*, \*\*, \_, \_, etc.).
 * - Escapes HTML first, then emits ONLY a fixed safe tag set.
 * - Headings, bold, italic, inline code, fenced code, lists, tables, paragraphs.
 * Never injects unsanitized AI HTML. */
(function () {
  'use strict';

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Common UTF-8-as-Latin1/CP1252 mojibake sequences -> intended character.
  var MOJIBAKE = [
    ['â€¢', '•'], ['â€¢', '•'], ['â€“', '–'], ['â€”', '—'],
    ['â€™', '’'], ['â€˜', '‘'], ['â€œ', '“'], ['â€\u009d', '”'], ['â€\u009c', '“'],
    ['â€¦', '…'], ['â€°', '‰'], ['â€ ', '†'], ['â€‡', '‡'], ['â€‹', '‹'], ['â€º', '›'],
    ['Ã©', 'é'], ['Ã¨', 'è'], ['Ã¡', 'á'], ['Ã ', 'à'], ['Ã±', 'ñ'], ['Ã¼', 'ü'], ['Ã¶', 'ö'], ['Ã¤', 'ä'],
    ['Ã‰', 'É'], ['Ã', 'Á'], ['Ã‘', 'Ñ'], ['Â ', ' '], ['Â', '']
  ];

  function fixEncoding(t) {
    let s = String(t == null ? '' : t);
    s = s.replace(/^﻿/, '').replace(/^\uFEFF/, ''); // strip BOM
    s = s.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (typeof s.normalize === 'function') s = s.normalize('NFC');
    for (var i = 0; i < MOJIBAKE.length; i++) { s = s.split(MOJIBAKE[i][0]).join(MOJIBAKE[i][1]); }
    // Unescape HTML entities (still re-escaped safely afterwards).
    s = s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
         .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'");
    return s;
  }

  function unescapeMarkdown(t) {
    // Turn double-escaped Markdown into real Markdown. e.g. \*\* -> ** , \* -> * , \_ -> _
    return String(t).replace(/\\([\\`*_[\]()#+\-.!>|{}~])/g, '$1');
  }

  // Inline formatting on already HTML-escaped text.
  function renderInline(escaped) {
    var s = escaped;
    // inline code first (protect contents from further formatting)
    var codes = [];
    s = s.replace(/`([^`]+)`/g, function (_, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    // bold then italic (escaped text contains no real < > & " but * _ ` ~ are intact)
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^_])_([^_\s][^_]*?)_/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    // restore inline code
    s = s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return '<code>' + codes[+i] + '</code>'; });
    return s;
  }

  function splitRow(line) {
    var t = line.trim();
    if (t.charAt(0) === '|') t = t.slice(1);
    if (t.charAt(t.length - 1) === '|') t = t.slice(0, -1);
    return t.split('|').map(function (c) { return c.trim(); });
  }

  function isTableSep(line) {
    return /^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.indexOf('-') !== -1;
  }

  function renderBlocks(escapedText) {
    var lines = escapedText.split('\n');
    var out = [];
    var i = 0;

    function flushList(items, ordered) {
      if (!items.length) return;
      var tag = ordered ? 'ol' : 'ul';
      out.push('<' + tag + '>' + items.map(function (it) { return '<li>' + renderInline(it) + '</li>'; }).join('') + '</' + tag + '>');
    }

    while (i < lines.length) {
      var line = lines[i];

      // fenced code
      if (/^\s*```/.test(line)) {
        var code = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++; // closing fence
        out.push('<pre><code>' + code.join('\n') + '</code></pre>');
        continue;
      }

      // heading
      var h = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
      if (h) { var lvl = h[1].length; out.push('<h' + lvl + '>' + renderInline(h[2].trim()) + '</h' + lvl + '>'); i++; continue; }

      // table: header + separator + rows
      if (line.indexOf('|') !== -1 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        var header = splitRow(line);
        i += 2;
        var rows = [];
        while (i < lines.length && lines[i].indexOf('|') !== -1 && lines[i].trim() !== '') { rows.push(splitRow(lines[i])); i++; }
        var thead = '<thead><tr>' + header.map(function (c) { return '<th>' + renderInline(c) + '</th>'; }).join('') + '</tr></thead>';
        var tbody = '<tbody>' + rows.map(function (r) {
          return '<tr>' + r.map(function (c) { return '<td>' + renderInline(c) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody>';
        out.push('<div class="md-table-wrap"><table class="md-table">' + thead + tbody + '</table></div>');
        continue;
      }

      // unordered list
      if (/^\s*[-*+]\s+/.test(line)) {
        var ul = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) { ul.push(lines[i].replace(/^\s*[-*+]\s+/, '')); i++; }
        flushList(ul, false); continue;
      }

      // ordered list
      if (/^\s*\d+[.)]\s+/.test(line)) {
        var ol = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { ol.push(lines[i].replace(/^\s*\d+[.)]\s+/, '')); i++; }
        flushList(ol, true); continue;
      }

      // blank
      if (line.trim() === '') { i++; continue; }

      // paragraph (gather until blank or block start)
      var para = [line]; i++;
      while (i < lines.length && lines[i].trim() !== '' &&
             !/^\s*```/.test(lines[i]) &&
             !/^\s{0,3}#{1,6}\s+/.test(lines[i]) &&
             !/^\s*[-*+]\s+/.test(lines[i]) &&
             !/^\s*\d+[.)]\s+/.test(lines[i]) &&
             !(lines[i].indexOf('|') !== -1 && i + 1 < lines.length && isTableSep(lines[i + 1]))) {
        para.push(lines[i]); i++;
      }
      out.push('<p>' + renderInline(para.join('\n')).replace(/\n/g, '<br>') + '</p>');
    }
    return out.join('\n');
  }

  function render(markdownText) {
    var fixed = unescapeMarkdown(fixEncoding(markdownText));
    var escaped = escapeHtml(fixed);
    return renderBlocks(escaped);
  }

  function renderInlineSafe(text) { return renderInline(escapeHtml(unescapeMarkdown(fixEncoding(text)))); }

  window.NutriFitMarkdown = { render: render, renderInline: renderInlineSafe, escapeHtml: escapeHtml, fixEncoding: fixEncoding };
})();
