// Entry point for make.fun's node22 runtime: `node main.ts`.
// The program itself is plain JavaScript in main.mjs; keeping main.ts to this
// one line keeps Node's TypeScript type-stripping pass off the hot path.
import './main.mjs';
