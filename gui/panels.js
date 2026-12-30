// The AI and sensors panels. All the values were calculated in Python.
// "run" (the simulation), "t" (the time), "E", "COL" and "start" are in app.js.
let sensorsOn = false,
  broken = null; // broken: the number of the worn elevator
const NAMES = "ABCDEFGH";
const byId = (id) => document.getElementById(id);
const PROBLEMS = {
  DOOR_BLOCKED: "door blocked",
  OVERLOAD: "too heavy",
  VIBRATION_WARNING: "vibrates too much",
  VIBRATION_DANGER: "dangerous vibration",
  OVERSPEED: "too fast",
  WRONG_POSITION: "wrong position",
};

// Added to the address when the page asks Python for a simulation
function options() {
  if (broken !== null && broken >= want.E) broken = null;
  if (!sensorsOn) return "";
  return "&sensors=1" + (broken === null ? "" : "&worn=" + NAMES[broken]);
}

// What the control center decided about elevator i until now
function stateOf(i) {
  let state = "ok";
  if (!run.sensors) return state;
  for (const [time, car, problem, reaction] of run.sensors.alerts) {
    if (time > t) break;
    if (car !== i) continue;
    if (reaction.includes("no new passengers")) state = "stopped";
    else if (problem.startsWith("VIBRATION") && state === "ok") state = "slow";
  }
  return state;
}

function setText(id, text) {
  if (byId(id).textContent !== text) byId(id).textContent = text;
}

function showAi() {
  byId("ai").hidden = !run.ai;
  if (!run.ai) return;
  let now = null;
  for (const thought of run.ai) {
    if (thought[0] > t) break;
    now = thought;
  }
  setText("pattern", now ? now[1] : "No calls yet");
  setText("chance", now ? Math.round(now[2] * 100) + "% sure" : "");
  setText("price", now ? now[3].toFixed(1) : "0.0");
}

let shownAlerts = "",
  rowsFor = null;
function makeRows() {
  byId("rows").innerHTML = "";
  for (let i = 0; i < E; i++) {
    const row = byId("rows").insertRow();
    for (let k = 0; k < 6; k++) row.insertCell();
    row.cells[0].textContent = NAMES[i];
    row.cells[0].style.color = COL[i];
    const button = document.createElement("button");
    button.textContent = i === broken ? "Repair" : "Break";
    button.setAttribute(
      "aria-label",
      button.textContent + " elevator " + NAMES[i],
    );
    button.onclick = () => {
      broken = i === broken ? null : i;
      start();
    };
    row.cells[5].append(button);
  }
}

function showSensors() {
  byId("sense").hidden = !run.sensors;
  if (!run.sensors) return;
  if (rowsFor !== run) {
    rowsFor = run;
    shownAlerts = "";
    makeRows();
  }

  for (let i = 0; i < E; i++) {
    const list = run.sensors.readings[i],
      cells = byId("rows").rows[i].cells;
    const [speed, weight, vibration] =
      list[Math.min(Math.floor(t), list.length - 1)];
    const state = stateOf(i);
    const values = [
      speed.toFixed(1),
      weight + "/" + run.sensors.limits[i] + " kg",
      String(vibration),
      { ok: "OK", slow: "Slow", stopped: "Stopped" }[state],
    ];
    values.forEach((value, k) => {
      if (cells[k + 1].textContent !== value) cells[k + 1].textContent = value;
    });
    cells[3].className = vibration > 70 ? "bad" : vibration > 40 ? "warn" : "";
    cells[4].className = { ok: "", slow: "warn", stopped: "bad" }[state];
  }

  // The last 4 alerts, the newest one first
  const past = run.sensors.alerts.filter((alert) => alert[0] <= t);
  const key = String(past.length);
  if (key === shownAlerts) return;
  shownAlerts = key;
  byId("alerts").innerHTML = "";
  if (!past.length) byId("alerts").append("No problems");
  for (const [time, car, problem, reaction] of past.slice(-4).reverse()) {
    const line = document.createElement("li"),
      clock = document.createElement("time");
    clock.textContent =
      String(Math.floor(time / 60)).padStart(2, "0") +
      ":" +
      String(Math.floor(time % 60)).padStart(2, "0");
    if (problem.startsWith("VIBRATION"))
      line.className = problem.endsWith("DANGER") ? "bad" : "warn";
    line.append(clock, NAMES[car] + " " + PROBLEMS[problem] + ": " + reaction);
    byId("alerts").append(line);
  }
}

function showPanels() {
  showAi();
  showSensors();
}

// A sign above every elevator that has a problem now
function drawProblems() {
  if (!run.sensors) return;
  for (let i = 0; i < E; i++) {
    const state = stateOf(i);
    const now = run.sensors.alerts.some(
      (a) => a[1] === i && a[0] <= t && t < a[0] + 4,
    );
    if (state === "ok" && !now) continue;
    const color = state === "stopped" ? "#ff4b4b" : "#ffc545";
    tag("!", color, shaftX(i), carAt(i, t) * FS + 2.05, 0.34);
  }
}

byId("sensors").onclick = () => {
  sensorsOn = !sensorsOn;
  byId("sensors").setAttribute("aria-pressed", sensorsOn);
  start();
};
