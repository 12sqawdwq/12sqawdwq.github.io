// GitHub activity card: full year first, then the recent window, then totals.
(async () => {
  const root = document.getElementById("github-board");
  if (!root) return;
  let data;
  try {
    const response = await fetch(root.dataset.source, { cache: "no-cache" });
    if (!response.ok) return;
    data = await response.json();
  } catch {
    return;
  }
  const { days, repos, stars, at } = data;
  const format = (n) => n.toLocaleString("en-US");
  const sum = (list) => list.reduce((total, d) => total + d[1], 0);
  const label = (date, options) => new Date(date).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
  const short = (date) => label(date, { day: "2-digit", month: "short" }).toUpperCase();
  const tip = (date, n) => `${date} · ${n} contribution${n === 1 ? "" : "s"}`;
  const svg = (width, height, name, body) => `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${name}">${body}</svg>`;

  const offset = new Date(days[0][0]).getUTCDay();
  let cells = "";
  days.forEach(([date, n, level], i) => {
    const x = Math.floor((i + offset) / 7) * 13;
    if (date.endsWith("-01")) cells += `<text x="${x}" y="12">${label(date, { month: "short" })}</text>`;
    cells += `<rect class="l${level}" x="${x}" y="${((i + offset) % 7) * 13 + 20}" width="11" height="11" rx="2"><title>${tip(date, n)}</title></rect>`;
  });
  const columns = Math.ceil((days.length + offset) / 7);

  const trace = (range) => {
    const recent = days.slice(-range);
    const peak = Math.max(1, ...recent.map((d) => d[1]));
    const step = 640 / (recent.length - 1);
    const points = recent.map(([, n], i) => [+(4 + i * step).toFixed(2), +(100 - (90 * n) / peak).toFixed(2)]);
    const hits = recent.map(([date, n], i) => `<circle cx="${points[i][0]}" cy="${points[i][1]}" r="5"><title>${tip(date, n)}</title></circle>`).join("");
    return `<p><b>${format(sum(recent))}</b> contributions in ${range} days</p>${svg(648, 106, `Daily contributions, past ${range} days`, `<path d="M4 100H644M4 55H644"/><polyline points="${points.join(" ")}"/>${hits}`)}<div class="gh-row"><small>${short(recent[0][0])}</small><small>${short(recent.at(-1)[0])}</small></div>`;
  };

  root.innerHTML = `<div class="gh-row"><a href="https://github.com/12sqawdwq">@12sqawdwq ↗</a><small>Updated ${new Date(at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</small></div>
<p><b>${format(sum(days))}</b> contributions in the last year</p>
<div class="gh-year">${svg(columns * 13, 111, "Contributions by day over the last year", cells)}</div>
<small>${days.filter((d) => d[1]).length} active days</small>
<hr>
<div class="gh-ranges" role="group" aria-label="Time range">${[7, 31, 90].map((n) => `<button type="button" data-range="${n}" aria-pressed="${n === 31}">${n}D</button>`).join("")}</div>
<div class="gh-recent">${trace(31)}</div>
<hr>
<p class="gh-totals"><span><b>${format(repos)}</b> repositories</span><span><b>${format(stars)}</b> stars</span></p>`;
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-range]");
    if (!button) return;
    root.querySelectorAll("[data-range]").forEach((b) => b.setAttribute("aria-pressed", b === button));
    root.querySelector(".gh-recent").innerHTML = trace(Number(button.dataset.range));
  });
  root.hidden = false;
  // On narrow screens the year map scrolls; open it at the most recent weeks.
  const year = root.querySelector(".gh-year");
  year.scrollLeft = year.scrollWidth;
})();
