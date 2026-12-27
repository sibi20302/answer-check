# Answer Check

See which questions your page answers, buries or misses.

People ask search engines and AI assistants full questions. A page can rank for a question without ever answering it. This tool shows where that happens, so you know what to write next.

## Use it

1. Download this repo and open `index.html`. There is nothing to install.
2. Click **Try a sample**, or add your own questions and page.

To find the questions, start with [Search Console Gaps](https://github.com/sibi20302/search-console-gaps). Its download works here as is.

Your page is read in your browser and never uploaded.

## What it tells you

| Result | Meaning |
|---|---|
| Not covered | Nothing on the page is close to the question |
| No specifics | It asks for a price, a number or a length of time, and the page gives none |
| Check this | A likely passage, but part of the question has no match. Read it and decide |
| Buried | The answer is there, but more than 40 words of its section come first |
| Answered | A matching passage is near the top of its section |

Words with the same everyday meaning count as a match, so "remove" finds "uninstall".

## How well it works

Measured on [SQuAD 2.0](https://github.com/rajpurkar/SQuAD-explorer), a public set of questions people wrote about Wikipedia articles. Settings were chosen on half of the articles. These results are from the other half.

| 2,879 questions the page does answer | First version | Now |
|---|---|---|
| Wrongly says "Not covered" | 59% | 11% |
| Shows the passage with the answer | 37% | 75% |
| Points to the wrong passage | 4% | 14% |

About half of the right passages now come back as "Check this", not "Answered".

- **Questions about another subject (2,334):** it says "Not covered" for 94% and "Answered" for under 1%.
- **Trick questions (3,069):** these reuse the page's own words to ask something it never says. It still calls 37% of them "Answered", against 39% before.

So trust "Not covered" as a to-do list, and read the passage before you trust "Answered".

An earlier version of this page reported 16 out of 18. That test was too small, and Claude wrote its questions. The larger one showed the real gap.

To repeat it, download `dev-v2.0.json` and run `node benchmark.mjs dev-v2.0.json`.

## Limits

- It compares words and their synonyms. It doesn't understand sentences, which is why trick questions fool it.
- The benchmark uses encyclopedia articles. Sales and help pages may score differently.
- It cannot tell whether an answer is true.
- English only.
- It does not predict whether Google or an AI assistant will show your page.

## Tests

`node --test test.mjs`

`related.js` holds the synonyms. It is made from [WordNet](https://wordnet.princeton.edu) by `build-related.mjs`, plus a short handwritten list, and carries WordNet's licence.

Built with help from Claude.
