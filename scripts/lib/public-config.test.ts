// @effect-diagnostics nodeBuiltinImport:off - Tests exercise root env file precedence directly.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { loadRepoEnv } from "./public-config.ts";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    NodeFS.rmSync(directory, { recursive: true, force: true });
  }
});

describe("loadRepoEnv", () => {
  it("drops Clerk, relay, and OTLP trace settings from every source", () => {
    const repoRoot = makeTemporaryDirectory();
    NodeFS.writeFileSync(
      NodePath.join(repoRoot, ".env"),
      [
        "T3CODE_CLERK_PUBLISHABLE_KEY=pk_root",
        "T3CODE_RELAY_URL=https://root.example.test",
        "KEEP_ME=root",
        "",
      ].join("\n"),
    );
    NodeFS.writeFileSync(
      NodePath.join(repoRoot, ".env.local"),
      [
        "VITE_CLERK_JWT_TEMPLATE=template_local",
        "VITE_RELAY_OTLP_TRACES_URL=https://local.example.test",
        "",
      ].join("\n"),
    );

    const env = loadRepoEnv({
      baseEnv: {
        T3CODE_CLERK_CLI_OAUTH_CLIENT_ID: "oauth_ci",
        T3CODE_RELAY_CLIENT_OTLP_TRACES_TOKEN: "token_ci",
        EXPO_PUBLIC_OTLP_TRACES_DATASET: "dataset_ci",
      },
      repoRoot,
    });

    expect(Object.keys(env).filter((key) => /CLERK|RELAY_URL|OTLP_TRACES/u.test(key))).toEqual([]);
    expect(env.KEEP_ME).toBe("root");
  });
});

function makeTemporaryDirectory() {
  const directory = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3code-public-config-"));
  temporaryDirectories.push(directory);
  return directory;
}
