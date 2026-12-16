import '../shared/workspace-hooks.ts';
const script = process.argv[2] as string;
process.argv.splice(2, 1);
await import(script);
