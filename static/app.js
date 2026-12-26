const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const KEYS = ["cost", "ease", "access", "eco", "privacy", "feasibility"];
const many = v => [].concat(v || []);
let list = [], p, weights;

function show(id) {
  document.querySelectorAll("section").forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll("aside [data-go]").forEach(b => b.classList.toggle("on", b.dataset.go === id));
}
document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => show(b.dataset.go));
if (localStorage.getItem("dark") === "1") document.body.classList.add("dark");
$("#theme").onclick = () => localStorage.setItem("dark", document.body.classList.toggle("dark") ? "1" : "0");

document.querySelectorAll(".chips").forEach(box => {
  const { type, name } = box.dataset;
  box.innerHTML = box.textContent.split(",").map((v, i) =>
    `<label><input type="${type}" name="${name}" value="${v}" ${type === "radio" && !i ? "checked" : ""}> ${v}</label>`).join("");
  box.onchange = e => { if (type === "checkbox" && box.querySelectorAll(":checked").length > 2) e.target.checked = false; };
});

async function load(res) {
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  list = data;
  $("#count").textContent = list.length + " saved projects";
  $("#list").innerHTML = list.map((x, i) => `<div class="card">${esc(x.input.problem)}<br>
    <button class="main" onclick="openProject(${i})">Open</button>
    <button class="main" onclick="removeProject(${x.id})">Delete</button></div>`).join("") || "No projects yet.";
}
async function removeProject(id) {
  if (!confirm("Delete this project?")) return;
  await fetch("/api/projects/" + id, { method: "DELETE" });
  load(await fetch("/api/projects"));
}
function openProject(i) {
  p = list[i];
  weights = Object.fromEntries(KEYS.map(k => [k, p.input.priority.includes(k) ? 5 : 3]));
  $("#title").textContent = p.input.problem;
  show("project");
  tab("Ideas");
}
const score = x => Math.round(KEYS.reduce((a, k) => a + x.scores[k][0] * weights[k], 0) /
  (5 * KEYS.reduce((a, k) => a + weights[k], 0) || 1) * 100);
const best = () => [...p.result.ideas].sort((a, b) => score(b) - score(a))[0];
const card = (body, cls = "") => `<div class="card ${cls}">${body}</div>`;
const reviews = () => p.reviews.map(v => card(`${esc(v.rating)}/5: ${esc(v.comment)}`)).join("");

const views = {
  Ideas: () => {
    const r = p.result;
    return card(`<b>Level:</b> ${esc(r.difficulty)}<p><b>Real need:</b> ${esc(r.need)}</p><b>${esc(r.warning)}</b>`) +
      card(`<h3>Do you even need AI? ${Number(r.ai_need)}%</h3><meter max="100" value="${Number(r.ai_need)}"></meter><p>${esc(r.ai_reason)}</p>`) +
      r.ideas.map(x => card(`<h3>${esc(x.name)} (${esc(x.type)})</h3><p>${esc(x.summary)}</p>
        <p><b>Features:</b> ${many(x.features).map(esc).join(", ")}<br><b>Technology:</b> ${esc(x.technology)}<br><b>Why:</b> ${esc(x.why)}<br>
        <b>Estimated cost:</b> ${esc(x.cost)}<br><b>Limitation:</b> ${esc(x.limitation)}</p>
        <details><summary>Persona test</summary>${Object.entries(x.personas || {}).map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join("")}</details>
        <details><summary>What could go wrong?</summary>${many(x.risks).map(v => `<p>${esc(v)}</p>`).join("")}</details>`)).join("") +
      '<button class="main" onclick="edit()">Edit and regenerate</button>';
  },
  Compare: () => p.result.ideas.map(x => card(`<h3>${esc(x.name)}: ${score(x)}%</h3><meter max="100" value="${score(x)}"></meter>` +
    KEYS.map(k => `<p><b>${k} ${x.scores[k][0]}/5</b> ${esc(x.scores[k][1])}</p>`).join(""))).join(""),
  Decide: () => card("<h3>What matters most?</h3>" + KEYS.map(k => `<label>${k}: ${weights[k]}<input type="range" min="0" max="5" value="${weights[k]}" onchange="weights.${k}=+this.value;tab('Decide')"></label>`).join("")) +
    card(`<h2>Best match: ${esc(best().name)} (${score(best())}%)</h2><p>${esc(best().summary)}</p><p><b>Trade-off:</b> ${esc(best().limitation)}</p>`, "best") +
    '<button class="main" onclick="speak()">🔊 Read aloud</button>',
  Research: () => card(`<h3>Reviewer feedback</h3><input id="rating" type="number" min="1" max="5" placeholder="Usefulness 1-5">
    <input id="comment" placeholder="Comment"><button class="main" onclick="review()">Save feedback</button>
    <button class="main" onclick="csv()">Export CSV</button>`) + reviews(),
  Report: () => '<button class="main" onclick="print()">Save as PDF</button>' +
    card(`<b>User:</b> ${esc(p.input.who)}<br><b>Budget:</b> ${esc(p.input.budget)}<br><b>Details:</b> ${esc(p.input.details)}`) +
    views.Ideas().replace(/<details>/g, "<details open>") + views.Compare() +
    card(`<h3>Recommendation: ${esc(best().name)}</h3>Scores and costs are estimates. Next: build a simple prototype and test it with real users.`, "best") + reviews()
};
function tab(name) {
  $("#tabs").innerHTML = Object.keys(views).map(n => `<button class="${n === name ? "on" : ""}" onclick="tab('${n}')">${n}</button>`).join("");
  $("#view").innerHTML = views[name]();
}
function edit() {
  const f = $("#form");
  f.elements.problem.value = p.input.problem;
  f.elements.details.value = p.input.details || "";
  f.querySelectorAll(".chips input").forEach(i => i.checked = [].concat(p.input[i.name]).includes(i.value));
  show("new");
}
function speak() {
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance("Best match: " + best().name + ". " + best().summary));
}
async function review() {
  const item = { rating: $("#rating").value, comment: $("#comment").value };
  if (!(item.rating >= 1 && item.rating <= 5)) return alert("Enter a rating from 1 to 5");
  const res = await fetch("/api/projects/" + p.id, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item) });
  if (!res.ok) return alert("Could not save");
  p.reviews.push(item);
  tab("Research");
}
function csv() {
  const q = v => '"' + String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"';
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([[["Rating", "Comment"], ...p.reviews.map(v => [v.rating, v.comment])].map(r => r.map(q).join(",")).join("\n")]));
  a.download = "feedback.csv";
  a.click();
}
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Speech) {
  const mic = document.createElement("button");
  mic.type = "button";
  mic.className = "main";
  mic.textContent = "🎤 Speak your problem";
  $("#form textarea").after(mic);
  mic.onclick = () => {
    const l = new Speech();
    l.lang = "en-IN";
    l.onresult = e => $("#form textarea").value = e.results[0][0].transcript;
    l.start();
  };
}
$("#form").onsubmit = async e => {
  e.preventDefault();
  const form = new FormData(e.target);
  const data = { ...Object.fromEntries(form), priority: form.getAll("priority") };
  $("#go").disabled = true;
  $("#go").textContent = "Thinking...";
  try {
    await load(await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }));
    e.target.reset();
    openProject(0);
  } catch (err) { alert(err.message); }
  $("#go").disabled = false;
  $("#go").textContent = "Get ideas";
};
show("home");
fetch("/api/projects").then(load);
