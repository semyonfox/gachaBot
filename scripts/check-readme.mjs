// keeps README.md in step with wikigacha-bot.js: the console commands and the
// selectors the README tells people to look for must exist in the script
import { readFileSync } from 'node:fs';

const script = readFileSync(new URL('../wikigacha-bot.js', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

const exposed = new Set([...script.matchAll(/window\.(gacha\w+)\s*=/g)].map(m => m[1]));
const documented = new Set([...readme.matchAll(/^\|\s*`(gacha\w+)\(\)`/gm)].map(m => m[1]));
const selectors = [...new Set([...readme.matchAll(/`#([\w-]+)`/g)].map(m => m[1]))];

const problems = [
  ...[...exposed].filter(n => !documented.has(n)).map(n => `${n}() is exposed but missing from the README controls table`),
  ...[...documented].filter(n => !exposed.has(n)).map(n => `${n}() is in the README controls table but the script does not expose it`),
  ...selectors.filter(id => !script.includes(id)).map(id => `README mentions #${id} but the script never uses it`),
];

if (problems.length) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
console.log(`README matches the script: ${exposed.size} commands, ${selectors.length} selectors`);
