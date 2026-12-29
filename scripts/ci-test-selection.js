const { spawnSync } = require("node:child_process");

const FULL_SUITE_PATTERNS = [
  /^app\.js$/,
  /^index\.html$/,
  /^styles\.css$/,
  /^package\.json$/,
  /^playwright\.config\.js$/,
  /^tests\/game-tracker\.spec\.js$/,
  /^vendor\//,
  /^manifest\.webmanifest$/,
  /^icon(?:-192)?\.png$/,
  /^icon\.svg$/,
  /^\.github\/workflows\//,
  /^scripts\//
];

function selectPlan(files) {
  if (!Array.isArray(files) || files.length === 0) {
    return { full: true, projects: [], reason: "No se pudo determinar el diff; se ejecuta todo." };
  }

  const normalized = files.map(file => file.replace(/\\/g, "/"));
  const fullFile = normalized.find(file => FULL_SUITE_PATTERNS.some(pattern => pattern.test(file)));
  if (fullFile) {
    return { full: true, projects: [], reason: "Cambio transversal: " + fullFile };
  }

  const projects = new Set();
  for (const file of normalized) {
    if (file === "sw.js" || file === "tests/service-worker.spec.js") {
      projects.add("chromium-service-worker");
      continue;
    }
    if (file === "tests/mobile-usability.spec.js") {
      projects.add("mobile-chromium");
      continue;
    }
    if (file.startsWith("worker/")) continue;
    if (/^(README|REQUIREMENTS|CHANGELOG)(\\.|$)/i.test(file) || file.startsWith("docs/")) continue;

    // Unknown paths are treated conservatively until explicitly classified.
    return { full: true, projects: [], reason: "Ruta sin clasificación: " + file };
  }

  return {
    full: false,
    projects: [...projects],
    reason: "Pruebas críticas más suites directamente afectadas."
  };
}

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", shell: false });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status || 1);
}

function main() {
  const baseSha = process.env.BASE_SHA || "";
  let files = [];
  if (/^[0-9a-f]{40}$/i.test(baseSha)) {
    const diff = spawnSync("git", ["diff", "--name-only", baseSha + "...HEAD"], { encoding: "utf8" });
    if (diff.status === 0) files = diff.stdout.split(/\\r?\\n/).filter(Boolean);
  }

  const plan = selectPlan(files);
  console.log("Archivos modificados:", files.length ? files.join(", ") : "(no disponibles)");
  console.log("Plan de pruebas:", plan.reason);

  if (plan.full) {
    run("npm", ["test"]);
    return;
  }

  // This tagged subset always protects core persistence and backup flows.
  run("npx", ["playwright", "test", "--grep", "@core"]);
  for (const project of plan.projects) {
    run("npx", ["playwright", "test", "--project=" + project]);
  }
}

if (require.main === module) main();

module.exports = { selectPlan };
