import fs from "node:fs";
const token = (process.env.HARDCOVER_TOKEN || "").trim().replace(/^Bearer\s+/i, "");
if (!token) { console.log("Manca il segreto HARDCOVER_TOKEN: nessun aggiornamento"); process.exit(0); }
const URL_ = process.env.HARDCOVER_URL || "https://api.hardcover.app/v1/graphql", PAUSA = +(process.env.PAUSA || 1300);
const pul = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, ""), cogn = (a) => pul(String(a || "").trim().split(/\s+/).pop());
const libri = JSON.parse(fs.readFileSync("libri-it.json", "utf8")).libri, voti = {};
let errori = 0, risposte = 0;
for (const b of libri) {
  const tit = b.o || b.t.split(". ")[0];
  try {
    const r = await fetch(URL_, { method: "POST", signal: AbortSignal.timeout(20000), headers: { "content-type": "application/json", authorization: "Bearer " + token, "user-agent": "voti-libri/1.0" },
      body: JSON.stringify({ query: 'query($q: String!) { search(query: $q, query_type: "Book", per_page: 10, page: 1) { results } }', variables: { q: tit + " " + b.a } }) });
    if (r.status === 401 || r.status === 403) { console.error("Token rifiutato o scaduto (" + r.status + ")"); process.exit(1); }
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json(); if (j.errors) throw new Error(j.errors[0].message);
    let R = j.data.search.results; if (typeof R === "string") R = JSON.parse(R); risposte++;
    const buoni = (R.hits || []).map((h) => h.document || {}).filter((d) => (d.author_names || []).some((a) => cogn(a) === cogn(b.a)) && [pul(d.title), pul(String(d.title).split(":")[0])].some((t) => t === pul(tit) || t === pul(tit.split(":")[0])) && d.ratings_count > 0 && d.rating > 0 && d.rating <= 5).sort((x, y) => y.ratings_count - x.ratings_count);
    if (buoni[0]) voti[b.t] = [Math.round(buoni[0].rating * 100) / 100, buoni[0].ratings_count, buoni[0].users_count || 0];
    console.log(buoni[0] ? "ok" : "senza voti", tit, voti[b.t] || "");
  } catch (e) { errori++; console.log("non riuscito", tit, e.message); }
  await new Promise((f) => setTimeout(f, PAUSA));
}
console.log(Object.keys(voti).length + " libri con voti su " + libri.length + ", errori " + errori);
if (errori > libri.length / 4 || !Object.keys(voti).length) { console.error("Troppi errori o nessun voto: tengo il file di prima"); process.exit(1); }
fs.writeFileSync("voti-libri.json", JSON.stringify({ at: new Date().toISOString(), fonte: "Hardcover", voti }, null, 0) + "\n");
