import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
  copyFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { kschema } from "@keshavsoft/kschema";

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function patient(input) {
  const name =
    typeof input?.name === "string"
      ? input.name.trim().replace(/\s+/g, " ")
      : "";
  const mobile =
    typeof input?.mobile === "string"
      ? input.mobile.trim().replace(/[ ()-]/g, "")
      : "";
  if (!name || name.length > 80)
    throw new RequestError(400, "Enter a name of 1–80 characters.");
  if (!/^\+?\d{10,15}$/.test(mobile))
    throw new RequestError(
      400,
      "Enter 10–15 digits, optionally starting with +.",
    );
  return { name, mobile };
}
export function openQueue(directory) {
  mkdirSync(directory, { recursive: true });
  const file = join(directory, "appointments.json");
  const stage = join(directory, ".staging");
  mkdirSync(stage, { recursive: true });
  const draft = join(stage, "appointments.json");
  if (!existsSync(file)) writeFileSync(file, "[]\n", { flag: "wx" });
  const schema = fileURLToPath(new URL("./schemas", import.meta.url));
  function table(path) {
    kschema.loadConfig({ DataPath: path, SchemaPath: schema });
    return kschema.table("appointments");
  }
  const all = () => table(directory).query.findAll();
  // All work inside commit is synchronous on one Node process. Readers see the old or new complete file.
  function commit(operation) {
    copyFileSync(file, draft);
    const result = operation(table(stage).mutate);
    renameSync(draft, file);
    return result;
  }
  function get(id) {
    const row = all().find((r) => r.pk === id);
    if (!row) throw new RequestError(404, "Appointment not found.");
    return row;
  }
  function waiting(row) {
    if (row.status !== "Waiting")
      throw new RequestError(
        409,
        "Only waiting appointments can be edited or removed.",
      );
  }
  function register(input) {
    const person = patient(input);
    const counter = join(directory, "sequence.json");
    const last = existsSync(counter)
      ? JSON.parse(readFileSync(counter, "utf8"))
      : 0;
    if (!Number.isSafeInteger(last) || last < 0)
      throw Error("Invalid sequence file");
    const pk = all().reduce((n, r) => Math.max(n, r.pk), last) + 1;
    writeFileSync(counter + ".tmp", JSON.stringify(pk));
    renameSync(counter + ".tmp", counter);
    return commit((m) =>
      m.insertWithChecks({
        pk,
        ...person,
        status: "Waiting",
        registeredAt: new Date().toISOString(),
      }),
    );
  }
  function edit(id, input) {
    const row = get(id);
    waiting(row);
    return commit((m) => m.updateWithChecks(id, { ...row, ...patient(input) }));
  }
  function remove(id) {
    waiting(get(id));
    commit((m) => m.deleteWithChecks(id));
  }
  function transition(id, action) {
    const row = get(id);
    if (action === "call") {
      if (row.status !== "Waiting" || all().some((r) => r.status === "Called"))
        throw new RequestError(
          409,
          "Complete the current call before calling a waiting appointment.",
        );
      return commit((m) =>
        m.updateWithChecks(id, {
          ...row,
          status: "Called",
          calledAt: new Date().toISOString(),
        }),
      );
    }
    if (row.status !== "Called")
      throw new RequestError(
        409,
        "Only a called appointment can be completed.",
      );
    return commit((m) =>
      m.updateWithChecks(id, {
        ...row,
        status: "Completed",
        completedAt: new Date().toISOString(),
      }),
    );
  }
  function display() {
    const rows = all(),
      waitingRows = rows.filter((r) => r.status === "Waiting");
    const latest =
      rows.find((r) => r.status === "Called") ||
      rows
        .filter((r) => r.status === "Completed")
        .sort(
          (a, b) => b.completedAt.localeCompare(a.completedAt) || b.pk - a.pk,
        )[0];
    return {
      latest: latest
        ? { number: latest.pk, name: latest.name, status: latest.status }
        : null,
      waiting: waitingRows.length,
      next: waitingRows.slice(0, 4).map((r) => r.pk),
    };
  }
  return { all, register, edit, remove, transition, display };
}
