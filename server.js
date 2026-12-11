import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { openQueue, RequestError } from "./queue.js";

const assets = new Map(
  Object.entries({
    "/": "doctor.html",
    "/display": "display.html",
    "/doctor.js": "doctor.js",
    "/display.js": "display.js",
    "/style.css": "style.css",
  }),
);
const types = { html: "text/html", js: "text/javascript", css: "text/css" };
async function body(req) {
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    throw new RequestError(415, "Send application/json.");
  const chunks = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > 4096) throw new RequestError(413, "Request too large.");
    chunks.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "Invalid JSON.");
  }
}
export function createApp(directory) {
  const queue = openQueue(directory),
    screens = new Set();
  const streamFrame = () => "data: " + JSON.stringify(queue.display()) + "\n\n";
  function notify() {
    const frame = streamFrame();
    for (const client of screens) client.write(frame);
  }
  const server = http.createServer(async (req, res) => {
    const path = req.url.split("?", 1)[0];
    const json = (code, value) => {
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(value));
    };
    try {
      if (req.method === "GET" && assets.has(path)) {
        const name = assets.get(path),
          data = await readFile(new URL("./public/" + name, import.meta.url));
        res.writeHead(200, {
          "Content-Type": types[name.split(".").pop()] + "; charset=utf-8",
        });
        res.end(data);
        return;
      }
      if (req.method === "GET" && path === "/api/events") {
        const frame = streamFrame();
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "X-Accel-Buffering": "no",
        });
        res.write("retry: 1500\n" + frame);
        screens.add(res);
        const timer = setInterval(() => res.write(": keep-alive\n\n"), 15000);
        res.on("close", () => {
          clearInterval(timer);
          screens.delete(res);
        });
        return;
      }
      if (req.method === "GET" && path === "/api/display")
        return json(200, queue.display());
      if (req.method === "GET" && path === "/api/appointments")
        return json(200, queue.all());
      if (req.method === "POST" && path === "/api/appointments") {
        const row = queue.register(await body(req));
        notify();
        return json(201, row);
      }
      const match = path.match(
        /^\/api\/appointments\/([1-9]\d*)(?:\/(call|complete))?$/,
      );
      if (match) {
        const id = Number(match[1]);
        let result;
        if (!match[2] && req.method === "PATCH")
          result = queue.edit(id, await body(req));
        else if (!match[2] && req.method === "DELETE") {
          queue.remove(id);
          result = { removed: id };
        } else if (match[2] && req.method === "POST")
          result = queue.transition(id, match[2]);
        else throw new RequestError(405, "Method not supported.");
        notify();
        return json(200, result);
      }
      json(404, { error: "Not found." });
    } catch (error) {
      if (!(error instanceof RequestError)) console.error(error);
      json(error instanceof RequestError ? error.status : 500, {
        error:
          error instanceof RequestError
            ? error.message
            : "Unable to access the queue.",
      });
    }
  });
  return server;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const server = createApp(
    process.env.DATA_DIR || fileURLToPath(new URL("./data", import.meta.url)),
  );
  server.listen(Number(process.env.PORT ?? 3000), "127.0.0.1", () =>
    console.log("Clinic desk: http://127.0.0.1:" + server.address().port),
  );
}
