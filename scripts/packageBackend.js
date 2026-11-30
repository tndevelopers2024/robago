// scripts/packageBackend.js
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = process.cwd();
const staging = path.join(root, ".deploy-staging");
const zipFile = path.join(root, "robago-backend-deploy.zip");

console.log("📦 Preparing Robago Backend package for Hostinger...");

// 1. Clean previous staging & zip
fs.rmSync(staging, { recursive: true, force: true });
fs.rmSync(zipFile, { force: true });

// 2. Build shared first
console.log("🔨 Building @robago/shared...");
execSync("pnpm --filter @robago/shared run build", { stdio: "inherit" });

// 3. Create staging directory
fs.mkdirSync(path.join(staging, "apps"), { recursive: true });
fs.mkdirSync(path.join(staging, "packages"), { recursive: true });

// 4. Copy packages/shared and apps/backend
console.log("📂 Copying workspace packages...");
execSync(`cp -r packages/shared "${path.join(staging, "packages")}"`);
execSync(`cp -r apps/backend "${path.join(staging, "apps")}"`);

// Clean node_modules, dist, and .tsbuildinfo inside staging
execSync(`rm -rf "${path.join(staging, "packages/shared/node_modules")}" "${path.join(staging, "apps/backend/node_modules")}"`);
execSync(`rm -rf "${path.join(staging, "packages/shared/dist")}" "${path.join(staging, "apps/backend/dist")}"`);
execSync(`find "${staging}" -name "tsconfig.tsbuildinfo" -delete`);

// 5. Copy root config files
fs.copyFileSync(path.join(root, "tsconfig.base.json"), path.join(staging, "tsconfig.base.json"));
fs.copyFileSync(path.join(root, "pnpm-lock.yaml"), path.join(staging, "pnpm-lock.yaml"));

// 6. Generate Hostinger pnpm-workspace.yaml
fs.writeFileSync(
    path.join(staging, "pnpm-workspace.yaml"),
`packages:
  - "apps/backend"
  - "packages/shared"
`,
);

// 7. Generate Hostinger root package.json
const sourceRootPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const rootPkg = {
    name: "robago-backend-deploy",
    private: true,
    version: "0.0.0",
    type: "module",
    packageManager: "pnpm@10.28.0",
    scripts: {
        build: "pnpm --filter @robago/shared run build && pnpm --filter @robago/backend run build",
        start: "node server.js",
        "seed:all": "pnpm --filter @robago/backend run seed:all",
    },
    devDependencies: {
        typescript: sourceRootPkg.devDependencies?.typescript ?? "~6.0.3",
    },
    ...(sourceRootPkg.pnpm ? { pnpm: sourceRootPkg.pnpm } : {}),
};
fs.writeFileSync(path.join(staging, "package.json"), JSON.stringify(rootPkg, null, 2));

// 8. Generate root server.js entry file
fs.writeFileSync(
    path.join(staging, "server.js"),
    `import "./apps/backend/dist/server.js";\n`,
);

// 9. Build production .env from local gitignored apps/backend/.env (never hardcode secrets in this script)
const localEnvPath = path.join(root, "apps/backend/.env");
if (fs.existsSync(localEnvPath)) {
    const rawEnv = fs.readFileSync(localEnvPath, "utf8");
    const prodEnv = rawEnv
        .split(/\r?\n/)
        .map((line) => {
            if (/^\s*NODE_ENV=/.test(line)) return "NODE_ENV=production";
            if (/^\s*CORS_ORIGIN=/.test(line)) return "CORS_ORIGIN=*";
            return line;
        })
        .join("\n");
    fs.writeFileSync(path.join(staging, ".env"), prodEnv.endsWith("\n") ? prodEnv : prodEnv + "\n");
} else {
    console.warn("⚠️  apps/backend/.env not found — configure environment variables in Hostinger's panel.");
}

// 10. Zip it
console.log(`🗜️ Creating ${path.basename(zipFile)}...`);
execSync(`cd "${staging}" && zip -r -q "${zipFile}" .`, { stdio: "inherit" });

// Clean staging
fs.rmSync(staging, { recursive: true, force: true });

const stats = fs.statSync(zipFile);
const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
console.log(`✅ Success! Created: ${path.basename(zipFile)} (${sizeMB} MB)`);
