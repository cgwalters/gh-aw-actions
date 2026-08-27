import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { createGatewayStderrPath, printGatewayStartupDiagnostics, redactGatewayDiagnostics } = require("./start_mcp_gateway.cjs");

const tempDirs = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("start_mcp_gateway.cjs diagnostics", () => {
  it("redacts credential-shaped stderr values", () => {
    const diagnostics = redactGatewayDiagnostics('Bearer secret-token\ntoken: abc\n"apiKey": "def"');

    expect(diagnostics).toBe('Bearer [REDACTED]\ntoken: [REDACTED]\n"apiKey": "[REDACTED]"');
  });

  it("creates owner-only temporary stderr capture outside the artifact directory", () => {
    const stderrPath = createGatewayStderrPath();
    tempDirs.push(path.dirname(stderrPath));

    expect(path.dirname(stderrPath)).toMatch(new RegExp(`^${os.tmpdir()}/gh-aw-mcp-gateway-`));
    expect(fs.statSync(path.dirname(stderrPath)).mode & 0o777).toBe(0o700);
  });

  it("prints only redacted stderr and withholds captured stdout", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gateway-diagnostics-test-"));
    tempDirs.push(dir);
    const stderrPath = path.join(dir, "stderr.log");
    const stdoutPath = path.join(dir, "gateway-output.json");
    fs.writeFileSync(stderrPath, "Bearer secret-token", { mode: 0o600 });
    fs.writeFileSync(stdoutPath, '{"apiKey":"secret-output"}', { mode: 0o600 });
    const error = vi.spyOn(global.core, "error").mockImplementation(() => {});

    printGatewayStartupDiagnostics(stderrPath, stdoutPath);

    expect(error).toHaveBeenCalledWith("Bearer [REDACTED]");
    expect(error).toHaveBeenCalledWith("Gateway stdout was captured but is not displayed because it may contain credentials.");
    expect(error).not.toHaveBeenCalledWith('{"apiKey":"secret-output"}');
  });
});
