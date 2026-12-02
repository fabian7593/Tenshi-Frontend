/** What the commands need from the machine, so tests can replace it. */
export interface CliIo {
  out: (line: string) => void;
  err: (line: string) => void;
  cwd: string;
  env: Readonly<Record<string, string | undefined>>;
  nodeVersion: string;
  files: FileSystem;
  /** Downloads a text (http or https), with a deadline and a size cap. */
  fetchText: (url: string) => Promise<string>;
  /** Runs `npm <args>` and returns its exit code. */
  runNpm: (args: readonly string[]) => number;
}

export interface FileSystem {
  read: (path: string) => string | null;
  write: (path: string, content: string) => void;
  exists: (path: string) => boolean;
  join: (...parts: string[]) => string;
}
