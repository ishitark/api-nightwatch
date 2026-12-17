import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export interface ApiRoute {
  method: string;
  path: string;
  summary: string;
  handle(params: Record<string, string>): { status: number; body: Record<string, Json> };
}

export const apiRoutes: ApiRoute[] = [
  {
    method: "GET",
    path: "/v1/calls/{callId}/summary",
    summary: "Return a quality-reviewed call summary.",
    handle: ({ callId }) => ({
      status: 200,
      body: {
        callId,
        summary: "Customer asked to update the billing contact.",
        sentiment: "neutral",
        nextAction: "Verify account credentials before updating billing info."
      }
    })
  },
  {
    method: "POST",
    path: "/v1/calls/{callId}/escalate",
    summary: "Escalate a call to a human support queue.",
    handle: ({ callId }) => ({
      status: 200,
      body: { callId, status: "queued", queue: "billing-specialists" }
    })
  },
  {
    method: "GET",
    path: "/v1/health",
    summary: "Return service health.",
    handle: () => ({ status: 200, body: { status: "ok" } })
  }
];

function routePattern(template: string): RegExp {
  const escaped = template
    .split("/")
    .map((segment) => {
      if (segment.startsWith("{") && segment.endsWith("}")) {
        return "[^/]+";
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  return new RegExp(`^${escaped}/?$`);
}

function writeJson(response: ServerResponse, status: number, body: Record<string, Json>): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function handleRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const method = (request.method ?? "GET").toUpperCase();
  const pathname = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  const route = apiRoutes.find((candidate) => candidate.method === method && routePattern(candidate.path).test(pathname));
  if (!route) {
    writeJson(response, 404, { error: "not_found", method, path: pathname });
    return;
  }

  const names = route.path
    .split("/")
    .filter((segment) => segment.startsWith("{") && segment.endsWith("}"))
    .map((segment) => segment.slice(1, -1));
  const values = pathname.split("/").filter(Boolean);
  const templateParts = route.path.split("/").filter(Boolean);
  const params: Record<string, string> = {};
  templateParts.forEach((part, index) => {
    const name = /^\{([^}]+)\}$/.exec(part)?.[1];
    if (name) params[name] = decodeURIComponent(values[index] ?? "");
  });
  if (names.some((name) => !params[name])) {
    writeJson(response, 400, { error: "missing_path_parameter" });
    return;
  }
  const result = route.handle(params);
  writeJson(response, result.status, result.body);
}

export function createSupportApiServer(): Server {
  return createServer((request, response) => {
    void handleRequest(request, response).catch((error: unknown) => {
      writeJson(response, 500, { error: error instanceof Error ? error.message : "internal_error" });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4317);
  const server = createSupportApiServer();
  server.listen(port, "127.0.0.1", () => {
    console.log(`Call Assist API listening on http://127.0.0.1:${port}`);
  });
}
