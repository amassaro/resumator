import chalk from 'chalk';
import { syncProjects } from '../github.js';

interface SyncOptions {
  user?: string;
}

const DEFAULT_USER = 'amassaro';

export async function sync(options: SyncOptions): Promise<void> {
  const username = options.user || DEFAULT_USER;

  console.log(chalk.blue(`\nSyncing GitHub repositories for ${username}...\n`));

  try {
    const projects = await syncProjects(username);

    console.log(chalk.green(`  ✓ Synced ${projects.repos.length} repositories\n`));

    projects.repos.forEach(repo => {
      const stars = repo.stars > 0 ? chalk.yellow(` ★${repo.stars}`) : '';
      const lang = repo.language ? chalk.gray(` (${repo.language})`) : '';
      console.log(`    ${repo.name}${lang}${stars}`);
    });

    console.log(chalk.blue('\nProjects saved to data/projects.yaml\n'));
  } catch (error) {
    console.log(chalk.red(`  ✗ Failed to sync: ${error}\n`));
    process.exit(1);
  }
}
