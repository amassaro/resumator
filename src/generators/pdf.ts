import puppeteer from 'puppeteer';
import type { ResumeData, ResumeVariant } from '../types.js';
import { generateHTML } from './html.js';

export async function generatePDF(data: ResumeData, variant: ResumeVariant): Promise<Buffer> {
  const html = generateHTML(data, variant);

  const browser = await puppeteer.launch({
    headless: true,
  });

  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });

  const pdf = await page.pdf({
    format: 'Letter',
    printBackground: true,
    margin: {
      top: '0.25in',
      right: '0.25in',
      bottom: '0.25in',
      left: '0.25in',
    },
  });

  await browser.close();

  return Buffer.from(pdf);
}
