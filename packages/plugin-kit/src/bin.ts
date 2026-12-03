#!/usr/bin/env node
/**
 * The `msm-plugin` command of the published package (`dist/cli.js`).
 *
 * @packageDocumentation
 */

import { main } from './cli.ts';

process.exitCode = await main(process.argv.slice(2));
