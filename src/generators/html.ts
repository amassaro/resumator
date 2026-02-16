import Handlebars from 'handlebars';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { ResumeData, ResumeVariant } from '../types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const templatesDir = join(__dirname, '..', '..', 'templates');

// Register helpers
Handlebars.registerHelper('formatDate', (date: string) => {
  if (date === 'present') return 'Present';
  const [year, month] = date.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[parseInt(month) - 1]} '${year.slice(2)}`;
});

Handlebars.registerHelper('joinArray', (arr: string[], separator: string) => {
  return arr.join(separator);
});

export function generateHTML(data: ResumeData, variant: ResumeVariant): string {
  const templatePath = join(templatesDir, 'resume.html');
  const stylePath = join(templatesDir, 'styles.css');

  const templateSource = readFileSync(templatePath, 'utf-8');
  const styles = readFileSync(stylePath, 'utf-8');

  const template = Handlebars.compile(templateSource);

  const { profile, experience } = data;
  const summary = variant === 'full' ? profile.summary.full : profile.summary.short;
  const positions = variant === 'full'
    ? experience.positions
    : experience.positions.filter(p => p.shortlist);

  const html = template({
    profile,
    summary: summary.trim(),
    positions,
    styles,
    variant,
  });

  return html;
}
