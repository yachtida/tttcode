// TTTCode: fails when an upstream merge reopens a path that sends data to T3 or third-party analytics.
// @effect-diagnostics nodeBuiltinImport:off globalConsole:off - Standalone CI check that runs before any Effect runtime exists.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";

interface KillSwitch {
  readonly file: string;
  readonly pattern: RegExp;
  readonly why: string;
}

const KILL_SWITCHES: ReadonlyArray<KillSwitch> = [
  {
    file: "apps/server/src/telemetry/AnalyticsService.ts",
    pattern:
      /const TTTCODE_ANALYTICS_ENABLED: boolean = false;[\s\S]*const enabledAtStartup = TTTCODE_ANALYTICS_ENABLED;/u,
    why: "product analytics and agent feedback to ingest.t3.codes",
  },
  {
    file: "packages/shared/src/otelEnvironment.ts",
    pattern: /export const isRelayTracingEnabled = \(_env[^)]*\) =>\s*false;/u,
    why: "relay connection traces (Axiom)",
  },
  {
    file: "apps/desktop/src/updates/DesktopUpdates.ts",
    pattern:
      /const TTTCODE_AUTO_UPDATES_DISABLED: boolean = true;[\s\S]*if \(TTTCODE_AUTO_UPDATES_DISABLED\)/u,
    why: "desktop update checks against GitHub Releases",
  },
  {
    file: "apps/server/src/provider/ModelManifest.ts",
    pattern:
      /const TTTCODE_REMOTE_MANIFEST_ENABLED: boolean = false;[\s\S]*if \(!TTTCODE_REMOTE_MANIFEST_ENABLED\) return manifest;/u,
    why: "hourly model manifest fetch from upstream's GitHub",
  },
  {
    file: "packages/contracts/src/settings.ts",
    pattern:
      /enableProviderUpdateChecks: Schema\.Boolean\.pipe\(\s*Schema\.withDecodingDefault\(Effect\.succeed\(false\)\),?\s*\)/u,
    why: "provider CLI version lookups on startup (Antigravity, Muse, npm)",
  },
  {
    file: "apps/server/src/environment/ServerEnvironment.ts",
    pattern: /npmReleaseLookup: false,/u,
    why: "background npm registry release lookups",
  },
  {
    file: "scripts/lib/public-config.ts",
    pattern:
      /CLOUD_CONFIG_KEY = \/CLERK\|RELAY_URL\|OTLP_TRACES\/u;[\s\S]*filter\(\(\[key\]\) => !CLOUD_CONFIG_KEY\.test\(key\)\)/u,
    why: "Clerk sign-in, T3 Connect relay, and OTLP trace config baked into builds",
  },
];

// Product code that may mention these hosts; anything new needs a review.
const KNOWN_HOST_REFERENCES: Readonly<Record<string, ReadonlyArray<string>>> = {
  "ingest.t3.codes": ["apps/server/src/telemetry/AnalyticsService.ts"],
  "relay.t3.codes": [],
};

// Analytics and error-reporting SDKs that must not enter the shipped server, web, or desktop code.
const FORBIDDEN_SDK =
  /from\s+["'](?:posthog-[\w-]+|posthog|@sentry\/[\w-]+|@segment\/[\w-]+|mixpanel[\w-]*|@amplitude\/[\w-]+|@datadog\/[\w-]+|@bugsnag\/[\w-]+|@vercel\/analytics|statsig-[\w-]+|@statsig\/[\w-]+|@axiomhq\/[\w-]+|logrocket)["']/u;

const PRODUCT_PATHS = ["apps/server/src", "apps/web/src", "apps/desktop/src", "packages"];
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/u;
const TEST_FILE = /\.(?:test|spec|browser)\.[cm]?[jt]sx?$|\/(?:test|__tests__|fixtures)\//u;

const trackedFiles = NodeChildProcess.execFileSync("git", ["ls-files", "--", ...PRODUCT_PATHS], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
})
  .split("\n")
  .filter((file) => SOURCE_FILE.test(file) && !TEST_FILE.test(file));

const failures: Array<string> = [];

for (const killSwitch of KILL_SWITCHES) {
  const source = NodeFS.readFileSync(killSwitch.file, "utf8");
  if (!killSwitch.pattern.test(source)) {
    failures.push(`${killSwitch.file}: kill switch for ${killSwitch.why} is missing or changed.`);
  }
}

for (const file of trackedFiles) {
  const source = NodeFS.readFileSync(file, "utf8");
  for (const [host, allowed] of Object.entries(KNOWN_HOST_REFERENCES)) {
    if (source.includes(host) && !allowed.includes(file)) {
      failures.push(`${file}: new reference to ${host}.`);
    }
  }
  const sdk = FORBIDDEN_SDK.exec(source);
  if (sdk) failures.push(`${file}: imports analytics SDK (${sdk[0]}).`);
}

if (failures.length > 0) {
  console.error("TTTCode privacy guard failed:\n" + failures.map((line) => `- ${line}`).join("\n"));
  process.exit(1);
}
console.log(`TTTCode privacy guard passed (${trackedFiles.length} files checked).`);
