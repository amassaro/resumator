# Resume Generator

A CLI tool to generate professional resumes in multiple formats with AI-powered content generation from GitHub activity.

## Features

- **Multiple Output Formats**: Generate resumes in Markdown and PDF
- **Resume Variants**: Full (complete history) and Short (recent roles) versions
- **GitHub Integration**: Auto-generate position summaries and highlights from your PR history
- **AI-Powered Content**: Uses Claude to analyze PRs and synthesize professional summaries
- **Job-Tailored Resumes**: Provide a job posting URL to generate a resume emphasizing relevant skills
- **YAML Data Source**: Easy-to-edit structured data files

## Installation

```bash
# Clone and install dependencies
cd resume
npm install

# Build TypeScript
npm run build
```

## Quick Start

1. **Copy example files to create your data files:**
   ```bash
   cp data/profile.example.yaml data/profile.yaml
   cp data/experience.example.yaml data/experience.yaml
   cp data/projects.example.yaml data/projects.yaml
   ```

2. **Edit the data files with your information:**
   - `data/profile.yaml` - Your contact info, education, skills
   - `data/experience.yaml` - Your work history
   - `data/projects.yaml` - Your projects (or run `npm run sync` to auto-populate)

3. **Generate your resume:**
   ```bash
   npm run generate
   ```

4. **Find your resumes in `output/`**

> **Note:** The `data/*.yaml` files are gitignored to keep your personal information private. Only the `*.example.yaml` templates are committed to the repo.

## Prerequisites

- **Node.js** 18+
- **GitHub CLI** (`gh`) - for GitHub authentication
  ```bash
  # Install: https://cli.github.com/
  gh auth login
  ```
- **Claude CLI** - for AI-powered content generation
  ```bash
  # Install: https://docs.anthropic.com/claude-code
  ```

## Project Structure

```
resume/
├── data/
│   ├── profile.yaml           # Your personal data (gitignored)
│   ├── experience.yaml        # Your work history (gitignored)
│   ├── projects.yaml          # Your projects (gitignored)
│   ├── profile.example.yaml   # Template for profile
│   ├── experience.example.yaml # Template for experience
│   └── projects.example.yaml  # Template for projects
├── templates/
│   ├── resume.html            # HTML template
│   └── styles.css             # PDF styling
├── output/                    # Generated resumes (gitignored)
└── src/                       # TypeScript source
```

## Configuration

### profile.yaml

```yaml
name: Your Name
title: Staff Software Engineer

contact:
  email: you@example.com
  phone: "(555) 123-4567"
  location: City, State
  linkedin: linkedin.com/in/yourprofile
  github: github.com/yourusername

summary:
  full: |
    Your full professional summary paragraph...
  short: |
    Concise 2-3 sentence summary...

education:
  - degree: Master's Degree
    field: Computer Science
    school: University Name

skills:
  languages: [TypeScript, Python, Go, C#]
  frameworks: [React, Node.js, .NET]
  databases: [PostgreSQL, MongoDB, Redis]
  tools: [Docker, AWS, Kubernetes]
```

### experience.yaml

```yaml
positions:
  - company: Current Company
    title: Staff Software Engineer
    start: "2020-10"
    end: present
    location: Remote
    shortlist: true          # Include in short resume variant
    githubOrg: company-org   # Auto-generate from GitHub PRs

  - company: Previous Company
    title: Senior Software Engineer
    start: "2018-01"
    end: "2020-09"
    location: City, State
    shortlist: true
    summary: Manual summary if no githubOrg
    highlights:
      - First accomplishment
      - Second accomplishment
```

## Usage

### Generate Resumes

```bash
# Generate all variants and formats
npm run generate
# or
node dist/cli.js generate

# Generate specific format
node dist/cli.js generate --format pdf
node dist/cli.js generate --format md

# Generate specific variant
node dist/cli.js generate --variant short
node dist/cli.js generate --variant full

# Combine options
node dist/cli.js generate -f pdf -v short
```

### Sync GitHub Projects

```bash
# Sync your public repositories to projects.yaml
npm run sync
# or
node dist/cli.js sync

# Specify different user
node dist/cli.js sync --user yourusername
```

## GitHub Integration

### Auto-Generated Content

Add `githubOrg` to any position to automatically generate content from your PR history:

```yaml
- company: Acme Corp
  title: Staff Software Engineer
  start: "2020-01"
  end: present
  githubOrg: acme-corp    # <-- GitHub org name
  shortlist: true
```

The tool will:
1. Fetch your PRs from that org within the position's date range
2. Analyze PR titles, descriptions, and files changed
3. Use Claude to generate a professional summary and bullet-point highlights
4. Synthesize all position summaries into a cohesive professional summary

### Authentication

GitHub authentication is handled automatically via:

1. **GitHub CLI** (recommended): If you have `gh` installed and authenticated
2. **Environment variable**: Set `GITHUB_TOKEN` as fallback

```bash
# Option 1: GitHub CLI (recommended)
gh auth login

# Option 2: Environment variable
export GITHUB_TOKEN=ghp_your_token_here
```

## Output

Generated files are saved to `output/`:

```
output/
├── YourName_Resume_Full.md
├── YourName_Resume_Full.pdf
├── YourName_Resume_Short.md
└── YourName_Resume_Short.pdf
```

## CLI Reference

```
Usage: resume [command] [options]

Commands:
  generate    Generate resume files
  sync        Sync GitHub repositories to projects.yaml

Generate Options:
  -f, --format <format>    Output format: md, pdf, or html
  -v, --variant <variant>  Resume variant: full or short
  -j, --job <url>          Job posting URL to tailor resume for

Sync Options:
  -u, --user <username>    GitHub username (default: from profile)
```

## Job-Tailored Resumes

Generate a resume tailored to a specific job posting:

```bash
node dist/cli.js generate -j "https://example.com/jobs/staff-engineer"
```

When you provide a job posting URL, the tool will:
1. Fetch and parse the job posting
2. Extract required skills, technologies, and requirements
3. Use Claude to generate a professional summary that:
   - Emphasizes skills matching the job requirements
   - Uses terminology from the job posting
   - Positions you as an ideal candidate for that specific role

Example:
```bash
# Generate a short PDF resume tailored for a specific job
node dist/cli.js generate -f pdf -v short -j "https://boards.greenhouse.io/company/jobs/123456"
```

## Customization

### Styling

Edit `templates/styles.css` to customize the PDF appearance. The default uses a clean, professional design with purple accents.

### Templates

Edit `templates/resume.html` to modify the HTML structure. Uses Handlebars templating.

### Adding Manual Projects

Edit `data/projects.yaml` to add projects not on GitHub:

```yaml
repos:
  - name: My Project
    description: Project description
    url: https://example.com
    language: TypeScript
    manual: true    # Prevents overwrite on sync
```

## How It Works

```
┌─────────────────────────────────────────────────────────────┐
│                     resume generate                          │
├─────────────────────────────────────────────────────────────┤
│  1. Load YAML data (profile, experience, projects)          │
│  2. For positions with githubOrg:                           │
│     ├── Fetch PRs from GitHub API                           │
│     ├── Enrich with file change data                        │
│     └── Analyze with Claude → summary + highlights          │
│  3. Generate professional summary with Claude               │
│     (synthesizes profile + all position summaries)          │
│  4. Render templates → Markdown                             │
│  5. Convert to PDF via Puppeteer                            │
└─────────────────────────────────────────────────────────────┘
```

## License

MIT
