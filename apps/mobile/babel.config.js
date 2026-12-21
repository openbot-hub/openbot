// Hermes (iOS 15 and later) does not support `import.meta`. Some node_modules packages
// (effect, pulled in through @openbot/*) use it, so Babel rewrites it for native bundles.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [["babel-preset-expo", { unstable_transformImportMeta: true }]],
  };
};
