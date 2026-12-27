import test from "node:test";
import assert from "node:assert/strict";
import "./related.js";
import "./check.js";
const { readQuestions, textBlocks, htmlBlocks, checkPage } = globalThis.AnswerCheck;

const h = (text, heading = 2) => ({ text, heading });
const p = (text) => ({ text, heading: 0 });
const one = (question, blocks) => checkPage([question], blocks)[0];
const filler = p("Our friendly team has looked after people for years and is happy to talk. ".repeat(4));

test("finds an answer at the top of its section", () => {
  const r = one("how much does a dental implant cost", [h("Dental implant cost"), p("Usually $3,000 to $5,000 per tooth.")]);
  assert.equal(r.result, "answered");
});

test("flags a cost question with no price", () => {
  const r = one("how much does a dental implant cost", [h("Dental implant cost"), p("The cost of an implant varies. Call us.")]);
  assert.equal(r.result, "vague");
  assert.match(r.next, /price/);
});

test("flags an answer under a long introduction, in its own paragraph or not", () => {
  const answer = "Most people recover from an implant in 7 to 10 days.";
  const q = "how long does it take to recover from an implant";
  assert.equal(one(q, [h("Recovery"), filler, p(answer)]).result, "buried");
  assert.equal(one(q, [h("Recovery"), p(filler.text + answer)]).result, "buried");
  assert.equal(one(q, [h("Recovery"), p(answer), filler]).result, "answered");
});

test("names what a page leaves out", () => {
  const r = one("can i smoke after a dental implant", [h("Dental implants", 1), p("A dental implant replaces a missing tooth.")]);
  assert.equal(r.result, "missing");
  assert.match(r.next, /smoke/);
});

test("does not join words from separate sections into an answer", () => {
  const r = one("does whitening damage enamel", [h("Whitening"), p("Whitening takes an hour."), h("Fillings"), p("Decay can damage enamel.")]);
  assert.notEqual(r.result, "answered");
});

test("matches simple word endings", () => {
  assert.equal(one("is it safe to pull a baby tooth", [h("Baby teeth"), p("Pulling a baby tooth is safe once it is loose.")]).result, "answered");
});

test("reads plain lists and the Search Console Gaps download", () => {
  assert.deepEqual(readQuestions("a b\r\n\r\na b\nc d"), ["a b", "c d"]);
  const csv = '\uFEFF"Query","Impressions"\r\n"what does ""deep cleaning"" mean, really","900"\r\n"\'=x","1"';
  assert.deepEqual(readQuestions(csv), ['what does "deep cleaning" mean, really', "=x"]);
});

test("treats short lines in plain text as headings", () => {
  assert.deepEqual(textBlocks("Recovery\nMost people heal in a week.").map((b) => b.heading), [2, 0]);
});

test("never calls a question answered when the page lacks one of its words", () => {
  const blocks = [h("Dental implants", 1), h("Recovery"), p("Our dental implant team looks after every patient.")];
  const r = one("can i smoke after a dental implant", blocks);
  assert.equal(r.result, "missing");
  assert.match(r.next, /never mentions: smoke/);
});

test("skips links-only lines such as a table of contents", () => {
  const text = (data) => ({ nodeType: 3, data });
  const el = (localName, ...childNodes) => ({ nodeType: 1, localName, childNodes, hasAttribute: () => false });
  const page = el("body",
    el("ul", el("li", el("a", text("Uninstalling")))),
    el("h2", el("a", text("Uninstalling"))),
    el("p", text("Run "), el("a", text("this script")), text(".")));
  assert.deepEqual(htmlBlocks(page), [{ text: "Uninstalling", heading: 2 }, { text: "Run this script.", heading: 0 }]);
});

test("matches words that mean the same", () => {
  const r = one("how do i remove the app", [h("Uninstall the app"), p("Open the menu and press Uninstall.")]);
  assert.notEqual(r.result, "missing");
  assert.match(r.passage, /Uninstall/);
});

test("asks a person to check when a key word has no match, and names the word", () => {
  const r = one("which insurers cover a crown replacement", [h("Crown replacement"), p("We replace a crown in one visit, and most plans cover it.")]);
  assert.equal(r.result, "check");
  assert.match(r.next, /insurers/);
  assert.match(r.passage, /most plans/);
});

test("still says not covered when nothing on the page is close", () => {
  assert.equal(one("what are your opening hours on sunday", [h("Crowns"), p("A crown covers a worn tooth.")]).result, "missing");
});
