import { auth, db } from "../shared/firebase.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { collection, getDocs, doc, getDoc, addDoc, updateDoc, deleteDoc, query, orderBy } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { $, esc, DAYS, time12 } from "../shared/ui.js";

let allowed = false, rows = [], applications = [], schedule = [];

$("wDays").insertAdjacentHTML("beforeend", DAYS.map((d, i) => `<label class="day"><input type="checkbox" value="${i}">${d.slice(0, 3)}</label>`).join(""));

$("login").onclick = async () => {
  try { await signInWithEmailAndPassword(auth, $("email").value, $("password").value); }
  catch (e) { $("message").textContent = e.message; }
};
$("logout").onclick = () => signOut(auth);
$("filter").onchange = renderReports;

function lock(text) {
  rows = []; applications = []; schedule = [];
  $("counts").textContent = "";
  for (const id of ["reports", "vital", "waste"]) $(id).textContent = text;
}

onAuthStateChanged(auth, async u => {
  allowed = false;
  lock("Admin login required.");
  if (!u) { $("message").textContent = "Please sign in as an admin."; return; }
  try {
    const role = await getDoc(doc(db, "users", u.uid));
    allowed = role.exists() && role.data().role === "admin";
    if (!allowed) {
      $("message").textContent = "Access denied: this account is not an admin.";
      lock("Admin permission required.");
      return;
    }
    $("message").textContent = `Admin access granted: ${u.email}`;
    loadReports(); loadVital(); loadWaste();
  } catch (e) { $("message").textContent = e.message; }
});

async function fetchAll(name) {
  const snap = await getDocs(query(collection(db, name), orderBy("createdAt", "desc")));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

const options = (list, selected) => list.map(o => `<option ${o === selected ? "selected" : ""}>${o}</option>`).join("");

const controls = (r, statuses) => `
  <label>Status <select class="status">${options(statuses, r.status)}</select></label>
  <label>Reply to citizen <input class="note" maxlength="500" value="${esc(r.adminNote || "")}"></label>
  <button type="button" class="save" data-id="${esc(r.id)}">Save</button>
  <button type="button" class="danger delete" data-id="${esc(r.id)}">Delete</button>`;

// Save or delete a complaint or an application.
function wireSave(container, name, list, rerender) {
  container.querySelectorAll(".delete").forEach(button => button.onclick = async () => {
    // Second click confirms.
    if (button.textContent !== "Confirm delete") { button.textContent = "Confirm delete"; return; }
    button.disabled = true;
    try {
      await deleteDoc(doc(db, name, button.dataset.id));
      list.splice(list.findIndex(x => x.id === button.dataset.id), 1);
      rerender();
      $("message").textContent = "Deleted.";
    } catch (e) { $("message").textContent = e.message; button.disabled = false; }
  });
  container.querySelectorAll(".save").forEach(button => button.onclick = async () => {
    const card = button.closest("article");
    const change = { status: card.querySelector(".status").value, adminNote: card.querySelector(".note").value.trim() };
    button.disabled = true;
    try {
      await updateDoc(doc(db, name, button.dataset.id), change);
      Object.assign(list.find(x => x.id === button.dataset.id), change);
      rerender();
      $("message").textContent = "Saved.";
    } catch (e) { $("message").textContent = e.message; button.disabled = false; }
  });
}

// ---------- Complaints ----------
async function loadReports() {
  try { rows = await fetchAll("reports"); renderReports(); }
  catch (e) { $("reports").textContent = e.message; }
}
function renderReports() {
  if (!allowed) return;
  const filter = $("filter").value;
  const list = rows.filter(r => filter === "All" || r.status === filter);
  $("counts").textContent = ["Pending", "In Progress", "Resolved"].map(s => `${s}: ${rows.filter(r => r.status === s).length}`).join(" · ");
  $("reports").innerHTML = list.length ? list.map(r => `<article class="report">
    <b>${esc(r.category)}</b>${r.localLevelName ? ` · ${esc(r.localLevelType || "Local government")}: ${esc(r.localLevelName)}${r.districtName ? " · " + esc(r.districtName) + " District" : ""}` : ""}${r.ward ? ` · Ward ${esc(r.ward)}` : ""}
    <p>${esc(r.description)}</p>
    <p class="meta">No. ${esc(r.id.slice(0, 6).toUpperCase())} · Reporter: ${esc(r.userEmail || r.userId)} · ${typeof r.location?.lat === "number" && typeof r.location?.lng === "number" ? `${r.location.lat.toFixed(4)}, ${r.location.lng.toFixed(4)}` : "No location"}</p>
    ${r.photoUrl ? `<img src="${esc(r.photoUrl)}" alt="Issue photo">` : ""}
    ${controls(r, ["Pending", "In Progress", "Resolved"])}
  </article>`).join("") : "No complaints found.";
  wireSave($("reports"), "reports", rows, renderReports);
}

// ---------- Vital registration ----------
async function loadVital() {
  try { applications = await fetchAll("vitalApplications"); renderVital(); }
  catch (e) { $("vital").textContent = e.message; }
}
function renderVital() {
  if (!allowed) return;
  $("vital").innerHTML = applications.length ? applications.map(v => `<article class="report">
    <b>${esc(v.type)} registration</b> · Ward ${esc(v.ward)}
    <p>${esc(v.person)} · ${esc(v.eventDate)}</p>
    <p class="meta">No. ${esc(v.id.slice(0, 6).toUpperCase())} · Phone: ${esc(v.phone)}</p>
    ${v.details ? `<p>${esc(v.details)}</p>` : ""}
    ${controls(v, ["Pending", "Under review", "Visit ward office", "Rejected"])}
  </article>`).join("") : "No applications yet.";
  wireSave($("vital"), "vitalApplications", applications, renderVital);
}

// ---------- Garbage truck schedule ----------
async function loadWaste() {
  try {
    const snap = await getDocs(collection(db, "wasteSchedule"));
    schedule = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.ward - b.ward);
    renderWaste();
  } catch (e) { $("waste").textContent = e.message; }
}
function renderWaste() {
  if (!allowed) return;
  $("waste").innerHTML = schedule.length ? schedule.map(s => `<article class="report">
    <b>Ward ${esc(s.ward)} · ${esc(s.area)}</b>
    <p>${esc((s.days || []).map(d => DAYS[d]).join(", "))} at ${esc(time12(s.time))}${s.vehicle ? ` · ${esc(s.vehicle)}` : ""}</p>
    <button type="button" class="light remove" data-id="${esc(s.id)}">Delete</button>
  </article>`).join("") : "No schedule added yet.";
  $("waste").querySelectorAll(".remove").forEach(button => button.onclick = async () => {
    // Second click confirms.
    if (button.textContent !== "Confirm delete") { button.textContent = "Confirm delete"; return; }
    try { await deleteDoc(doc(db, "wasteSchedule", button.dataset.id)); loadWaste(); }
    catch (e) { $("message").textContent = e.message; }
  });
}
$("wasteForm").onsubmit = async e => {
  e.preventDefault();
  if (!allowed) return $("message").textContent = "Log in as admin first.";
  const days = [...$("wDays").querySelectorAll("input:checked")].map(i => Number(i.value));
  if (!days.length) return $("message").textContent = "Choose at least one day.";
  try {
    await addDoc(collection(db, "wasteSchedule"), {
      ward: Number($("wWard").value), area: $("wArea").value.trim(), days,
      time: $("wTime").value, vehicle: $("wVehicle").value.trim()
    });
    e.target.reset();
    $("message").textContent = "Schedule added.";
    loadWaste();
  } catch (err) { $("message").textContent = err.message; }
};
