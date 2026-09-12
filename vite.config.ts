import path, { resolve } from "node:path";

import { glob } from "glob";
import type { PreRenderedChunk } from "rolldown";
import { defineConfig } from "vitest/config";

function sanitizeChunkName(name: string): string {
	return name
		.replaceAll("\\\\", "/")
		.replace(/^(\.\.\/)+/g, "")
		.replace(/^\/+/, "")
		.replace(/[:]/g, "_")
		.replace(/\0/g, "");
}

const sourceFiles = await glob("src/**/*.ts", {
	ignore: ["src/**/*.test.ts", "src/**/*.d.ts"],
	posix: true,
});
const entries = Object.fromEntries(
	sourceFiles.map((file) => {
		const withoutExtension = file.replace(/\.ts$/, "");
		return [path.posix.relative("src", withoutExtension), resolve(file)];
	}),
);

export default defineConfig({
	resolve: {
		alias: {
			"/tp-loader.js": resolve("scripts/tp-loader.ts"),
		},
	},
	build: {
		lib: {
			entry: entries,
			name: "tp-restructuredtext",
			formats: ["es"],
		},
		outDir: resolve(import.meta.dirname, "dist"),
		rolldownOptions: {
			external: [/^@tp\/tp-markdown(?:\/|$)/],
			output: {
				format: "es",
				entryFileNames: (chunk: PreRenderedChunk) =>
					chunk.name === "restructuredtext"
						? "tp-restructuredtext.js"
						: `${sanitizeChunkName(chunk.name)}.js`,
				chunkFileNames: (chunk: PreRenderedChunk) =>
					`chunks/${sanitizeChunkName(chunk.name)}.js`,
			},
		},
		sourcemap: true,
	},
	server: { open: "/index.html" },
	test: { environment: "node" },
});
