// Measures the checker on SQuAD 2.0: questions that other people wrote about Wikipedia articles.
// Download dev-v2.0.json from https://github.com/rajpurkar/SQuAD-explorer/tree/master/dataset
// Run: node benchmark.mjs path/to/dev-v2.0.json [tune|test]
// Settings were chosen on the "tune" half. Report the "test" half.
import { readFileSync } from "node:fs";
import "./related.js";
import "./check.js";
const { checkPage } = globalThis.AnswerCheck;

const [, , path, half = "test"] = process.argv;
const articles = JSON.parse(readFileSync(path, "utf8")).data.filter((_, i) => i % 2 === (half === "tune" ? 0 : 1));
const clean = (text) => text.toLowerCase().replace(/\s+/g, " ").trim();
const groups = {};
const count = (group, key) => {
  groups[group] ??= {};
  groups[group][key] = (groups[group][key] ?? 0) + 1;
};
const verdict = (r) => (r.result === "buried" ? "answered" : r.result);

articles.forEach((article, i) => {
  const blocks = [{ text: article.title.replace(/_/g, " "), heading: 1 }, ...article.paragraphs.map((p) => ({ text: p.context, heading: 0 }))];
  const answers = new Map(), trick = new Set();
  for (const q of article.paragraphs.flatMap((p) => p.qas)) {
    if (q.is_impossible) trick.add(q.question.trim());
    else if (!answers.has(q.question.trim())) answers.set(q.question.trim(), q.answers.map((a) => clean(a.text)));
  }
  const next = articles[(i + 1) % articles.length].paragraphs.flatMap((p) => p.qas).filter((q) => !q.is_impossible);
  const elsewhere = new Set(next.slice(0, 150).map((q) => q.question.trim()));

  for (const r of checkPage([...answers.keys()], blocks)) {
    const right = answers.get(r.question).some((a) => clean(r.passage).includes(a));
    count("The page answers it", verdict(r) + (r.passage ? (right ? ", right passage" : ", wrong passage") : ""));
  }
  for (const r of checkPage([...trick], blocks)) count("Trick question, no answer on the page", verdict(r));
  for (const r of checkPage([...elsewhere], blocks)) count("Question about another subject", verdict(r));
});

for (const [group, results] of Object.entries(groups)) {
  const total = Object.values(results).reduce((a, b) => a + b);
  console.log(`\n${group} (${total})`);
  for (const [key, n] of Object.entries(results).sort((a, b) => b[1] - a[1])) console.log(`  ${((100 * n) / total).toFixed(1).padStart(5)}%  ${key}`);
}
