/* Quote anchors: no line-number fallback. Shared by the preview and regression tests. */
(function (root) {
  function normalize(text) { return text.replace(/\s+/g, ' ').trim(); }
  function locate(text, comment) {
    const quote = normalize(comment.selectedText || '');
    const haystack = normalize(text);
    if (!quote) return { status: 'missing' };
    const matches = [];
    let pos = haystack.indexOf(quote);
    while (pos !== -1) {
      matches.push(pos);
      pos = haystack.indexOf(quote, pos + 1);
    }
    if (!matches.length) return { status: 'missing' };
    if (matches.length === 1) return { status: 'matched', start: matches[0], end: matches[0] + quote.length };
    const prefix = normalize(comment.prefix || '');
    const suffix = normalize(comment.suffix || '');
    const scored = matches.map(start => {
      const before = haystack.slice(0, start).trimEnd();
      const after = haystack.slice(start + quote.length).trimStart();
      let score = 0;
      for (let i = 1; i <= prefix.length && i <= before.length; i++) {
        if (prefix[prefix.length - i] !== before[before.length - i]) break;
        score++;
      }
      for (let i = 0; i < suffix.length && i < after.length; i++) {
        if (suffix[i] !== after[i]) break;
        score++;
      }
      return { start, score };
    }).sort((a, b) => b.score - a.score);
    if (scored[0].score < 8 || scored[0].score === scored[1].score) return { status: 'ambiguous' };
    return { status: 'matched', start: scored[0].start, end: scored[0].start + quote.length };
  }
  const api = { normalize, locate };
  if (typeof module !== 'undefined') module.exports = api;
  else root.QuoteAnchors = api;
})(typeof window !== 'undefined' ? window : globalThis);
