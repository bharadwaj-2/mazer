const $ = (id) => document.getElementById(id);
const token = (n) => "A-" + String(n).padStart(3, "0");
let rows = [],
  editing = null,
  busy = false,
  version = 0;
function node(tag, text, cls) {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
async function api(path, method = "GET", body) {
  const options = { method };
  if (body) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  const response = await fetch("/api/appointments" + path, options);
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Request failed.");
  return data;
}
function action(text, fn, disabled = false) {
  const b = node("button", text);
  b.disabled = disabled || busy;
  b.onclick = fn;
  return b;
}
function reset() {
  editing = null;
  $("patient").reset();
  $("form-title").textContent = "Register a patient";
  $("submit").textContent = "Register appointment";
  $("cancel").hidden = true;
}
function render() {
  const current = rows.find((r) => r.status === "Called");
  $("active").textContent = current ? token(current.pk) : "—";
  $("active-name").textContent = current ? current.name : "No active call";
  $("finish").hidden = !current;
  $("finish").disabled = busy;
  if (current)
    $("finish").onclick = () =>
      change(
        "/" + current.pk + "/complete",
        "POST",
        null,
        "Appointment completed.",
      );
  $("counts").textContent = ["Waiting", "Called", "Completed"]
    .map(
      (s) => rows.filter((r) => r.status === s).length + " " + s.toLowerCase(),
    )
    .join("  ·  ");
  $("rows").replaceChildren();
  for (const r of rows.filter(
    (r) => $("filter").value === "All" || r.status === $("filter").value,
  )) {
    const tr = document.createElement("tr"),
      status = node("td", ""),
      actions = node("td", "");
    status.append(node("span", r.status, "pill " + r.status));
    if (r.status === "Waiting") {
      actions.append(
        action(
          "Call",
          () =>
            change(
              "/" + r.pk + "/call",
              "POST",
              null,
              token(r.pk) + " called.",
            ),
          !!current,
        ),
      );
      actions.append(
        action("Edit", () => {
          editing = r.pk;
          $("name").value = r.name;
          $("mobile").value = r.mobile;
          $("form-title").textContent = "Edit " + token(r.pk);
          $("submit").textContent = "Save changes";
          $("cancel").hidden = false;
          $("name").focus();
        }),
      );
      actions.append(
        action("Remove", () => {
          if (confirm("Remove waiting appointment " + token(r.pk) + "?"))
            change("/" + r.pk, "DELETE", null, "Appointment removed.");
        }),
      );
    } else
      actions.textContent =
        r.status === "Called" ? "In consultation" : "Finished";
    tr.append(
      node("td", token(r.pk)),
      node("td", r.name),
      node("td", r.mobile),
      status,
      actions,
    );
    $("rows").append(tr);
  }
  if (!$("rows").children.length) {
    const td = node("td", "No appointments in this view.");
    td.colSpan = 5;
    const tr = document.createElement("tr");
    tr.append(td);
    $("rows").append(tr);
  }
  if (
    editing !== null &&
    !rows.some((r) => r.pk === editing && r.status === "Waiting")
  )
    reset();
}
async function refresh() {
  const request = ++version;
  try {
    const data = await api("");
    if (request === version) {
      rows = data;
      render();
    }
  } catch (e) {
    $("message").textContent = e.message;
  }
}
async function change(path, method, body, success) {
  if (busy) return;
  busy = true;
  $("submit").disabled = true;
  render();
  try {
    const result = await api(path, method, body);
    if (body) reset();
    $("message").textContent = success || token(result.pk) + " registered.";
  } catch (e) {
    $("message").textContent = e.message;
  } finally {
    busy = false;
    $("submit").disabled = false;
    await refresh();
  }
}
$("patient").onsubmit = (e) => {
  e.preventDefault();
  const isEdit = editing !== null;
  change(
    isEdit ? "/" + editing : "",
    isEdit ? "PATCH" : "POST",
    { name: $("name").value, mobile: $("mobile").value },
    isEdit ? "Changes saved." : "",
  );
};
$("cancel").onclick = reset;
$("filter").onchange = render;
const stream = new EventSource("/api/events");
stream.onmessage = () => {
  $("connection").textContent = "Live queue";
  $("connection").classList.add("live");
  refresh();
};
stream.onerror = () => {
  $("connection").textContent = "Reconnecting…";
  $("connection").classList.remove("live");
};
refresh();
