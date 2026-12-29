export function createDeps(customFetch: typeof fetch) {
  const bad1 = {
    fetch: fetch, // flag
  };
  const bad2 = {
    fetch: globalThis.fetch, // flag
  };
  const good1 = {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  };
  const good2 = {
    fetch: customFetch,
  };
  return [bad1, bad2, good1, good2];
}
