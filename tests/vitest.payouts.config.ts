import {defineConfig} from 'vitest/config';
export default defineConfig({resolve:{alias:{'@':new URL('../src',import.meta.url).pathname}},test:{include:['tests/connect-express.test.ts','tests/pass15-payout-boundaries.test.ts'],environment:'node'}});
