// Checks whether a page answers a list of questions, by matching words and their synonyms.
(() => {
  const RESULTS = {
    answered: "Answered",
    buried: "Buried",
    vague: "No specifics",
    check: "Check this",
    missing: "Not covered",
  };
  // Share of a question's key words that a passage must match. Set on half of the benchmark (see README).
  const CLEAR = 0.9; // enough to say the page answers it
  const POSSIBLE = 0.4; // enough to show the passage and ask a person to check
  const SAME_MEANING = 0.8; // what a synonym counts for, next to 1 for the word itself
  const BY_COMMONNESS = [1, 0.75, 0.5, 0.3]; // rare words first; common ones say less about the subject
  const MAX_LEAD = 40; // Words allowed before the answer in its section.

  const STOP = new Set(("a an and any are as at be been being but by can could did do does for from get gets getting had has have " +
    "how i if in into is it its me my of on or our really should so some than that the their them then there these they this to " +
    "was we were what when where which who why will with would you your much many long take takes cost costs price prices " +
    "average typically usually need best after before use " +
    // words that shape a question but say nothing about its subject
    "kind kinds type types sort example examples name names named called call term word known located many some other others " +
    "certain various different general main major mostly primarily generally often also only same such whose whom happen happened occur occurred " +
    "considered consider refer refers referred describe described thing things something someone anyone").split(" "));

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

  // Words with the same everyday meaning, and how common each word is (see build-related.mjs).
  const related = globalThis.AnswerCheckRelated ?? { near: "", common: [] };
  const near = new Map(related.near.split("\n").filter(Boolean).map((line) => { const [word, ...rest] = line.split(" "); return [word, rest]; }));
  const common = new Map(related.common.flatMap((list, i) => list.split(" ").map((s) => [s, i + 1])));
  // 1 for the word itself, a little less for a word that means the same, 0 for neither.
  const match = (s, set) => (set.has(s) ? 1 : near.get(s)?.some((n) => set.has(n)) ? SAME_MEANING : 0);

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
    // Words in the page title fit every section, so they say nothing about which one answers.
    const narrow = all.filter(([s]) => !title.has(s));
    const keys = narrow.length ? narrow : all;
    const absent = keys.filter(([s]) => !match(s, page)).map(([, w]) => w);
    // Rare words say more about where the answer is than words found all over the page.
    const weight = new Map(keys.map(([s]) => {
      const spread = Math.max(1, list.filter((p) => match(s, p.seen)).length);
      return [s, BY_COMMONNESS[common.get(s) ?? 0] / Math.log2(1 + spread)];
    }));
    const total = keys.reduce((sum, [s]) => sum + weight.get(s), 0);
    const kind = KINDS.find((k) => k.ask.test(question));
    let best = null;
    for (const p of list) {
      const specific = kind ? kind.has.test(p.text) : false;
      if (!specific && !keys.some(([s]) => match(s, p.own))) continue;
      const cover = keys.reduce((sum, [s]) => sum + match(s, p.seen) * weight.get(s), 0) / (total || 1);
      const score = cover + (specific ? 0.3 : 0);
      if (!best || score > best.score) best = { ...p, cover, score, specific };
    }
    const missing = keys.filter(([s]) => !best || !match(s, best.seen)).map(([, w]) => w);
    const none = { question, result: "missing", passage: "", heading: "" };
    if (!all.length) return { ...none, next: "Too general to check" };
    if (!best || best.cover < POSSIBLE)
      return { ...none, next: absent.length ? `Add this. The page never mentions: ${absent.join(", ")}`
        : `Add a section on this. These words are never in one passage: ${keys.map(([, w]) => w).join(", ")}` };
    const found = { question, passage: best.text, heading: best.heading };
    if (absent.length || best.cover < CLEAR)
      return { ...found, result: "check", next: missing.length ? `This may answer it, but the passage never mentions: ${missing.join(", ")}`
        : "This may answer it in other words" };
    if (kind && !best.specific) return { ...found, result: "vague", next: `Give an actual ${kind.name}` };
    const lead = best.before + (kind ? words(best.text.slice(0, best.text.search(kind.has))).length : 0);
    if (lead > MAX_LEAD) return { ...found, result: "buried", next: `Move this up. ${lead} words come before it in its section` };
    return { ...found, result: "answered", next: missing.length ? `Check that it also covers: ${missing.join(", ")}` : "" };
  }

  const ORDER = Object.keys({ missing: 1, vague: 1, check: 1, buried: 1, answered: 1 });
  function checkPage(questions, blocks) {
    const context = {
      list: passages(blocks),
      title: stems(blocks.find((b) => b.heading === 1)?.text ?? ""),
      page: stems(blocks.map((b) => b.text).join(" ")),
    };
    return questions.map((q) => checkQuestion(q, context)).sort((a, b) => ORDER.indexOf(a.result) - ORDER.indexOf(b.result));
  }

  globalThis.AnswerCheck = { RESULTS, stem, words, readQuestions, textBlocks, htmlBlocks, checkPage };
})();
