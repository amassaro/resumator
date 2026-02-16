import type { ResumeData, ResumeVariant, Position } from '../types.js';

function formatDate(date: string): string {
  if (date === 'present') return 'Present';
  const [year, month] = date.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[parseInt(month) - 1]} '${year.slice(2)}`;
}

function generatePosition(position: Position): string {
  const dateRange = `${formatDate(position.start)} - ${formatDate(position.end)}`;
  let md = `### ${position.title} | ${position.company}\n`;
  md += `**${dateRange}** - ${position.location}\n\n`;
  if (position.summary) {
    md += `${position.summary}\n\n`;
  }
  if (position.highlights && position.highlights.length > 0) {
    position.highlights.forEach(highlight => {
      md += `- ${highlight}\n`;
    });
  }
  md += '\n';
  return md;
}

export function generateMarkdown(data: ResumeData, variant: ResumeVariant): string {
  const { profile, experience } = data;
  const summary = variant === 'full' ? profile.summary.full : profile.summary.short;
  const positions = variant === 'full'
    ? experience.positions
    : experience.positions.filter(p => p.shortlist);

  let md = `# ${profile.name}\n\n`;
  md += `**${profile.title}**\n\n`;

  // Contact
  md += `${profile.contact.email} | ${profile.contact.phone} | ${profile.contact.location}\n`;
  md += `[LinkedIn](https://${profile.contact.linkedin}) | [GitHub](https://${profile.contact.github})\n\n`;

  // Summary
  md += `## Professional Summary\n\n`;
  md += `${summary.trim()}\n\n`;

  // Experience
  md += `## Experience\n\n`;
  positions.forEach(position => {
    md += generatePosition(position);
  });

  // Education
  md += `## Education\n\n`;
  profile.education.forEach(edu => {
    md += `**${edu.degree}** in ${edu.field} - ${edu.school}\n\n`;
  });

  // Skills
  md += `## Skills\n\n`;
  md += `**Languages:** ${profile.skills.languages.join(', ')}\n\n`;
  md += `**Frameworks:** ${profile.skills.frameworks.join(', ')}\n\n`;
  md += `**Databases:** ${profile.skills.databases.join(', ')}\n\n`;
  md += `**Tools:** ${profile.skills.tools.join(', ')}\n`;

  return md;
}
