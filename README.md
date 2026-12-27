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
| Not covered | The page never uses one of the question's key words, or never uses enough of them together |
| No specifics | It asks for a price, a number or a length of time, and the page gives none |
| Buried | The answer is there, but more than 40 words of its section come first |
| Answered | A matching passage is near the top of its section |

## How well it works

It was tried on 18 questions about two project pages it had not been tuned on, the ripgrep and fzf READMEs. It got the result and the quoted passage right for 16. It never called a question answered when the page did not cover it. That is a small test, and Claude wrote the questions, so read the quoted passage before you change anything.

## Limits

- It matches words, not meaning. If you ask about "price" and the page says "fee", it can miss the answer.
- It cannot tell whether an answer is true.
- English only.
- It does not predict whether Google or an AI assistant will show your page.

## Tests

`node --test test.mjs`

Built with help from Claude.
