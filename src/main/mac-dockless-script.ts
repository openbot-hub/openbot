export const DOCKLESS_APPKIT = `
ObjC.import("AppKit");
try {
  $.NSApplication.sharedApplication.setActivationPolicy($.NSApplicationActivationPolicyProhibited);
} catch {}
`;
