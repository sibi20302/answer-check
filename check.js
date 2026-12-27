// Checks whether a page answers a list of questions, by matching words.
(() => {
  const RESULTS = {
    answered: "Answered",
    buried: "Buried",
    vague: "No specifics",
    missing: "Not covered",
  };
  const MIN_COVER = 0.7; // Share of a question's key words that a passage must contain.
  const MAX_LEAD = 40; // Words allowed before the answer in its section.

  const STOP = new Set(("a an and any are as at be been being but by can could did do does for from get gets getting had has have " +
    "how i if in into is it its me my of on or our really should so some than that the their them then there these they this to " +
    "was we were what when where which who why will with would you your much many long take takes cost costs price prices " +
    "average typically usually need best after before use").split(" "));

  // What a real answer to this kind of question has to contain.
  const KINDS = [
    { name: "price", ask: /\bhow much\b.*\b(costs?|charge|pay|price|fee)\b|\b(cost|price|fee)s? (of|for)\b|^how much (is|are)\b/i,
      has: /[$€£₹¥]\s?\d|\d[\d,.]*\s?(dollars?|usd|euros?|eur|pounds?|gbp|rupees?|inr|lakhs?|crores?)\b/i },
    { name: "length of time", ask: /\bhow long (do|does|did|will|until|before|after|should|can|to)\b|\bhow many (minutes|hours|days|weeks|months|years)\b/i,
      has: /\b(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|few|several)\b[^.]{0,20}\b(second|minute|hour|day|week|month|year)s?\b/i },
    { name: "number", ask: /\bhow many\b/i, has: /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i },
  ];

  const stem = (w) => (w.length > 3 ? w.replace(/^(.{5,})ly$/, "$1").replace(/(ies|ing|ed|es|s|y|e)$/, "").replace(/([^aeiouls])\1$/, "$1") : w);
  const words = (text) => text.toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];
  const stems = (text) => new Set(words(text).map(stem));

  // One question per line, or a CSV whose first column is "Query".
  function readQuestions(text) {
    const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const isCsv = /^"?(query|top queries)"?\s*,/i.test(lines[0] ?? "");
    const list = isCsv
      ? lines.slice(1).map((l) => {
          const quoted = l.match(/^"((?:[^"]|"")*)"/);
          return (quoted ? quoted[1].replace(/""/g, '"') : l.split(",")[0]).replace(/^'(?=[=+\-@])/, "").trim();
        })
      : lines;
    return [...new Set(list.filter(Boolean))];
  }

  // Plain text: a short line with no closing punctuation is treated as a heading.
  const textBlocks = (text) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    .map((l) => ({ text: l, heading: words(l).length <= 12 && !/[.!:;,]$/.test(l) ? 2 : 0 }));

  const SKIP = new Set(["script", "style", "noscript", "template", "svg", "nav", "footer", "form", "iframe", "head"]);
  const INLINE = new Set(("a abbr b bdi cite code data em font i kbd label mark q s small span strong sub sup td th time u var").split(" "));

  function htmlBlocks(root) {
    const blocks = [];
    let text = "", heading = 0, plain = false;
    const flush = () => {
      const t = text.replace(/\s+/g, " ").trim();
      // A line that is only a link is a menu or a table of contents, not an answer.
      if (t && (heading || plain)) blocks.push({ text: t, heading });
      text = "";
      plain = false;
    };
    (function walk(node, linked) {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          text += child.data;
          if (!linked && /[\p{L}\p{N}]/u.test(child.data)) plain = true;
        }
        if (child.nodeType !== 1) continue;
        const tag = child.localName;
        if (SKIP.has(tag) || child.hasAttribute("hidden")) continue;
        if (tag === "br") text += " ";
        else if (INLINE.has(tag)) {
          walk(child, linked || tag === "a");
          if (tag === "td" || tag === "th") text += " ";
        } else {
          flush();
          const outer = heading;
          heading = /^h[1-6]$/.test(tag) ? Number(tag[1]) : heading;
          walk(child, linked);
          flush();
          heading = outer;
        }
      }
    })(root, false);
    return blocks;
  }

  // Every passage, with its heading and how many words of its section come first.
  function passages(blocks) {
    let heading = "", before = 0;
    const out = [];
    for (const b of blocks) {
      if (b.heading) { heading = b.text; before = 0; continue; }
      out.push({ text: b.text, heading, before, own: stems(b.text), seen: stems(`${heading} ${b.text}`) });
      before += words(b.text).length;
    }
    return out;
  }

  function checkQuestion(question, { list, title, page }) {
    const all = [...new Map(words(question).filter((w) => !STOP.has(w)).map((w) => [stem(w), w]))];
    const absent = all.filter(([s]) => !page.has(s)).map(([, w]) => w);
    // Words in the page title fit every section, so they say nothing about which one answers.
    const narrow = all.filter(([s]) => !title.has(s));
    const keys = narrow.length ? narrow : all;
    // Rare words say more about where the answer is than words found all over the page.
    const weight = new Map(keys.map(([s]) => [s, 1 / Math.log2(1 + Math.max(1, list.filter((p) => p.seen.has(s)).length))]));
    const total = keys.reduce((sum, [s]) => sum + weight.get(s), 0);
    const kind = KINDS.find((k) => k.ask.test(question));
    let best = null;
    for (const p of list) {
      const specific = kind ? kind.has.test(p.text) : false;
      if (!specific && !keys.some(([s]) => p.own.has(s))) continue;
      const cover = keys.reduce((sum, [s]) => sum + (p.seen.has(s) ? weight.get(s) : 0), 0) / (total || 1);
      const score = cover + (specific ? 0.3 : 0);
      if (!best || score > best.score) best = { ...p, cover, score, specific };
    }
    const missing = keys.filter(([s]) => !best?.seen.has(s)).map(([, w]) => w);
    const none = { question, result: "missing", passage: "", heading: "" };
    if (!all.length) return { ...none, next: "Too general to check" };
    if (absent.length) return { ...none, next: `Add this. The page never mentions: ${absent.join(", ")}` };
    if (!best || best.cover < MIN_COVER)
      return { ...none, next: `Add a section on this. These words are never in one passage: ${keys.map(([, w]) => w).join(", ")}` };
    const found = { question, passage: best.text, heading: best.heading };
    if (kind && !best.specific) return { ...found, result: "vague", next: `Give an actual ${kind.name}` };
    const lead = best.before + (kind ? words(best.text.slice(0, best.text.search(kind.has))).length : 0);
    if (lead > MAX_LEAD) return { ...found, result: "buried", next: `Move this up. ${lead} words come before it in its section` };
    return { ...found, result: "answered", next: missing.length ? `Check that it also covers: ${missing.join(", ")}` : "" };
  }

  const ORDER = Object.keys({ missing: 1, vague: 1, buried: 1, answered: 1 });
  function checkPage(questions, blocks) {
    const context = {
      list: passages(blocks),
      title: stems(blocks.find((b) => b.heading === 1)?.text ?? ""),
      page: stems(blocks.map((b) => b.text).join(" ")),
    };
    return questions.map((q) => checkQuestion(q, context)).sort((a, b) => ORDER.indexOf(a.result) - ORDER.indexOf(b.result));
  }

  globalThis.AnswerCheck = { RESULTS, words, readQuestions, textBlocks, htmlBlocks, checkPage };
})();
