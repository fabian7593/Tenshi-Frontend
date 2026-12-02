// Old name of the command line: `npm run tw` became `npm run tf` when Tenshi Web became Tenshi Frontend.
// It still works for now and says so; it will be removed in a later release.
export {};
console.error("Note: the command is now `npm run tf -- <command>`; `tw` is a temporary alias.");
await import("./tf");
