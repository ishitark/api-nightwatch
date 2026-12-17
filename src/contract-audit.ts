import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { pathToFileURL } from "node:url";
import type { Json } from "./api.js";

type OpenApi = {
  paths: Record<string, Record<string, {
    responses?: Record<string, { content?: Record<string, { schema?: Schema }> }>;
  }>>;
};

type Schema = {
  type?: string;
  required?: string[];
  properties?: Record<string, Schema>;
};

type Finding = {
  code: string;
  method: string;
  path: string;
  detail: string;
};

const httpMethods = new Set(["get", "post", "put", "patch", "delete", "options", "head"]);

function operationsFromSpec(spec: OpenApi): Map<string, { path: string; method: string; schema?: Schema }> {
  const operations = new Map<string, { path: string; method: string; schema?: Schema }>();
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      if (!httpMethods.has(method.toLowerCase())) continue;
      const schema = operation.responses?.["200"]?.content?.["application/json"]?.schema;
      operations.set(`${method.toUpperCase()} ${path}`, { path, method: method.toUpperCase(), schema });
    }
  }
  return operations;
}

function fillPath(path: string): string {
  return path.split("/").map((segment) => {
    if (!segment.startsWith("{") || !segment.endsWith("}")) return segment;
    const name = segment.slice(1, -1);
    return encodeURIComponent(`${name}-demo`);
  }).join("/");
}

function typeMatches(value: Json | undefined, type: string | undefined): boolean {
  if (!type) return true;
  if (type === "object") return typeof value === "object" && value !== null && !Array.isArray(value);
  if (type === "array") return Array.isArray(value);
  if (type === "integer") return typeof value === "number" && Number.isInteger(value);
  if (type === "number") return typeof value === "number";
  if (type === "null") return value === null;
  return typeof value === type;
}

function validateBody(body: Record<string, Json>, schema: Schema | undefined, method: string, path: string): Finding[] {
  if (!schema) return [];
  const findings: Finding[] = [];
  for (const name of schema.required ?? []) {
    if (!(name in body)) findings.push({ code: "missing_required_field", method, path, detail: `Response is missing required field '${name}'.` });
  }
  for (const [name, propertySchema] of Object.entries(schema.properties ?? {})) {
    if (name in body && !typeMatches(body[name], propertySchema.type)) {
      findings.push({ code: "property_type_mismatch", method, path, detail: `Response field '${name}' should be ${propertySchema.type}.` });
    }
  }
  return findings;
}

async function reservePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") return reject(new Error("Could not reserve an ephemeral port."));
      const port = address.port;
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

export async function runContractAudit(): Promise<{ checkedAt: string; operationsChecked: number; findings: Finding[] }> {
  // A repair may edit api.ts during this process. Bypass Node's module cache so verification
  // inspects the saved source revision rather than the pre-repair module instance.
  const apiModuleUrl = new URL("./api.js", import.meta.url);
  apiModuleUrl.searchParams.set("audit", String(Date.now()));
  const { createSupportApiServer, apiRoutes } = await import(apiModuleUrl.href) as typeof import("./api.js");
  const spec = JSON.parse(await readFile(new URL("../contracts/openapi.json", import.meta.url), "utf8")) as OpenApi;
  const expected = operationsFromSpec(spec);
  const actual = new Map(apiRoutes.map((route) => [`${route.method} ${route.path}`, route]));
  const findings: Finding[] = [];

  for (const key of expected.keys()) {
    if (!actual.has(key)) {
      const { method, path } = expected.get(key)!;
      findings.push({ code: "implementation_missing", method, path, detail: "The OpenAPI operation has no implementation route." });
    }
  }
  for (const key of actual.keys()) {
    if (!expected.has(key)) {
      const route = actual.get(key)!;
      findings.push({ code: "route_undocumented", method: route.method, path: route.path, detail: "The implementation route is not present in the OpenAPI contract." });
    }
  }

  const port = await reservePort();
  const server = createSupportApiServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  try {
    for (const [key, operation] of expected) {
      if (!actual.has(key)) continue;
      const response = await fetch(`http://127.0.0.1:${port}${fillPath(operation.path)}`, { method: operation.method });
      const route = actual.get(key)!;
      if (response.status !== 200) {
        findings.push({ code: "status_mismatch", method: operation.method, path: operation.path, detail: `Expected HTTP 200, received ${response.status}.` });
        continue;
      }
      const body = await response.json() as Record<string, Json>;
      findings.push(...validateBody(body, operation.schema, operation.method, operation.path));
      if (route.summary.length === 0) findings.push({ code: "summary_missing", method: route.method, path: route.path, detail: "Route description is empty." });
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }

  return { checkedAt: new Date().toISOString(), operationsChecked: expected.size, findings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runContractAudit();
  console.log(JSON.stringify(result, null, 2));
  if (process.argv.includes("--strict") && result.findings.length > 0) process.exitCode = 1;
}
