export const OVERSIZED_REQUEST_SOURCE = `const BASE64 = /^[A-Za-z0-9+/]+=*$/;
const isMedia = (value) =>
  ArrayBuffer.isView(value) ||
  value?.type === "Buffer" ||
  (typeof value === "string" && (value.startsWith("data:") || (value.length > 1000 && BASE64.test(value))));
const requestTokens = (request) =>
  Math.ceil(JSON.stringify(request, (_key, value) => (isMedia(value) ? "" : value)).length / 4);
const oversizedRequest = (request, window) => {
  if (window === undefined) return null;
  const tokens = requestTokens(request);
  return tokens <= window
    ? null
    : new Error("The request (" + tokens + " tokens) exceeds the available context size (" + window + " tokens)");
};
`;
