import type { Plugin } from "vite";

/**
 * Vite plugin that proxies /brouter requests to the local BRouter server.
 *
 * The BRouter standalone server sends HTTP responses with LF-only line
 * endings (no CRLF). Node's standard http.get() parser rejects this as
 * "Missing expected CR after response line". To work around it, this
 * plugin opens a raw TCP socket, sends an HTTP request manually, and
 * reads the response as a byte stream (no HTTP parsing on the client side).
 */
export function brouterProxy(): Plugin {
  let brouterUrl = "http://127.0.0.1:17777";

  /**
   * Fetch a URL using a raw TCP connection to avoid Node's strict HTTP
   * header parsing. Returns { status, body }.
   */
  function rawFetch(url: string): Promise<{ status: number; body: string }> {
    return new Promise((resolve, reject) => {
      const parsed = new URL(url);
      const hostStr = parsed.hostname;
      const portNum = parsed.port ? parseInt(parsed.port, 10) : 80;
      const pathAndQuery = parsed.pathname + parsed.search;

      const net = require("node:net");
      const socket = net.createConnection(portNum, hostStr, () => {
        const request = `GET ${pathAndQuery} HTTP/1.1\r\nHost: ${hostStr}\r\nConnection: close\r\n\r\n`;
        socket.write(request);
      });

      let data = "";
      socket.on("data", (chunk: Buffer) => {
        data += chunk.toString("utf8");
      });
      socket.on("end", () => {
        // Parse the HTTP status line and headers manually
        const headerEnd = data.indexOf("\r\n\r\n");
        const headerEndLF = data.indexOf("\n\n");
        let headerLen = headerEnd !== -1 ? headerEnd + 4 : headerEndLF !== -1 ? headerEndLF + 2 : 0;
        const headerSection = data.substring(0, headerLen);
        const body = data.substring(headerLen);

        // Extract status code
        const statusMatch = headerSection.match(/HTTP\/1\.\d (\d+)/);
        const status = statusMatch ? parseInt(statusMatch[1], 10) : 500;

        resolve({ status, body });
      });
      socket.on("error", reject);
      socket.setTimeout(15000, () => {
        socket.destroy();
        reject(new Error("BRouter request timed out"));
      });
    });
  }

  return {
    name: "brouter-proxy",
    configResolved(config) {
      const url = (config as any).env?.VITE_BROUTER_URL;
      if (url) {
        brouterUrl = url;
      }
    },
    configureServer(server) {
      server.middlewares.use("/brouter", async (req, res, next) => {
        if (req.method !== "GET") {
          return next();
        }

        const query = req.url ?? "";
        const targetUrl = `${brouterUrl}/brouter${query}`;

        try {
          const { status, body } = await rawFetch(targetUrl);
          res.writeHead(status, {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          });
          res.end(body);
        } catch (err: any) {
          res.writeHead(502, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              error: "BRouter server unreachable",
              detail: err?.message ?? "unknown",
            }),
          );
        }
      });
    },
  };
}
