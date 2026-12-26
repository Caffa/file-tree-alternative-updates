import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
    resolve: { alias: { main: fileURLToPath(new URL('./src/main.ts', import.meta.url)), modals: fileURLToPath(new URL('./src/modals.ts', import.meta.url)), settings: fileURLToPath(new URL('./src/settings.ts', import.meta.url)), utils: fileURLToPath(new URL('./src/utils', import.meta.url)), components: fileURLToPath(new URL('./src/components', import.meta.url)), hooks: fileURLToPath(new URL('./src/hooks', import.meta.url)) } },
    test: {
        environment: 'node',
    },
});
