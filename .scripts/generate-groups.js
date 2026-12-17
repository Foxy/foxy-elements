import { readdir, readFile, writeFile } from 'fs/promises';

const internalElementsURL = new URL('../src/elements/internal', import.meta.url);
const privateElementsURL = new URL('../src/elements/private', import.meta.url);
const publicElementsURL = new URL('../src/elements/public', import.meta.url);

const internalElements = await readdir(internalElementsURL, { withFileTypes: true });
const privateElements = await readdir(privateElementsURL, { withFileTypes: true });
const publicElements = await readdir(publicElementsURL, { withFileTypes: true });

const groups = [];

internalElements.forEach(file => {
  if (file.isDirectory()) {
    groups.push({
      name: `foxy-${file.name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`,
      files: `./src/elements/internal/${file.name}/**/*.test.ts`,
    });
  }
});

privateElements.forEach(file => {
  if (file.isDirectory()) {
    groups.push({
      name: `x-${file.name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`,
      files: `./src/elements/private/${file.name}/**/*.test.ts`,
    });
  }
});

publicElements.forEach(file => {
  if (file.isDirectory()) {
    groups.push({
      name: `foxy-${file.name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`,
      files: `./src/elements/public/${file.name}/**/*.test.ts`,
    });
  }
});

// The storefront elements build apart from the public ones (see rollup.config.js), so their
// directory is globbed here as well.
const storefrontElementsURL = new URL('../src/elements/storefront', import.meta.url);
const storefrontElements = await readdir(storefrontElementsURL, { withFileTypes: true });

// Some storefront entries only re-export a public element and have no tests of their own.
const hasTests = async name => {
  const files = await readdir(new URL(name, `${storefrontElementsURL}/`), { recursive: true });
  return files.some(file => file.endsWith('.test.ts'));
};
const testedStorefrontElements = [];
for (const file of storefrontElements) {
  if (file.isDirectory() && (await hasTests(file.name))) testedStorefrontElements.push(file);
}

testedStorefrontElements.forEach(file => {
  if (file.isDirectory()) {
    groups.push({
      name: `storefront-${file.name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`,
      files: `./src/elements/storefront/${file.name}/**/*.test.ts`,
    });
  }
});

// The mock HAL+JSON server is not a component directory, so it gets one group of its own. Without
// it there is nothing globbing ./src/server, and since the config has no top-level `files` key a
// test placed there is silently never run.
groups.push({
  name: 'server',
  files: './src/server/**/*.test.ts',
});

// Same reason as `server`: nothing else globs these directories, so their tests would never run.
groups.push({
  name: 'utils',
  files: './src/utils/**/*.test.ts',
});

groups.push({
  name: 'mixins',
  files: './src/mixins/**/*.test.ts',
});

const configURL = new URL('../web-test-runner.groups.js', import.meta.url);
const config = `export const groups = ${JSON.stringify(groups, null, 2)}`;

await writeFile(configURL, config, { encoding: 'utf-8' });
