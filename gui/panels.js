// The AI and sensors panels. All the values were calculated in Python.
// "run" (the simulation), "t" (the time), "E", "COL" and "start" are in 3d/app3d.js.
let sensorsOn = false;
const NAMES = "ABCDEFGH";
const byId = id => document.getElementById(id);
const PROBLEMS = {
  DOOR_BLOCKED: "door blocked", OVERLOAD: "too heavy", VIBRATION_WARNING: "vibrates too much",
  VIBRATION_DANGER: "dangerous vibration", OVERSPEED: "too fast", WRONG_POSITION: "wrong position",
  REPAIRED: "repaired"
};

// Added to the address when the page asks Python for a simulation
function options() { return sensorsOn ? "&sensors=1" : ""; }

// What the control center decided about elevator i until now
function stateOf(i) {
  let state = "ok";
  if (!run.sensors) return state;
  for (const [time, car, problem, reaction] of run.sensors.alerts) {
    if (time > t) break;
    if (car !== i) continue;
    if (problem === "REPAIRED") state = "ok";
    else if (reaction.includes("no new passengers")) state = "stopped";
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

let shownAlerts = "", rowsFor = null;
function makeRows() {
  byId("rows").innerHTML = "";
  for (let i = 0; i < E; i++) {
    const row = byId("rows").insertRow();
    for (let k = 0; k < 6; k++) row.insertCell();
    row.cells[0].textContent = NAMES[i];
    row.cells[0].style.color = COL[i];
    const button = document.createElement("button");
    button.textContent = "Break";
    button.setAttribute("aria-label", "Break elevator " + NAMES[i]);
    button.onclick = () => trigger("break", i);
    row.cells[5].append(button);
  }
}

function showSensors() {
  const show = run.sensors && (sensorsOn || run.repairs.some(r => t >= r.call - 15 && t < r.end + 10)); byId("sense").hidden = !show;
  if (!show) return;
  if (rowsFor !== run) { rowsFor = run; shownAlerts = ""; makeRows(); }

  for (let i = 0; i < E; i++) {
    const list = run.sensors.readings[i], cells = byId("rows").rows[i].cells;
    const [speed, weight, vibration] = list[clamp(Math.floor(t - run.sensors.start), 0, list.length - 1)];
    cells[5].firstChild.disabled = E < 2 || !!events.alarm || broken(i);
    const state = stateOf(i);
    const values = [speed.toFixed(1), weight + "/" + run.sensors.limits[i] + " kg", String(vibration),
                    { ok: "OK", slow: "Slow", stopped: "Stopped" }[state]];
    values.forEach((value, k) => {
      if (cells[k + 1].textContent !== value) cells[k + 1].textContent = value;
    });
    cells[3].className = vibration > 70 ? "bad" : vibration > 40 ? "warn" : "";
    cells[4].className = { ok: "", slow: "warn", stopped: "bad" }[state];
  }

  // The last 4 alerts, the newest one first
  const past = run.sensors.alerts.filter(alert => alert[0] <= t);
  const key = String(past.length);
  if (key === shownAlerts) return;
  shownAlerts = key;
  byId("alerts").innerHTML = "";
  if (!past.length) byId("alerts").append("No problems");
  for (const [time, car, problem, reaction] of past.slice(-4).reverse()) {
    const line = document.createElement("li"), clock = document.createElement("time");
    clock.textContent = clockText(time);
    if (problem.startsWith("VIBRATION")) line.className = problem.endsWith("DANGER") ? "bad" : "warn";
    line.append(clock, NAMES[car] + " " + PROBLEMS[problem] + ": " + reaction);
    byId("alerts").append(line);
  }
}

// What happens now in an emergency or a repair
function showEvents() {
  const event = events.now, text = event?.text(t), busy = waiting || events.busy;
  // the two cameras of the disasters are here only during a disaster
  const disaster = !!event?.data.kind; byId("watch").hidden = !disaster; if (!disaster && ["air", "citizen"].includes(view)) fly("front");
  byId("live").hidden = !text; byId("live").className = events.alarm ? "danger" : "";
  if (text) { setText("liveName", text[0]); setText("liveText", text[1]); }
  document.querySelectorAll("[data-e]").forEach(b => { b.disabled = busy || (E < 2 && b.dataset.e === "break"); });
}

function showPanels() { showAi(); showSensors(); }

byId("sensors").onclick = () => {
  sensorsOn = !sensorsOn;
  byId("sensors").setAttribute("aria-pressed", sensorsOn);
  start();
};
