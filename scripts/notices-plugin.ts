import { createRequire } from 'node:module';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';

interface Manifest {
  name: string;
  version: string;
  license?: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}
async function manifest(directory: string): Promise<Manifest> {
  return JSON.parse(
    await readFile(resolve(directory, 'package.json'), 'utf8'),
  ) as Manifest;
}
async function packageDirectory(name: string, from: string) {
  const require = createRequire(resolve(from, 'package.json'));
  try {
    return dirname(require.resolve(`${name}/package.json`));
  } catch {
    /* Export maps may hide package.json. */
  }
  let directory = dirname(require.resolve(name));
  for (;;) {
    try {
      if ((await manifest(directory)).name === name) return directory;
    } catch {
      /* Look above dist/lib entry points. */
    }
    const parent = dirname(directory);
    if (parent === directory)
      throw new Error(`Cannot locate license manifest for ${name}.`);
    directory = parent;
  }
}
/** Include runtime dependency license text alongside the deployed static app. */
export function noticesPlugin(): Plugin {
  return {
    name: 'mindsprite-notices',
    apply: 'build',
    async generateBundle() {
      const root = resolve('.');
      const found = new Map<string, string>();
      const visit = async (
        name: string,
        from: string,
        optional = false,
      ): Promise<void> => {
        let directory: string;
        try {
          directory = await packageDirectory(name, from);
        } catch (error) {
          if (optional) return;
          throw error;
        }
        const pkg = await manifest(directory);
        const key = `${pkg.name}@${pkg.version}`;
        if (found.has(key)) return;
        const files = (await readdir(directory))
          .filter((name) => /^(licen[sc]e|copying|notice)(\.|$)/i.test(name))
          .sort();
        if (!files.length)
          throw new Error(
            `No license text found for runtime dependency ${key}.`,
          );
        const texts = await Promise.all(
          files.map(
            async (name) =>
              `${name}\n${await readFile(resolve(directory, name), 'utf8')}`,
          ),
        );
        found.set(
          key,
          `${key} (${pkg.license ?? 'see included license'})\n\n${texts.join('\n\n')}`,
        );
        for (const dependency of Object.keys({
          ...pkg.dependencies,
          ...pkg.optionalDependencies,
        }).sort())
          await visit(
            dependency,
            directory,
            dependency in (pkg.optionalDependencies ?? {}),
          );
      };
      const pkg = await manifest(root);
      for (const name of Object.keys(pkg.dependencies ?? {}).sort())
        await visit(name, root);
      const localUi = await readFile(
        resolve('src/shared/components/ui/LICENSE'),
        'utf8',
      );
      this.emitFile({
        type: 'asset',
        fileName: 'THIRD_PARTY_NOTICES.txt',
        source: `Mindsprite runtime dependency notices\n\nIncludes installed production dependencies; build/test tooling is excluded.\n\n${[
          ...found.entries(),
        ]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([, text]) => text)
          .join(
            '\n\n========================================\n\n',
          )}\n\n========================================\n\nLocal shadcn/ui adaptations\n${localUi}`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'LICENSE.txt',
        source: await readFile(resolve('LICENSE'), 'utf8'),
      });
    },
  };
}
