import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// Run the same TypeScript parsers in Node checks and tests without a Next.js build.
export function load(name, base = new URL('../', import.meta.url)) {
  const file = new URL(name + '.ts', base);
  const require = createRequire(file);
  const local = id => {
    if (id.startsWith('@/')) return load(id.slice(2));
    if (id.startsWith('.') && !id.endsWith('.mjs')) return load(id, file);
    return require(id);
  };
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  });
  const mod = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${outputText}\n})`, { filename: fileURLToPath(file) })(local, mod, mod.exports);
  return mod.exports;
}
