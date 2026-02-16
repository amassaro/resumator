import { spawn } from 'child_process';
import type { JobPosting } from './types.js';

export type { JobPosting };

async function fetchUrl(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    // Use curl to fetch the page content
    const proc = spawn('curl', ['-s', '-L', '-A', 'Mozilla/5.0', url], {
      shell: true,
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
        reject(new Error(`Failed to fetch URL: ${stderr}`));
      } else {
        resolve(stdout);
      }
    });

    proc.on('error', reject);

    setTimeout(() => {
      proc.kill();
      reject(new Error('Fetch timed out'));
    }, 30000);
  });
}

function stripHtml(html: string): string {
  return html
    // Remove script and style tags with content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    // Remove HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Decode common HTML entities
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // Normalize whitespace
    .replace(/\s+/g, ' ')
    .trim();
}

export async function parseJobPosting(url: string): Promise<JobPosting> {
  const html = await fetchUrl(url);
  const text = stripHtml(html);

  // Use Claude to extract structured job information
  const prompt = `Analyze this job posting text and extract key information.

## Job Posting Text
${text.slice(0, 15000)}

## Task
Extract and return ONLY valid JSON (no markdown, no explanation) in this format:
{
  "title": "Job title",
  "company": "Company name",
  "description": "Brief 2-3 sentence description of the role",
  "requirements": ["requirement 1", "requirement 2", ...],
  "skills": ["skill1", "skill2", "technology1", ...]
}

Focus on:
- Technical skills and technologies mentioned
- Years of experience required
- Key responsibilities
- Required qualifications

Return at least 5-10 skills and 3-5 requirements.`;

  const parsed = await analyzeWithClaude(prompt);

  return {
    url,
    ...parsed,
    raw: text.slice(0, 5000),
  };
}

async function analyzeWithClaude(prompt: string): Promise<Omit<JobPosting, 'url' | 'raw'>> {
  return new Promise((resolve, reject) => {
    // Remove CLAUDECODE env var to allow nested execution
    const env = { ...process.env };
    delete env.CLAUDECODE;

    const proc = spawn('claude', [
      '--print',
      '--model', 'haiku',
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
        return;
      }

      try {
        let jsonStr = stdout.trim();
        if (jsonStr.includes('```')) {
          const match = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
          if (match) {
            jsonStr = match[1].trim();
          }
        }

        const parsed = JSON.parse(jsonStr);
        resolve({
          title: parsed.title || undefined,
          company: parsed.company || undefined,
          description: parsed.description || '',
          requirements: parsed.requirements || [],
          skills: parsed.skills || [],
        });
      } catch (error) {
        reject(new Error(`Failed to parse Claude response: ${error}`));
      }
    });

    proc.on('error', reject);

    proc.stdin.write(prompt);
    proc.stdin.end();

    setTimeout(() => {
      proc.kill();
      reject(new Error('Claude CLI timed out'));
    }, 60000);
  });
}
