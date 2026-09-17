const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const roots = [
  path.join(process.cwd(), 'apps', 'api', 'src'),
  path.join(process.cwd(), 'packages', 'contracts', 'src'),
  path.join(process.cwd(), 'packages', 'core', 'src'),
  path.join(process.cwd(), 'apps', 'web', 'src')
];
const files = [];
for (const root of roots) walk(root);
let failures = 0;
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const result = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      experimentalDecorators: true,
      emitDecoratorMetadata: true,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX
    },
    fileName: file,
    reportDiagnostics: true
  });
  const diagnostics = result.diagnostics || [];
  const errors = diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error);
  if (errors.length) {
    failures += errors.length;
    console.error(`\n${file}`);
    for (const d of errors) console.error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  }
}
if (failures) {
  console.error(`\nMeterix full-stack TypeScript transpile check failed with ${failures} syntax diagnostic(s).`);
  process.exit(1);
}
console.log(`Meterix full-stack TypeScript transpile check passed for ${files.length} source file(s).`);

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) files.push(full);
  }
}
