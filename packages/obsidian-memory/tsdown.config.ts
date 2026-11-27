import { defineConfig } from 'tsdown'

/** DSH packages, React and node builtins are provided by the host runtime. */
const external = [/^@deepseek-ai\//, /^react($|\/)/, /^node:/]

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    core: 'src/brain-core.ts',
    client: 'src/client/index.ts',
  },
  outDir: 'lib',
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  dts: false,
  clean: true,
  external,
  tsconfig: 'tsconfig.json',
})
