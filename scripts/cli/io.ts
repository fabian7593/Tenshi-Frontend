/** What the commands need from the machine, so tests can replace it. */
export interface CliIo {
  out: (line: string) => void;
  err: (line: string) => void;
  cwd: string;
  env: Readonly<Record<string, string | undefined>>;
  nodeVersion: string;
  files: FileSystem;
  /** Downloads a text (http or https), with a deadline and a size cap. */
  fetchText: (url: string, headers?: Readonly<Record<string, string>>) => Promise<string>;
  /** Asks one question on the terminal; `secret` hides what is typed. Absent when there is no terminal. */
  ask?: (question: string, options?: { secret?: boolean }) => Promise<string>;
  /** The text as the formatter of the project writes it. Absent when there is none: the text stays as it is. */
  format?: (path: string, text: string) => Promise<string>;
  /** Reads everything that was piped into the process (for `--api-key-stdin`). */
  readStdin?: () => Promise<string>;
  /** Runs a program with extra environment variables (the rest of the environment is kept); returns its exit code. */
  run?: (file: string, args: readonly string[], env: Readonly<Record<string, string>>) => number;
  /** Runs `npm <args>` and returns its exit code. */
  runNpm: (args: readonly string[]) => number;
}

export interface FileSystem {
  read: (path: string) => string | null;
  write: (path: string, content: string) => void;
  exists: (path: string) => boolean;
  join: (...parts: string[]) => string;
}
