import { runYarn } from "./script-helpers";

for (const project of process.argv.slice(2)) {
  console.log(`Checking ${project}`);
  runYarn(["tsc", "--noEmit", "-p", project]);
}
