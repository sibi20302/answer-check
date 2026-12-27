// Builds related.js from WordNet: words that share an everyday meaning, and how common each word is.
// Run: npm install --no-save wordnet-db@3.1.14 && node build-related.mjs
import { readFileSync, writeFileSync } from "fs"; import { createRequire } from "module"; import { dirname, join } from "path";
import "./check.js";
const dict = process.argv[2] ?? join(dirname(createRequire(import.meta.url).resolve("wordnet-db/package.json")), "dict");
const { stem } = globalThis.AnswerCheck;
const plain = /^[a-z]{3,}$/;
const SENSES = 2; // only a word's main senses, so "bank" never means "slope";

const uses = new Map(); // word -> times it was seen in WordNet's tagged texts
for (const line of readFileSync(join(dict, "index.sense"), "utf8").split("\n")) {
  const [key, , , count] = line.split(" ");
  const word = key.split("%")[0];
  if (plain.test(word)) uses.set(word, (uses.get(word) ?? 0) + Number(count));
}
const near = new Map(); // word -> words
const link = (a, b) => { const x = stem(a), y = stem(b); if (x === y) return; for (const [p, q] of [[x, y], [y, x]]) near.set(p, (near.get(p) ?? new Set()).add(q)); };
for (const part of ["noun", "verb", "adj", "adv"]) {
  const main = new Map();
  for (const line of readFileSync(join(dict, `index.${part}`), "utf8").split("\n")) {
    const f = line.trim().split(" ");
    if (!plain.test(f[0])) continue;
    const count = Number(f[2]);
    main.set(f[0], new Set(f.slice(-count).slice(0, SENSES)));
  }
  for (const line of readFileSync(join(dict, `data.${part}`), "utf8").split("\n")) {
    if (!/^\d{8} /.test(line)) continue;
    const f = line.split(" "), id = f[0], n = parseInt(f[3], 16);
    const members = []; for (let i = 0; i < n; i++) members.push(f[4 + i * 2].replace(/\(.*/, ""));
    const good = members.filter((w) => plain.test(w) && main.get(w)?.has(id) && (uses.get(w) ?? 0) > 0);
    for (let i = 0; i < good.length; i++) for (let j = i + 1; j < good.length; j++) link(good[i], good[j]);
  }
}
const IRREGULAR = "go went gone,write wrote written,fall fell fallen,rise rose risen,grow grew grown,begin began begun,become became,build built,buy bought,bring brought,think thought,teach taught,catch caught,fight fought,seek sought,sell sold,tell told,hold held,find found,lead led,leave left,lose lost,make made,mean meant,meet met,pay paid,say said,send sent,sit sat,speak spoke spoken,spend spent,stand stood,take took taken,wear wore worn,win won,break broke broken,choose chose chosen,draw drew drawn,drink drank drunk,drive drove driven,eat ate eaten,fly flew flown,forget forgot forgotten,freeze froze frozen,give gave given,hide hid hidden,know knew known,ride rode ridden,ring rang rung,run ran,see saw seen,shake shook shaken,show shown,sing sang sung,sink sank sunk,steal stole stolen,swim swam swum,throw threw thrown,wake woke woken,feed fed,feel felt,keep kept,sleep slept,get got gotten,come came,do did done,shoot shot,strike struck,bear bore born,bite bit bitten,hear heard,child children,man men,woman women,foot feet,tooth teeth,person people,mouse mice,life lives,die dead death,choose choice,lose loss,grow growth,weigh weight,high height,long length,strong strength,wide width,deep depth,hot heat,fly flight,sell sale,marry marriage,receive receipt,sick illness ill";
const EVERYDAY = "price cost fee charge rate,buy purchase order,remove delete uninstall erase,cancel stop end,refund return reimburse,doctor physician dentist,car vehicle auto,phone telephone mobile call,email mail,job career occupation profession work,house home,big large huge,small little tiny,start begin launch,finish complete end,fix repair mend,help support assist,fast quick rapid speed,cheap affordable inexpensive,expensive costly,safe safety secure,pain hurt painful sore ache,heal recover recovery,kid child baby infant,film movie,shop store,country nation,city town,area region zone,reason cause why,result effect outcome,make create produce build,named called known,near close nearby,color colour,center centre,theater theatre,organize organise,license licence,allow permit let,need require must,show display,change modify edit alter,choose select pick,contain include,free gratis,ship deliver delivery shipping,setup install configure,log login signin,company firm business,student pupil,teacher instructor,law legal,money cash,often frequently,rarely seldom,usually typically";
for (const list of [IRREGULAR, EVERYDAY]) for (const group of list.split(",")) { const g = group.split(" "); g.forEach((a, i) => g.slice(i + 1).forEach((b) => link(a, b))); }

const common = {}; // stem -> 1, 2 or 3 for common words, which say less about the subject
const byStem = new Map(); for (const [w, c] of uses) byStem.set(stem(w), (byStem.get(stem(w)) ?? 0) + c);
for (const [s, c] of byStem) if (c >= 20) common[s] = c >= 200 ? 3 : c >= 60 ? 2 : 1;
const lines = [...near].sort(([a], [b]) => (a < b ? -1 : 1)).map(([a, set]) => `${a} ${[...set].sort().join(" ")}`);
const levels = [1, 2, 3].map((n) => Object.keys(common).filter((s) => common[s] === n).sort().join(" "));
const licence = readFileSync(join(dict, "data.noun"), "utf8").split("\n").filter((l) => /^  \d+ /.test(l)).map((l) => l.replace(/^  \d+ ?/, "").trimEnd()).join("\n").replace(/\*\//g, "");
writeFileSync("related.js", `// Made by build-related.mjs. Do not edit by hand.\n/* Built from WordNet:\n${licence}\n*/\nglobalThis.AnswerCheckRelated = {\n  // each line: a word stem, then stems with the same everyday meaning\n  near: \`${lines.join("\n")}\`,\n  // stems of common words, least common group first\n  common: ${JSON.stringify(levels)},\n};\n`);
console.log("words with synonyms", near.size, "common", levels.map((l) => l.split(" ").length));
