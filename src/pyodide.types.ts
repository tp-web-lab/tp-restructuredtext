export interface PyProxy {
	toJs(options?: { dict_converter?: typeof Object.fromEntries }): unknown;
	destroy(): void;
}

export interface PyodideInterface {
	version?: string;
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
