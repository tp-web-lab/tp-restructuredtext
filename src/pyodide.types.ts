export interface PyProxy {
	toJs(options?: { dict_converter?: typeof Object.fromEntries }): unknown;
	destroy(): void;
}

export interface PyodideInterface {
	version?: string;
	/** Public Pyodide registry of successfully installed packages. */
	loadedPackages?: Record<string, string>;
	lockfile?: {
		packages: Record<string, { file_name: string; sha256: string }>;
	};
	loadPackage(packages: string | string[]): Promise<void>;
	runPythonAsync(code: string): Promise<unknown>;
	globals: {
		get(name: string): PyProxy | string | undefined;
		set(name: string, value: unknown): void;
		delete(name: string): boolean;
	};
}

export interface LoadPyodideOptions {
	indexURL: string;
}

export type LoadPyodide = (
	options: LoadPyodideOptions,
) => Promise<PyodideInterface>;

declare global {
	interface Window {
		loadPyodide?: LoadPyodide;
	}
}
