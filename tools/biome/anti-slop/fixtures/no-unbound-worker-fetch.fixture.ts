export function createDeps(customFetch: typeof fetch, deps: { fetch: typeof fetch }) {
  const { fetch: extracted } = deps;
  const bad1 = {
    fetch: fetch, // flag
  };
  const bad2 = {
    fetch: globalThis.fetch, // flag
  };
  const bad3 = {
    fetch, // flag
  };
  const good1 = {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  };
  const good2 = {
    fetch: customFetch,
  };
  const good3 = {
    fetch: extracted,
  };
  return [bad1, bad2, bad3, good1, good2, good3];
}
