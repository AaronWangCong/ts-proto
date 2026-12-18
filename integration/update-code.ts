import * as fs from "fs";
import * as path from "path";
import { collectFiles, isWithinDir, resolveIntegrationTargets, runCommand } from "./script-helpers";

const integrationDir = __dirname;
const repoDir = path.resolve(integrationDir, "..");
const pluginPath = path.resolve(
  repoDir,
  process.platform === "win32" ? "protoc-gen-ts_proto.bat" : "protoc-gen-ts_proto",
);

main();

function main() {
  const targets = resolveIntegrationTargets(process.argv.slice(2), integrationDir, repoDir);

  for (const target of targets) {
    const testName = path.relative(integrationDir, target).replace(/\\/g, "/");
    console.log(`Test ${testName}`);

    const parametersPath = path.join(target, "parameters.txt");
    const parameters = fs.existsSync(parametersPath) ? fs.readFileSync(parametersPath, "utf8").trim() : "";
    const protoFiles = collectFiles(target, (filePath) => filePath.endsWith(".proto")).map((filePath) =>
      path.relative(target, filePath).replace(/\\/g, "/"),
    );

    if (protoFiles.length === 0) {
      console.log(`Skipping ${testName}: no proto files found`);
      console.log("");
      console.log("");
      continue;
    }

    const fixture = testName.split("/")[0];
    const sjzyMode =
      !isWithinDir(target, integrationDir) || fixture === "empty-repeated" || fixture?.startsWith("sjzy-") === true;
    const defaults = { annotateFilesWithVersion: false, sjzyMode, ...(sjzyMode ? { forceLong: "string" } : {}) };
    const explicitKeys = new Set(
      parameters.split(",").map((parameter) => parameter.substring(0, parameter.indexOf("="))),
    );
    const defaultParameters = Object.entries(defaults)
      .filter(([key]) => !explicitKeys.has(key))
      .map(([key, value]) => `${key}=${value}`);
    const tsProtoOpt = [...defaultParameters, parameters].filter(Boolean).join(",");

    runCommand(
      "protoc",
      [
        "--experimental_allow_proto3_optional",
        `--plugin=${pluginPath}`,
        `--ts_proto_opt=${tsProtoOpt}`,
        "--ts_proto_out=./",
        ...protoFiles,
      ],
      {
        cwd: target,
        env: {
          ...process.env,
          TS_PROTO_DEV: "1",
          TSX_TSCONFIG_PATH: path.join(repoDir, "tsconfig.json"),
        },
      },
    );

    console.log("");
    console.log("");
  }
}
