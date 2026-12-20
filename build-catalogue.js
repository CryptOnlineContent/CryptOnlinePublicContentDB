/* Builds catalogue.json, the list Crypt's Content window reads, from apps/<id>.json and the files of
 * the "store" release. It runs in the repository itself (.github/workflows/catalogue.yml), so nothing
 * of ours has to be running to browse or download. A game is listed only while its file is there, and
 * the download count is GitHub's own. */

/* `pages` are the parsed apps/<id>.json, `assets` the release's [{ name, size, download_count }]. */
function buildCatalogue(pages, assets, reviews) {
    const files = new Map(assets.map((a) => [a.name, a]));
    const apps = [];
    for (const p of pages) {
        if (!p || typeof p.id !== "string" || !/^[A-Za-z0-9_-]{12}$/.test(p.id)) continue;
        const file = files.get("app-" + p.id + ".gpk");
        if (!file || file.size !== p.size) continue;
        apps.push({
            id: p.id, title: String(p.title || "").slice(0, 40), cat: Number(p.cat) || 0, size: p.size,
            t: Number(p.t) || 0, dl: file.download_count || 0, by: String(p.by || "").slice(0, 20),
            sum: String(p.desc || "").slice(0, 110),
        });
    }
    apps.sort((a, b) => b.t - a.t || (a.id < b.id ? -1 : 1));
    /* stars for any game reviewed, the featured ones too: id -> [sum of stars, how many] */
    const ratings = {};
    for (const r of reviews || []) {
        if (!r || typeof r.id !== "string" || !/^[A-Za-z0-9_-]{12}$/.test(r.id) || !(r.n > 0)) continue;
        ratings[r.id] = [Number(r.sum) || 0, Number(r.n)];
    }
    return JSON.stringify({ apps: apps.slice(0, 2000), ratings }) + "\n";
}

async function main() {
    const fs = require("fs");
    const headers = { authorization: "Bearer " + process.env.GITHUB_TOKEN, "user-agent": "crypt-store", accept: "application/vnd.github+json" };
    const api = "https://api.github.com/repos/" + process.env.GITHUB_REPOSITORY;
    const get = async (path) => {
        const r = await fetch(api + path, { headers });
        if (!r.ok) throw new Error(path + ": " + r.status);
        return r.json();
    };
    const release = await get("/releases/tags/store");
    const assets = [];
    for (let page = 1; page <= 11; page++) {
        const some = await get("/releases/" + release.id + "/assets?per_page=100&page=" + page);
        assets.push(...some);
        if (some.length < 100) break;
    }
    const readAll = (dir) => {
        const out = [];
        for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
            try { out.push(JSON.parse(fs.readFileSync(dir + "/" + name, "utf8"))); } catch (e) { console.log("skipped " + name); }
        }
        return out;
    };
    fs.writeFileSync("catalogue.json", buildCatalogue(readAll("apps"), assets, readAll("reviews")));
}

if (typeof require === "function" && typeof module === "object" && require.main === module) {
    main().catch((e) => { console.error(e.message); process.exit(1); });
}
