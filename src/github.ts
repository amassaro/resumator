import { Octokit } from '@octokit/rest';
import { execSync } from 'child_process';
import type { Project, Projects, GitHubPR, GeneratedContent } from './types.js';
import { loadProjects, saveProjects } from './loader.js';

const DEFAULT_USER = 'amassaro';

let _octokit: Octokit | null = null;
let _authMethod: string = 'none';

function getGitHubToken(): string | undefined {
  // First, try gh CLI
  try {
    const token = execSync('gh auth token', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();

    if (token) {
      _authMethod = 'gh-cli';
      return token;
    }
  } catch {
    // gh CLI not available or not authenticated
  }

  // Fall back to environment variable
  if (process.env.GITHUB_TOKEN) {
    _authMethod = 'env-var';
    return process.env.GITHUB_TOKEN;
  }

  _authMethod = 'none';
  return undefined;
}

function getOctokit(): Octokit {
  if (!_octokit) {
    const token = getGitHubToken();
    _octokit = new Octokit({ auth: token });
  }
  return _octokit;
}

export function getAuthMethod(): string {
  if (!_octokit) getOctokit(); // Initialize to determine auth method
  return _authMethod;
}

export async function fetchGitHubRepos(username: string): Promise<Project[]> {
  const { data: repos } = await getOctokit().repos.listForUser({
    username,
    sort: 'updated',
    direction: 'desc',
    per_page: 100,
  });

  return repos
    .filter(repo => !repo.fork && !repo.archived)
    .map(repo => ({
      name: repo.name,
      description: repo.description || '',
      url: repo.html_url,
      language: repo.language || 'Unknown',
      stars: repo.stargazers_count || 0,
      updated: repo.updated_at || '',
    }));
}

export async function syncProjects(username: string): Promise<Projects> {
  const currentProjects = loadProjects();
  const manualProjects = currentProjects.repos.filter(p => p.manual);

  const githubProjects = await fetchGitHubRepos(username);

  const mergedProjects: Projects = {
    repos: [
      ...githubProjects,
      ...manualProjects,
    ],
  };

  saveProjects(mergedProjects);
  return mergedProjects;
}

function parseDate(dateStr: string): Date {
  if (dateStr === 'present') {
    return new Date();
  }
  const [year, month] = dateStr.split('-');
  return new Date(parseInt(year), parseInt(month) - 1, 1);
}

export async function fetchPRsForOrg(
  org: string,
  startDate: string,
  endDate: string,
  username: string = DEFAULT_USER
): Promise<GitHubPR[]> {
  const start = parseDate(startDate);
  const end = parseDate(endDate);

  // Format dates for GitHub search API
  const startStr = start.toISOString().split('T')[0];
  const endStr = end.toISOString().split('T')[0];

  // Search for PRs authored by user in org within date range
  const query = `type:pr author:${username} org:${org} created:${startStr}..${endStr}`;

  const prs: GitHubPR[] = [];
  let page = 1;

  while (true) {
    const { data } = await getOctokit().search.issuesAndPullRequests({
      q: query,
      sort: 'created',
      order: 'desc',
      per_page: 100,
      page,
    });

    if (data.items.length === 0) break;

    for (const item of data.items) {
      // Extract repo name from URL
      const urlParts = item.html_url.split('/');
      const repo = urlParts[urlParts.length - 3];

      prs.push({
        title: item.title,
        body: item.body || '',
        url: item.html_url,
        repo,
        createdAt: item.created_at,
        mergedAt: (item as any).pull_request?.merged_at || null,
        additions: 0,
        deletions: 0,
        labels: item.labels.map((l: any) => (typeof l === 'string' ? l : l.name)),
      });
    }

    if (data.items.length < 100) break;
    page++;
  }

  return prs;
}

export async function enrichPRsWithFiles(
  prs: GitHubPR[],
  org: string,
  maxPRs: number = 30
): Promise<GitHubPR[]> {
  // Only fetch files for a sample of PRs to avoid rate limits
  const toEnrich = prs.slice(0, maxPRs);
  const rest = prs.slice(maxPRs);

  const enriched: GitHubPR[] = [];

  for (const pr of toEnrich) {
    try {
      // Extract PR number from URL
      const prNumber = parseInt(pr.url.split('/').pop() || '0');
      if (!prNumber) {
        enriched.push(pr);
        continue;
      }

      const { data: files } = await getOctokit().pulls.listFiles({
        owner: org,
        repo: pr.repo,
        pull_number: prNumber,
        per_page: 30,
      });

      enriched.push({
        ...pr,
        files: files.map(f => f.filename),
      });
    } catch {
      // If we can't fetch files, just use the PR without files
      enriched.push(pr);
    }
  }

  return [...enriched, ...rest];
}

export function generateContentFromPRs(prs: GitHubPR[], company: string): GeneratedContent {
  if (prs.length === 0) {
    return {
      summary: `Software development and engineering contributions at ${company}.`,
      highlights: ['Contributed to team projects and codebase improvements'],
    };
  }

  // Analyze PRs to extract themes and technologies
  const repos = [...new Set(prs.map(pr => pr.repo))];
  const allText = prs.map(pr => `${pr.title} ${pr.body}`).join(' ').toLowerCase();

  // Extract technology keywords
  const techKeywords = extractTechKeywords(allText);
  const actionKeywords = extractActionKeywords(prs);

  // Generate summary
  const summary = generateSummary(prs, repos, techKeywords, company);

  // Generate highlights from top PRs
  const highlights = generateHighlights(prs, actionKeywords);

  return { summary, highlights };
}

function extractTechKeywords(text: string): string[] {
  const techTerms = [
    'react', 'typescript', 'javascript', 'python', 'rust', 'go', 'java', 'c#', '.net',
    'node', 'express', 'fastapi', 'django', 'flask', 'rails', 'angular', 'vue',
    'postgresql', 'mysql', 'mongodb', 'redis', 'elasticsearch', 'dynamodb',
    'aws', 'gcp', 'azure', 'kubernetes', 'docker', 'terraform',
    'graphql', 'rest', 'api', 'microservices', 'serverless',
    'ci/cd', 'jenkins', 'github actions', 'testing', 'unit test',
  ];

  return techTerms.filter(term => text.includes(term));
}

function extractActionKeywords(prs: GitHubPR[]): Map<string, number> {
  const actions = new Map<string, number>();
  const actionPatterns = [
    { pattern: /\b(add|implement|create|build)\b/i, action: 'implemented' },
    { pattern: /\b(fix|resolve|patch|bug)\b/i, action: 'fixed' },
    { pattern: /\b(refactor|improve|optimize|enhance)\b/i, action: 'improved' },
    { pattern: /\b(update|upgrade|migrate)\b/i, action: 'updated' },
    { pattern: /\b(test|spec|coverage)\b/i, action: 'tested' },
    { pattern: /\b(document|docs|readme)\b/i, action: 'documented' },
  ];

  for (const pr of prs) {
    const text = `${pr.title} ${pr.body}`;
    for (const { pattern, action } of actionPatterns) {
      if (pattern.test(text)) {
        actions.set(action, (actions.get(action) || 0) + 1);
      }
    }
  }

  return actions;
}

function generateSummary(
  prs: GitHubPR[],
  repos: string[],
  tech: string[],
  company: string
): string {
  const prCount = prs.length;
  const repoCount = repos.length;

  let summary = `Contributed ${prCount} pull requests across ${repoCount} repositories at ${company}`;

  if (tech.length > 0) {
    const topTech = tech.slice(0, 4).join(', ');
    summary += `, working with ${topTech}`;
  }

  summary += '.';

  return summary;
}

function generateHighlights(prs: GitHubPR[], actions: Map<string, number>): string[] {
  const highlights: string[] = [];

  // Group PRs by repo for better highlights
  const prsByRepo = new Map<string, GitHubPR[]>();
  for (const pr of prs) {
    const repoPRs = prsByRepo.get(pr.repo) || [];
    repoPRs.push(pr);
    prsByRepo.set(pr.repo, repoPRs);
  }

  // Generate highlight for each significant repo
  for (const [repo, repoPRs] of prsByRepo) {
    if (repoPRs.length >= 2) {
      const topPR = repoPRs[0];
      highlights.push(`${capitalizeFirst(cleanPRTitle(topPR.title))} in ${formatRepoName(repo)}`);
    }
  }

  // Add action-based highlights
  const sortedActions = [...actions.entries()].sort((a, b) => b[1] - a[1]);
  for (const [action, count] of sortedActions.slice(0, 2)) {
    if (count >= 3 && highlights.length < 6) {
      highlights.push(`${capitalizeFirst(action)} ${count}+ features and improvements`);
    }
  }

  // Take top PRs if we don't have enough highlights
  if (highlights.length < 3) {
    for (const pr of prs.slice(0, 5 - highlights.length)) {
      const cleaned = cleanPRTitle(pr.title);
      if (cleaned.length > 10) {
        highlights.push(capitalizeFirst(cleaned));
      }
    }
  }

  return highlights.slice(0, 6);
}

function cleanPRTitle(title: string): string {
  // Remove common PR prefixes and clean up
  return title
    .replace(/^\[.*?\]\s*/, '')
    .replace(/^(feat|fix|chore|docs|refactor|test|style)[\s:()]*\s*/i, '')
    .replace(/^(WIP|Draft)[\s:]*\s*/i, '')
    .trim();
}

function formatRepoName(repo: string): string {
  return repo.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function capitalizeFirst(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
