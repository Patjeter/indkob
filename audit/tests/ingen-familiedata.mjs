// Fejler, hvis repoet indeholder oplysninger om husstanden. Repoet er offentligt.
// Kør fra repoets rod:   FAMILIE_ORD="ord1,ord2,…" node audit/tests/ingen-familiedata.mjs
// FAMILIE_ORD (navne, steder, butikker nær hjemmet …) står kun i den private overdragelse og som
// hemmelighed i GitHub Actions – aldrig i repoet. Uden listen køres kun de generelle tjek.
// Testen skriver kun fil, linje og slags fund – aldrig ordet eller linjen – så en fejl i en
// offentlig log ikke gentager oplysningerne.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ord = (process.env.FAMILIE_ORD || "").split(",").map(s => s.trim()).filter(Boolean);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ordRe = ord.map(w => new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?![\\p{L}\\p{N}])`, "iu"));

const tilladtMail = /@(([\w-]+\.)*example\.(com|net|org)|[\w.-]+\.(test|invalid|example|localhost))$/i;
const ikkeAnon = m => {
  try { return JSON.parse(Buffer.from(m.split(".")[1], "base64url").toString()).role !== "anon"; }
  catch { return true; }
};
const tjek = [
  ["e-mail", /[\w.%+-]+@([\w-]+\.)+[a-z]{2,}/gi, m => !tilladtMail.test(m)],
  ["CPR-nummer", /\b[0-3]\d[01]\d\d{2}-\d{4}\b/g, () => true],
  ["telefonnummer", /(\+45|0045)[ -]?\d{2}[ -]?\d{2}[ -]?\d{2}[ -]?\d{2}\b/g, () => true],
  ["gadeadresse", /\p{Lu}\p{Ll}+(vej|vejen|gade|allé|alle|vænge|vænget|plads|stræde|landevej|boulevard|gård|gården)\s\d+/gu, () => true],
  ["hemmelig Supabase-nøgle", /sb_secret_[\w-]+/g, () => true],
  ["JWT der ikke er anon", /eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]+/g, ikkeAnon],
];

const fund = [];
const tjekTekst = (navn, tekst, generelle) => {
  tekst.split("\n").forEach((linje, i) => {
    if (generelle) for (const [slags, re, er] of tjek)
      for (const m of linje.matchAll(re)) if (er(m[0])) { fund.push(`${navn}:${i + 1} – ${slags}`); break; }
    ordRe.forEach((re, k) => { if (re.test(linje)) fund.push(`${navn}:${i + 1} – ord nr. ${k + 1} fra FAMILIE_ORD`); });
  });
};

const binaer = /\.(png|jpe?g|gif|ico|webp|pdf|woff2?|ttf|zip)$/i;
const filer = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
for (const f of filer) {
  ordRe.forEach((re, k) => { if (re.test(f)) fund.push(`${f} – filnavnet indeholder ord nr. ${k + 1} fra FAMILIE_ORD`); });
  if (binaer.test(f)) continue;
  let tekst;
  try { tekst = readFileSync(f, "utf8"); } catch { continue; }
  if (tekst.includes("\0")) continue;
  tjekTekst(f, tekst, true);
}
// Den seneste commit-besked er også offentlig. Her tjekkes kun ordlisten (beskeden har en e-mail i attribution-linjen).
try { tjekTekst("seneste commit-besked", execFileSync("git", ["log", "-1", "--format=%B"], { encoding: "utf8" }), false); } catch { /* ingen git-historik */ }

for (const f of fund) console.log("FEJL " + f);
if (!ord.length) console.log("OBS  FAMILIE_ORD er ikke sat – kun de generelle tjek er kørt");
console.log(fund.length ? `FEJL ${fund.length} fund i ${filer.length} filer` : `OK   ingen oplysninger om husstanden i ${filer.length} filer (${ord.length} ord på listen)`);
if (fund.length) process.exitCode = 1;
