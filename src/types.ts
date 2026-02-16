export interface Contact {
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
}

export interface Summary {
  full: string;
  short: string;
}

export interface Education {
  degree: string;
  field: string;
  school: string;
}

export interface Skills {
  languages: string[];
  frameworks: string[];
  databases: string[];
  tools: string[];
}

export interface Profile {
  name: string;
  title: string;
  contact: Contact;
  summary: Summary;
  education: Education[];
  skills: Skills;
}

export interface Position {
  company: string;
  title: string;
  start: string;
  end: string;
  location: string;
  shortlist: boolean;
  summary?: string;
  highlights?: string[];
  githubOrg?: string;  // When set, auto-generates summary/highlights from PRs
}

export interface GitHubPR {
  title: string;
  body: string;
  url: string;
  repo: string;
  createdAt: string;
  mergedAt: string | null;
  additions: number;
  deletions: number;
  labels: string[];
  files?: string[];  // File paths changed in this PR
}

export interface GeneratedContent {
  summary: string;
  highlights: string[];
}

export interface Experience {
  positions: Position[];
}

export interface Project {
  name: string;
  description: string;
  url: string;
  language: string;
  stars: number;
  updated: string;
  manual?: boolean;
  highlights?: string[];
}

export interface Projects {
  repos: Project[];
}

export interface ResumeData {
  profile: Profile;
  experience: Experience;
  projects: Projects;
}

export interface JobPosting {
  url: string;
  title?: string;
  company?: string;
  description: string;
  requirements: string[];
  skills: string[];
  raw: string;
}

export type ResumeVariant = 'full' | 'short';
export type OutputFormat = 'md' | 'pdf' | 'html';
