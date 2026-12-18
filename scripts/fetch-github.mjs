// Writes assets/github.json from the public contribution page and the GitHub API.
// Exits non-zero on incomplete data so a bad snapshot is never published.
import { writeFile } from "node:fs/promises";

const USER = "12sqawdwq";
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

const html = await (await request(`https://github.com/users/${USER}/contributions`, { headers: { "Accept-Language": "en-US" } })).text();
const counts = new Map(
  [...html.matchAll(/<tool-tip [^>]*for="([^"]+)"[^>]*>(No|[0-9,]+) contributions? on /g)].map(([, id, n]) => [id, n === "No" ? 0 : Number(n.replaceAll(",", ""))]),
);
const days = [...html.matchAll(/data-date="([\d-]+)" id="([^"]+)" data-level="([0-4])"/g)]
  .map(([, date, id, level]) => [date, counts.get(id), Number(level)])
  .sort((a, b) => a[0].localeCompare(b[0]));
const total = Number(html.match(/id="js-contribution-activity-description"[^>]*>\s*([\d,]+)\s+contributions?/)?.[1].replaceAll(",", ""));
const consecutive = days.every(([date], i) => Date.parse(date) === Date.parse(days[0][0]) + i * 86400000);
if (days.length < 365 || days.length > 371 || !consecutive || days.reduce((sum, d) => sum + d[1], 0) !== total) {
  throw new Error("Incomplete contribution calendar");
}

const query = `query($cursor:String){user(login:"${USER}"){repositories(privacy:PUBLIC,ownerAffiliations:OWNER,isFork:false,first:100,after:$cursor){pageInfo{hasNextPage endCursor} nodes{stargazerCount}}}}`;
let cursor = null;
let repos = 0;
let stars = 0;
do {
  const body = await (await request("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables: { cursor } }),
  })).json();
  if (body.errors) throw new Error("GraphQL query failed");
  const page = body.data.user.repositories;
  repos += page.nodes.length;
  stars += page.nodes.reduce((sum, node) => sum + node.stargazerCount, 0);
  cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (cursor);

await writeFile(new URL("../assets/github.json", import.meta.url), `${JSON.stringify({ at: new Date().toISOString(), days, repos, stars })}\n`);
console.log(`${total} contributions, ${repos} repositories, ${stars} stars`);
