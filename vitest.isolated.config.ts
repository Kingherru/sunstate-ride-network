/** Pure and ephemeral-database checks must not be rewritten into SSR RPC stubs. */
export default { test: { maxWorkers: 1 }, resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } } };
