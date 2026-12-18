import type { SWIPLModule } from 'swipl-wasm';

export interface CallResult {
  done: boolean;
  /** Set when the query terminated with an uncaught Prolog exception */
  error?: boolean;
  /** The exception message, when `error` is set */
  message?: string;
}

interface CallOutput extends CallResult {
  resume: (res: string) => void; yield: unknown;
}

/** Boots a fresh SWIPL module loaded with the same reasoner image */
export type Spawn = (options?: Partial<EmscriptenModule>) => Promise<SWIPLModule>;

/**
 * The graph scoped builtins (log:collectAllIn, log:forAllIn, ...) run a
 * sub-reasoner. There is no shell in WebAssembly, so EYE yields the command
 * as exec(Args, File) instead: this runs it on a fresh module, writes its
 * output to File in the requesting module and answers "ok".
 */
async function exec(
  module: SWIPLModule,
  [argv, file]: [string[], string],
  spawn: Spawn,
  cb: (res: string) => Promise<string>,
): Promise<string> {
  const args = argv.slice(1);
  let out = '';
  let failed = false;
  const sub = await spawn({
    print: (str: string) => { out += `${str}\n`; },
    printErr: (str: string) => { failed ||= str.includes('** ERROR **'); },
  });
  for (const arg of args) {
    if (module.FS.analyzePath(arg, false).exists) {
      const slash = arg.lastIndexOf('/');
      if (slash > 0) {
        // @ts-ignore: mkdirTree exists in Emscripten FS but is not typed.
        sub.FS.mkdirTree(arg.slice(0, slash));
      }
      sub.FS.writeFile(arg, module.FS.readFile(arg));
    }
  }
  // eslint-disable-next-line no-use-before-define
  const res = await qaQuery(sub, 'main', args, cb, spawn);
  if (failed || res.error) {
    return 'error';
  }
  module.FS.writeFile(file, out);
  return 'ok';
}

export function buildQuery(name: string, args: string | string[]) {
  return `${name}(${
    /* istanbul ignore next */
    typeof args === 'string'
      ? `"${args}"`
      : `[${args.map((arg) => `'${arg}'`).join(', ')}]`}).`;
}

/**
 * Executes a question/answer query
 * @param Module The module to execute the query on
 * @param name The name of the query function
 * @param args The arguments of the query function
 * @param cb The callback for question/answering
 * @param spawn Boots the modules that run the sub-reasoners of graph scoped builtins
 * @returns The final result of the query
 */
export async function qaQuery(
  module: SWIPLModule,
  queryString: string,
  args: string | string[],
  cb: (res: string) => Promise<string>,
  spawn?: Spawn,
): Promise<CallResult> {
  let res = module.prolog.call(buildQuery(queryString, args), { async: true }) as CallOutput;
  while (!res.done) {
    const request = res.yield as { exec?: [[string[], string]] };
    const answer = spawn && request && typeof request === 'object' && request.exec
      ? exec(module, request.exec[0], spawn, cb)
      : cb(res.yield as string);
    // eslint-disable-next-line no-await-in-loop
    res = res.resume(await answer) as unknown as CallOutput;
  }
  return res;
}

/**
 * Executes a query
 * @param Module The module to execute the query on
 * @param name The name of the query function
 * @param args The arguments of the query function
 * @returns The result of the query
 */
export function query(Module: SWIPLModule, name: string, args: string[] | string) {
  return Module.prolog.query(buildQuery(name, args));
}

export function queryOnce(Module: SWIPLModule, name: string, args: string[] | string) {
  return query(Module, name, args).once();
}
