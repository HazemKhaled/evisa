/**
 * The OpenNext build writes `.open-next/worker.js` beside this app, and it has
 * no type declarations of its own. The custom entrypoint in `src/worker.ts`
 * imports it, so the shape it uses is declared here: a change to the generated
 * worker's surface then shows up as a type error at that import.
 */
declare module "*.open-next/worker.js" {
  const handler: {
    fetch: (
      request: Request,
      env: CloudflareEnv,
      ctx: unknown
    ) => Promise<Response>;
  };
  export default handler;
}
