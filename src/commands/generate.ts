import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import chalk from 'chalk';
import { loadResumeData } from '../loader.js';
import { generateMarkdown } from '../generators/markdown.js';
import { generateHTML } from '../generators/html.js';
import { generatePDF } from '../generators/pdf.js';
import { fetchPRsForOrg, enrichPRsWithFiles, getAuthMethod } from '../github.js';
import { analyzeWithClaude, generateProfessionalSummary } from '../analyzer.js';
import { parseJobPosting } from '../job-parser.js';
import type { ResumeVariant, OutputFormat, ResumeData, Position, JobPosting } from '../types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const outputDir = join(__dirname, '..', '..', 'output');

interface GenerateOptions {
  format?: string;
  variant?: string;
  job?: string;  // Job posting URL to tailor resume for
}

function ensureOutputDir(): void {
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }
}

function getFilename(name: string, variant: ResumeVariant, format: OutputFormat): string {
  const safeName = name.replace(/\s+/g, '');
  const variantSuffix = variant.charAt(0).toUpperCase() + variant.slice(1);
  return `${safeName}_Resume_${variantSuffix}.${format}`;
}

async function enrichPositionsFromGitHub(data: ResumeData): Promise<ResumeData> {
  const enrichedPositions: Position[] = [];

  for (const position of data.experience.positions) {
    if (position.githubOrg && (!position.summary || !position.highlights)) {
      console.log(chalk.yellow(`  Fetching PRs from ${position.githubOrg}...`));

      try {
        let prs = await fetchPRsForOrg(
          position.githubOrg,
          position.start,
          position.end
        );

        console.log(chalk.gray(`    Found ${prs.length} PRs`));

        if (prs.length > 0) {
          console.log(chalk.gray(`    Fetching file details for sample PRs...`));
          prs = await enrichPRsWithFiles(prs, position.githubOrg, 30);

          console.log(chalk.gray(`    Analyzing PRs with Claude...`));
          const generated = await analyzeWithClaude(prs, position);

          enrichedPositions.push({
            ...position,
            summary: position.summary || generated.summary,
            highlights: position.highlights || generated.highlights,
          });
        } else {
          enrichedPositions.push({
            ...position,
            summary: position.summary || `Software engineering at ${position.company}.`,
            highlights: position.highlights || ['Contributed to team projects and codebase'],
          });
        }
      } catch (error) {
        console.log(chalk.red(`    Failed: ${error}`));
        enrichedPositions.push({
          ...position,
          summary: position.summary || `Software development at ${position.company}.`,
          highlights: position.highlights || ['Contributed to team projects'],
        });
      }
    } else {
      enrichedPositions.push(position);
    }
  }

  return {
    ...data,
    experience: {
      positions: enrichedPositions,
    },
  };
}

export async function generate(options: GenerateOptions): Promise<void> {
  ensureOutputDir();

  let data = loadResumeData();
  let jobPosting: JobPosting | undefined;

  // Fetch and parse job posting if URL provided
  if (options.job) {
    console.log(chalk.blue(`\nFetching job posting from ${options.job}...\n`));
    try {
      jobPosting = await parseJobPosting(options.job);
      console.log(chalk.green(`  ✓ Parsed job posting`));
      if (jobPosting.title) {
        console.log(chalk.gray(`    Title: ${jobPosting.title}`));
      }
      if (jobPosting.company) {
        console.log(chalk.gray(`    Company: ${jobPosting.company}`));
      }
      console.log(chalk.gray(`    Skills: ${jobPosting.skills.slice(0, 5).join(', ')}...`));
      console.log();
    } catch (error) {
      console.log(chalk.yellow(`  ⚠ Could not parse job posting: ${error}`));
      console.log(chalk.gray(`    Continuing without job tailoring...\n`));
    }
  }

  // Check if any positions need GitHub enrichment
  const needsEnrichment = data.experience.positions.some(
    p => p.githubOrg && (!p.summary || !p.highlights)
  );

  if (needsEnrichment) {
    const authMethod = getAuthMethod();

    if (authMethod === 'gh-cli') {
      console.log(chalk.green('\nAuthenticated via GitHub CLI (gh)\n'));
    } else if (authMethod === 'env-var') {
      console.log(chalk.green('\nAuthenticated via GITHUB_TOKEN\n'));
    } else {
      console.log(chalk.yellow('\nWarning: No GitHub authentication found.'));
      console.log(chalk.gray('  Option 1: Install and auth gh CLI: gh auth login'));
      console.log(chalk.gray('  Option 2: Set GITHUB_TOKEN environment variable\n'));
    }

    console.log(chalk.blue('Enriching positions from GitHub PRs...\n'));
    data = await enrichPositionsFromGitHub(data);
  }

  const formats: OutputFormat[] = options.format
    ? [options.format as OutputFormat]
    : ['md', 'pdf'];
  const variants: ResumeVariant[] = options.variant
    ? [options.variant as ResumeVariant]
    : ['full', 'short'];

  // Generate professional summaries using Claude
  console.log(chalk.blue('Generating professional summaries...\n'));

  const generatedSummaries: Record<ResumeVariant, string> = {
    full: data.profile.summary.full,
    short: data.profile.summary.short,
  };

  for (const variant of variants) {
    const tailoredNote = jobPosting ? ' (tailored for job)' : '';
    console.log(chalk.gray(`  Generating ${variant} summary${tailoredNote}...`));
    try {
      const summary = await generateProfessionalSummary(
        data.profile,
        data.experience.positions,
        variant,
        jobPosting
      );
      generatedSummaries[variant] = summary;
      console.log(chalk.green(`  ✓ ${variant} summary generated`));
    } catch (error) {
      console.log(chalk.yellow(`  ⚠ Using default ${variant} summary`));
    }
  }

  // Update data with generated summaries
  data = {
    ...data,
    profile: {
      ...data.profile,
      summary: generatedSummaries,
    },
  };

  console.log(chalk.blue('\nGenerating resume files...\n'));

  for (const variant of variants) {
    for (const format of formats) {
      const filename = getFilename(data.profile.name, variant, format);
      const filepath = join(outputDir, filename);

      try {
        let content: string | Buffer;

        switch (format) {
          case 'md':
            content = generateMarkdown(data, variant);
            writeFileSync(filepath, content, 'utf-8');
            break;
          case 'html':
            content = generateHTML(data, variant);
            writeFileSync(filepath, content, 'utf-8');
            break;
          case 'pdf':
            content = await generatePDF(data, variant);
            writeFileSync(filepath, content);
            break;
        }

        console.log(chalk.green(`  ✓ ${filename}`));
      } catch (error) {
        console.log(chalk.red(`  ✗ ${filename}: ${error}`));
      }
    }
  }

  console.log(chalk.blue(`\nOutput written to: ${outputDir}\n`));
}
