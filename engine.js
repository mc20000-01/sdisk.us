/*
 * bbmd.js — hybrid BBCode + Markdown parser
 * Write pages using either syntax, or mix both. See README.md / pages/syntax.bbmd
 * for the full cheat sheet. No deps, ~250 lines, runs client-side.
 */
(function (global) {
  function esc(s) {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function bbmdParse(input) {
    const codeBlocks = [];
    let src = String(input).replace(/\r\n/g, '\n');

    // --- pull out code blocks first so nothing inside them gets touched ---
    src = src.replace(/```(\w*)\n([\s\S]*?)```/g, (m, lang, code) => {
      const html = `<pre class="code-block"${lang ? ` data-lang="${esc(lang)}"` : ''}><code>${esc(code.replace(/\n$/, ''))}</code></pre>`;
      codeBlocks.push(html);
      return `\u0000CB${codeBlocks.length - 1}\u0000`;
    });
    src = src.replace(/\[code\]([\s\S]*?)\[\/code\]/gi, (m, code) => {
      const html = `<pre class="code-block"><code>${esc(code.trim())}</code></pre>`;
      codeBlocks.push(html);
      return `\u0000CB${codeBlocks.length - 1}\u0000`;
    });

    function inline(text) {
      let t = text;
      // inline code
      t = t.replace(/`([^`\n]+)`/g, (m, c) => `<code>${esc(c)}</code>`);
      // images: ![alt](src)  |  [img]src[/img]  |  [img=alt]src[/img]
      t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img alt="$1" src="$2">');
      t = t.replace(/\[img=([^\]]*)\]([^\[]+)\[\/img\]/gi, '<img alt="$1" src="$2">');
      t = t.replace(/\[img\]([^\[]+)\[\/img\]/gi, '<img src="$1">');
      // links: [text](url)  |  [url=link]text[/url]  |  [url]link[/url]
      t = t.replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, '<a href="$1" target="_blank" rel="noopener">$2</a>');
      t = t.replace(/\[url\]([^\[]+)\[\/url\]/gi, '<a href="$1" target="_blank" rel="noopener">$1</a>');
      t = t.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
      // youtube embed
      t = t.replace(/\[youtube\]([^\[]+)\[\/youtube\]/gi, (m, id) =>
        `<span class="embed-yt"><iframe src="https://www.youtube.com/embed/${id.trim()}" frameborder="0" allowfullscreen loading="lazy"></iframe></span>`);
      // bold / italic / underline / strike (bbcode + md)
      t = t.replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>');
      t = t.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      t = t.replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>');
      t = t.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
      t = t.replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>');
      t = t.replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<s>$1</s>');
      t = t.replace(/~~([^~\n]+)~~/g, '<s>$1</s>');
      // color / size
      t = t.replace(/\[color=([#\w]+)\]([\s\S]*?)\[\/color\]/gi, '<span style="color:$1">$2</span>');
      t = t.replace(/\[size=(\d+)\]([\s\S]*?)\[\/size\]/gi, '<span style="font-size:$1px">$2</span>');
      // inline spoiler (single line, no block)
      t = t.replace(/\[spoiler=([^\]]*)\]([\s\S]*?)\[\/spoiler\]/gi, (m, label, c) =>
        `<details class="spoiler"><summary>${esc(label)}</summary>${c}</details>`);
      return t;
    }

    function isBlockStart(line) {
      return (
        /^\u0000CB\d+\u0000$/.test(line.trim()) ||
        /^\s*$/.test(line) ||
        /^#{1,6}\s+/.test(line) ||
        /^\[h[1-6]\]/i.test(line) ||
        /^(-{3,}|\*{3,}|_{3,})\s*$/.test(line) ||
        /^\[hr\]/i.test(line) ||
        /^>\s?/.test(line) ||
        /^\[quote/i.test(line) ||
        /^\[spoiler(?:=[^\]]*)?\]\s*$/i.test(line) ||
        /^\[\/(quote|spoiler|center|right|list)\]/i.test(line) ||
        /^(\s*)[-*+]\s+/.test(line) ||
        /^(\s*)\d+\.\s+/.test(line) ||
        /^\[list(=1)?\]/i.test(line) ||
        /^\[center\]/i.test(line) ||
        /^\[right\]/i.test(line)
      );
    }

    function parseBlocks(text) {
      const lines = text.split('\n');
      const out = [];
      let listStack = [];
      let i = 0;

      function closeLists() {
        while (listStack.length) out.push(listStack.pop() === 'ol' ? '</ol>' : '</ul>');
      }

      while (i < lines.length) {
        const line = lines[i];

        if (/^\u0000CB\d+\u0000$/.test(line.trim())) { closeLists(); out.push(line.trim()); i++; continue; }
        if (/^\s*$/.test(line)) { closeLists(); i++; continue; }

        let m;
        if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
          closeLists(); const lvl = m[1].length;
          out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`); i++; continue;
        }
        if ((m = line.match(/^\[h([1-6])\](.*)\[\/h\1\]\s*$/i))) {
          closeLists();
          out.push(`<h${m[1]}>${inline(m[2])}</h${m[1]}>`); i++; continue;
        }
        if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line) || /^\[hr\]\s*$/i.test(line)) {
          closeLists(); out.push('<hr>'); i++; continue;
        }
        if (/^>\s?/.test(line)) {
          closeLists();
          const buf = [];
          while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, '')); i++; }
          out.push(`<blockquote>${parseBlocks(buf.join('\n'))}</blockquote>`);
          continue;
        }
        if ((m = line.match(/^\[quote(?:=([^\]]*))?\]\s*$/i))) {
          closeLists(); const buf = []; i++;
          while (i < lines.length && !/^\[\/quote\]\s*$/i.test(lines[i])) { buf.push(lines[i]); i++; }
          i++;
          out.push(`<blockquote>${m[1] ? `<cite>${esc(m[1])}</cite>` : ''}${parseBlocks(buf.join('\n'))}</blockquote>`);
          continue;
        }
        if ((m = line.match(/^\[spoiler(?:=([^\]]*))?\]\s*$/i))) {
          closeLists(); const buf = []; i++;
          while (i < lines.length && !/^\[\/spoiler\]\s*$/i.test(lines[i])) { buf.push(lines[i]); i++; }
          i++;
          out.push(`<details class="spoiler"><summary>${m[1] ? esc(m[1]) : 'spoiler'}</summary>${parseBlocks(buf.join('\n'))}</details>`);
          continue;
        }
        if (/^\[center\]\s*$/i.test(line)) {
          closeLists(); const buf = []; i++;
          while (i < lines.length && !/^\[\/center\]\s*$/i.test(lines[i])) { buf.push(lines[i]); i++; }
          i++;
          out.push(`<div class="align-center">${parseBlocks(buf.join('\n'))}</div>`);
          continue;
        }
        if (/^\[right\]\s*$/i.test(line)) {
          closeLists(); const buf = []; i++;
          while (i < lines.length && !/^\[\/right\]\s*$/i.test(lines[i])) { buf.push(lines[i]); i++; }
          i++;
          out.push(`<div class="align-right">${parseBlocks(buf.join('\n'))}</div>`);
          continue;
        }
        if ((m = line.match(/^\[list(=1)?\]\s*$/i))) {
          const type = m[1] ? 'ol' : 'ul';
          out.push(type === 'ul' ? '<ul>' : '<ol>'); i++;
          while (i < lines.length && !/^\[\/list\]\s*$/i.test(lines[i])) {
            if (lines[i].trim()) out.push(`<li>${inline(lines[i].replace(/^\s*\[\*\]\s?/, ''))}</li>`);
            i++;
          }
          i++;
          out.push(type === 'ul' ? '</ul>' : '</ol>');
          continue;
        }
        if ((m = line.match(/^(\s*)[-*+]\s+(.*)$/))) {
          if (listStack[listStack.length - 1] !== 'ul') { closeLists(); out.push('<ul>'); listStack.push('ul'); }
          out.push(`<li>${inline(m[2])}</li>`); i++; continue;
        }
        if ((m = line.match(/^(\s*)\d+\.\s+(.*)$/))) {
          if (listStack[listStack.length - 1] !== 'ol') { closeLists(); out.push('<ol>'); listStack.push('ol'); }
          out.push(`<li>${inline(m[2])}</li>`); i++; continue;
        }

        // paragraph: gather consecutive plain lines
        closeLists();
        const buf = [line]; i++;
        while (i < lines.length && lines[i].trim() !== '' && !isBlockStart(lines[i])) { buf.push(lines[i]); i++; }
        out.push(`<p>${inline(buf.join('\n'))}</p>`);
      }
      closeLists();
      return out.join('\n');
    }

    let html = parseBlocks(src);
    html = html.replace(/\u0000CB(\d+)\u0000/g, (m, idx) => codeBlocks[+idx]);
    return html;
  }

  global.BBMD = { parse: bbmdParse };
})(typeof window !== 'undefined' ? window : globalThis);
