import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Transpile the shared workspace package (plain CommonJS) for the app.
  transpilePackages: ["@rtkm/shared"],
  // npm-workspaces monorepo: trace server files from the repo root (where the single
  // package-lock.json and hoisted node_modules live), so the standalone server that
  // AWS Amplify deploys includes @rtkm/shared and every hoisted dependency.
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
