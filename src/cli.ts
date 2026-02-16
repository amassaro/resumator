#!/usr/bin/env node

import { Command } from 'commander';
import { generate } from './commands/generate.js';
import { sync } from './commands/sync.js';

const program = new Command();

program
  .name('resume')
  .description('CLI tool to generate resumes in multiple formats')
  .version('1.0.0');

program
  .command('generate')
  .description('Generate resume files')
  .option('-f, --format <format>', 'Output format: md, pdf, or html')
  .option('-v, --variant <variant>', 'Resume variant: full or short')
  .option('-j, --job <url>', 'Job posting URL to tailor resume for')
  .action(generate);

program
  .command('sync')
  .description('Sync GitHub repositories to projects.yaml')
  .option('-u, --user <username>', 'GitHub username', 'amassaro')
  .action(sync);

program.parse();
