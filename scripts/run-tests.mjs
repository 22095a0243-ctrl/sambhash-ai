import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const output = path.join(root, ".test-build");
const compiler = path.join(root, "node_modules", "typescript", "bin", "tsc");

try {
  const compile = spawnSync(process.execPath, [
    compiler,
    "--target", "es2020",
    "--module", "commonjs",
    "--moduleResolution", "node",
    "--esModuleInterop",
    "--skipLibCheck",
    "--types", "node",
    "--outDir", output,
    path.join(root, "tests", "campaign-scheduler.test.ts"),
    path.join(root, "tests", "razorpay-billing.test.ts"),
    path.join(root, "src", "lib", "campaign-scheduler.ts"),
    path.join(root, "src", "lib", "razorpay-billing.ts"),
    path.join(root, "src", "lib", "call-provider.ts"),
    path.join(root, "tests", "admin-security.test.ts"),
    path.join(root, "src", "lib", "admin", "policy.ts"),
    path.join(root, "src", "lib", "admin", "login-limit.ts"),
  ], { stdio: "inherit" });

  if (compile.status !== 0) {
    process.exitCode = compile.status ?? 1;
  } else {
    const run = spawnSync(process.execPath, ["--test", path.join(output, "tests", "campaign-scheduler.test.js"), path.join(output, "tests", "razorpay-billing.test.js"), path.join(output, "tests", "admin-security.test.js")], { stdio: "inherit" });
    process.exitCode = run.status ?? 1;
  }
} finally {
  rmSync(output, { recursive: true, force: true });
}
