// Tiny stand-in for the WhatsApp Cloud API (tests only). Logs each accepted message as JSON lines to $WA_MOCK_LOG.
// Rejects a bad bearer token with 401 and any recipient ending in 0000 with 500.
import http from "node:http"; import fs from "node:fs";
const log = process.env.WA_MOCK_LOG ?? "/tmp/wa-mock.log", token = process.env.WHATSAPP_TOKEN ?? "test-token", port = Number(process.env.WA_MOCK_PORT ?? 4010);
http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    const send = (s, o) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (req.headers.authorization !== `Bearer ${token}`) return send(401, { error: "bad token" });
    let j; try { j = JSON.parse(b); } catch { return send(400, { error: "bad json" }); }
    if (String(j.to).endsWith("0000")) return send(500, { error: "simulated outage" });
    fs.appendFileSync(log, JSON.stringify({ url: req.url, to: j.to, type: j.type, body: j.text?.body }) + "\n");
    send(200, { messages: [{ id: "wamid." + Math.random().toString(36).slice(2) }] });
  });
}).listen(port, () => console.log("mock whatsapp on", port));
