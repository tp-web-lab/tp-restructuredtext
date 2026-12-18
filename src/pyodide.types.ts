/** A Python object reference held by JavaScript. */
export interface PyProxy {
	/**
	 * Convert the referenced value to JavaScript.
	 * @param options Conversion rules for dictionaries.
	 * @returns The converted value.
	 */
	toJs(options?: { dict_converter?: typeof Object.fromEntries }): unknown;
	/**
	 * Release the Python reference.
	 * @returns No value.
	 */
	destroy(): void;
}

/** Subset of the Pyodide runtime used by the parser. */
export interface PyodideInterface {
	/** Runtime version reported by Pyodide. */
	version?: string;
	/** Public Pyodide registry of successfully installed packages. */
	loadedPackages?: Record<string, string>;
	/** Package filenames and integrity hashes used for retries. */
	lockfile?: {
		packages: Record<string, { file_name: string; sha256: string }>;
	};
	/**
	 * Install packages into the current runtime.
	 * @param packages Package names or URLs.
	 * @returns A promise that resolves when loading is complete.
	 */
	loadPackage(packages: string | string[]): Promise<void>;
	/**
	 * Evaluate Python source in the browser runtime.
	 * @param code Python program to execute.
	 * @returns The last expression result when available.
	 */
	runPythonAsync(code: string): Promise<unknown>;
	/** Namespace shared by the conversion script and its caller. */
	globals: {
		get(name: string): PyProxy | string | undefined;
		set(name: string, value: unknown): void;
		delete(name: string): boolean;
	};
}

/** Location of the Python runtime assets. */
export interface LoadPyodideOptions {
	/** Base URL for Pyodide files. */
	indexURL: string;
}

/**
 * Pyodide script entry point.
 * @param options Runtime asset location.
 * @returns The initialized runtime.
 */
export type LoadPyodide = (
	options: LoadPyodideOptions,
) => Promise<PyodideInterface>;

declare global {
	/** Browser globals provided by the Pyodide loader. */
	interface Window {
		/** Factory installed when the loader completes. */
		loadPyodide?: LoadPyodide;
	}
}
