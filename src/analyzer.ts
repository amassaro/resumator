import { spawn } from 'child_process';
import { writeFileSync, unlinkSync, mkdtempSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import type { GitHubPR, GeneratedContent, Position, Profile, ResumeVariant, JobPosting } from './types.js';

const MAX_PRS_TO_ANALYZE = 50;   // Limit to avoid token limits
const MAX_BODY_LENGTH = 300;     // Truncate long PR bodies

interface PRSummary {
  repo: string;
  title: string;
  body: string;
  labels: string[];
  files?: string[];
}

function preparePRData(prs: GitHubPR[]): PRSummary[] {
  // Take most recent PRs up to limit
  const selected = prs.slice(0, MAX_PRS_TO_ANALYZE);

  return selected.map(pr => ({
    repo: pr.repo,
    title: pr.title,
    body: pr.body.slice(0, MAX_BODY_LENGTH),
    labels: pr.labels,
    files: pr.files?.slice(0, 10),  // Limit files per PR
  }));
}

function buildPrompt(prData: PRSummary[], position: Position): string {
  const prJson = JSON.stringify(prData, null, 2);

  return `You are a resume writing expert. Analyze the following pull request data from a software engineer's work at ${position.company} (${position.title}) and generate resume content.

## Pull Request Data (${prData.length} PRs analyzed)
${prJson}

## Task
Based on these PRs, generate:
1. A professional summary (2-3 sentences) describing the engineer's role and contributions
2. 4-6 bullet point highlights showcasing specific accomplishments, technologies used, and impact

## Requirements
- Focus on WHAT was built/improved and WHY it matters
- Mention specific technologies, frameworks, and tools used
- Quantify impact where possible (e.g., "improved performance", "reduced errors")
- Use strong action verbs (Architected, Implemented, Optimized, Led, etc.)
- Avoid generic statements - be specific about the actual work
- Group related work into cohesive bullet points

## Output Format
Respond with ONLY valid JSON in this exact format (no markdown, no explanation):
{
  "summary": "Your 2-3 sentence summary here",
  "highlights": [
    "First bullet point",
    "Second bullet point",
    "Third bullet point",
    "Fourth bullet point"
  ]
}`;
}

export async function analyzeWithClaude(
  prs: GitHubPR[],
  position: Position
): Promise<GeneratedContent> {
  const prData = preparePRData(prs);

  if (prData.length === 0) {
    return {
      summary: `Software engineering contributions at ${position.company}.`,
      highlights: ['Contributed to team projects and codebase improvements'],
    };
  }

  const prompt = buildPrompt(prData, position);

  try {
    // Write prompt to temp file to avoid command line length limits
    const tempDir = mkdtempSync(join(tmpdir(), 'resume-'));
    const promptFile = join(tempDir, 'prompt.txt');
    writeFileSync(promptFile, prompt, 'utf-8');

    // Remove CLAUDECODE env var to allow nested execution
    const env = { ...process.env };
    delete env.CLAUDECODE;

    const output = await new Promise<string>((resolve, reject) => {
      const proc = spawn('claude', [
        '--print',
        '--model', 'sonnet',
      ], {
        shell: true,
        env,
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        // Cleanup temp file
        try { unlinkSync(promptFile); } catch {}

        if (code !== 0) {
          reject(new Error(`Claude CLI exited with code ${code}: ${stderr}`));
        } else {
          resolve(stdout.trim());
        }
      });

      proc.on('error', (err) => {
        try { unlinkSync(promptFile); } catch {}
        reject(err);
      });

      // Send prompt via stdin
      proc.stdin.write(prompt);
      proc.stdin.end();

      // Timeout after 3 minutes
      setTimeout(() => {
        proc.kill();
        reject(new Error('Claude CLI timed out'));
      }, 180000);
    });

    // Parse JSON response - handle potential markdown code blocks
    let jsonStr = output;
    if (output.includes('```')) {
      const match = output.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (match) {
        jsonStr = match[1].trim();
      }
    }

    const parsed = JSON.parse(jsonStr) as GeneratedContent;

    // Validate response structure
    if (!parsed.summary || !Array.isArray(parsed.highlights)) {
      throw new Error('Invalid response structure from Claude');
    }

    return parsed;

  } catch (error) {
    console.error(`Claude analysis failed: ${error}`);

    // Fallback to basic heuristic generation
    return fallbackGeneration(prData, position);
  }
}

function fallbackGeneration(prData: PRSummary[], position: Position): GeneratedContent {
  const repos = [...new Set(prData.map(pr => pr.repo))];
  const allText = prData.map(pr => `${pr.title} ${pr.body}`).join(' ').toLowerCase();

  // Extract tech keywords
  const techTerms = ['react', 'typescript', 'javascript', 'python', 'go', 'rust', 'node', 'graphql', 'aws', 'docker', 'kubernetes'];
  const foundTech = techTerms.filter(t => allText.includes(t));

  const summary = `Contributed ${prData.length}+ pull requests across ${repos.length} repositories at ${position.company}${foundTech.length > 0 ? `, working with ${foundTech.slice(0, 4).join(', ')}` : ''}.`;

  const highlights = [
    `Developed and maintained features across ${repos.slice(0, 3).join(', ')} repositories`,
    'Collaborated with team on code reviews and technical discussions',
    'Implemented improvements and bug fixes to enhance system reliability',
  ];

  return { summary, highlights };
}

interface ProfessionalSummaryInput {
  profile: Profile;
  positions: Position[];
  variant: ResumeVariant;
  jobPosting?: JobPosting;
}

function buildProfessionalSummaryPrompt(input: ProfessionalSummaryInput): string {
  const { profile, positions, variant, jobPosting } = input;

  const positionSummaries = positions
    .filter(p => variant === 'full' || p.shortlist)
    .map(p => `- ${p.title} at ${p.company} (${p.start} - ${p.end}): ${p.summary || 'No summary available'}`)
    .join('\n');

  const lengthGuidance = variant === 'full'
    ? '4-5 sentences for a comprehensive overview'
    : '2-3 sentences for a concise, impactful summary';

  let jobSection = '';
  if (jobPosting) {
    jobSection = `
## TARGET JOB POSTING
Title: ${jobPosting.title || 'Not specified'}
Company: ${jobPosting.company || 'Not specified'}
Description: ${jobPosting.description}
Required Skills: ${jobPosting.skills.join(', ')}
Requirements: ${jobPosting.requirements.join('; ')}

## IMPORTANT: Tailor the summary to this job posting!
- Emphasize skills and experience that match the job requirements
- Use similar terminology to the job posting where applicable
- Highlight relevant technologies and accomplishments
- Position the candidate as an ideal fit for THIS specific role
`;
  }

  return `You are an expert resume writer. Create a compelling professional summary for a software engineer.

## Candidate Information
Name: ${profile.name}
Target Title: ${profile.title}

## Base Profile Summary
${profile.summary.full}

## Career Experience Summaries
${positionSummaries}

## Skills
Languages: ${profile.skills.languages.join(', ')}
Frameworks: ${profile.skills.frameworks.join(', ')}
Databases: ${profile.skills.databases.join(', ')}
Tools: ${profile.skills.tools.join(', ')}
${jobSection}
## Task
Write a ${lengthGuidance} that:
1. Positions the candidate as an exceptional ${profile.title}
2. Synthesizes their career progression and key achievements
3. Highlights their technical breadth and depth
4. Emphasizes leadership, mentoring, and architectural abilities
5. Shows quantifiable impact where mentioned in experience
6. Makes them stand out as a top-tier candidate${jobPosting ? '\n7. Specifically addresses requirements from the target job posting' : ''}

## Requirements
- Write in first person implied (no "I" but written from candidate's perspective)
- Lead with years of experience and core expertise
- Include specific technologies that appear across multiple roles${jobPosting ? ' (prioritize those matching the job posting)' : ''}
- Mention leadership/mentoring if evident in their history
- Keep it professional but compelling
- Do NOT use generic phrases like "passionate about technology"
- Focus on RESULTS and IMPACT, not just responsibilities

## Output Format
Respond with ONLY the summary text, no JSON, no quotes, no explanation. Just the professional summary paragraph(s).`;
}

export async function generateProfessionalSummary(
  profile: Profile,
  positions: Position[],
  variant: ResumeVariant,
  jobPosting?: JobPosting
): Promise<string> {
  const prompt = buildProfessionalSummaryPrompt({ profile, positions, variant, jobPosting });

  // Remove CLAUDECODE env var to allow nested execution
  const env = { ...process.env };
  delete env.CLAUDECODE;

  try {
    const output = await new Promise<string>((resolve, reject) => {
      const proc = spawn('claude', [
        '--print',
        '--model', 'sonnet',
      ], {
        shell: true,
        env,
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`Claude CLI exited with code ${code}: ${stderr}`));
        } else {
          resolve(stdout.trim());
        }
      });

      proc.on('error', (err) => {
        reject(err);
      });

      // Send prompt via stdin
      proc.stdin.write(prompt);
      proc.stdin.end();

      // Timeout after 2 minutes
      setTimeout(() => {
        proc.kill();
        reject(new Error('Claude CLI timed out'));
      }, 120000);
    });

    return output;

  } catch (error) {
    console.error(`Professional summary generation failed: ${error}`);
    // Return the original summary as fallback
    return variant === 'full' ? profile.summary.full : profile.summary.short;
  }
}
