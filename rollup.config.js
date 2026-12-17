import alias from '@rollup/plugin-alias';
import babel from '@rollup/plugin-babel';
import commonjs from '@rollup/plugin-commonjs';
import copy from 'rollup-plugin-copy';
import { createRequire } from 'module';
import multiInput from 'rollup-plugin-multi-input';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { paramCase } from 'change-case';
import path from 'path';
import replace from '@rollup/plugin-replace';
import { terser } from 'rollup-plugin-terser';
import typescript from '@rollup/plugin-typescript';

const require = createRequire(import.meta.url);
const tailwindConfig = require('./tailwind.config.cjs');
const tailwindInJs = require('./.build/rollup-plugin-tailwind-in-js.cjs');

const FIXED_CDN = '"https://static.www.foxycart.com/beta/foxy-elements/0.3.0"';

// The folder a storefront script was loaded from. Its chunks sit beside the
// entry scripts, so this is the release's own folder wherever it is hosted.
const OWN_FOLDER = 'new URL(".", import.meta.url).href.slice(0, -1)';

// The storefront elements build apart but into the same folder. They carry their
// translations, so a page gets the strings of the same release. The storefront
// build also makes the public elements that sit on store pages, so the public
// build leaves those out: one script per name.
const STOREFRONT_ALSO = ['CustomerPortal', 'Donation', 'ItemsForm'];
const builds = [
  { input: 'src/elements/public', output: 'dist/cdn', cdn: FIXED_CDN, skip: STOREFRONT_ALSO },
  { input: 'src/elements/storefront', output: 'dist/cdn', cdn: OWN_FOLDER, skip: [] },
];

export default builds.map(build => ({
  input: [
    `${build.input}/*/index.ts`,
    ...build.skip.map(name => `!${build.input}/${name}/index.ts`),
  ],
  output: {
    dir: build.output,
    format: 'esm',
    chunkFileNames: 'shared-[hash].js',
  },
  plugins: [
    multiInput({
      relative: build.input,
      transformOutputPath: output => `foxy-${paramCase(path.dirname(output))}.js`,
    }),

    alias({
      entries: [
        {
          find: /@foxy\.io\/sdk\/(.*)/,
          replacement: '@foxy.io/sdk/dist/esm/$1',
        },
      ],
    }),

    nodeResolve({ browser: true }),
    tailwindInJs({ config: tailwindConfig, extensions: ['.ts'] }),
    typescript({ outDir: build.output }),
    commonjs(),

    babel({
      babelHelpers: 'bundled',
      extensions: ['.ts'],
      plugins: [
        [
          'template-html-minifier',
          {
            modules: {
              'lit-html': ['html'],
              'lit-element': ['html', { name: 'css', encapsulation: 'style' }],
            },
            strictCSS: true,
            failOnError: false,
            htmlMinifier: {
              collapseWhitespace: true,
              conservativeCollapse: true,
              removeComments: true,
              caseSensitive: true,
              minifyCSS: true,
            },
          },
        ],
      ],
      presets: [
        [
          '@babel/preset-env',
          {
            spec: true,
            bugfixes: true,
            modules: false,
            targets: {
              esmodules: true,
            },
          },
        ],
      ],
    }),

    replace({
      'process.env.NODE_ENV': '"production"',
      'process.env.FOXY_CDN': build.cdn,
    }),

    terser(),
    copy({ targets: [{ src: 'src/static/translations/*', dest: `${build.output}/translations` }] }),
  ].filter(Boolean),
}));
