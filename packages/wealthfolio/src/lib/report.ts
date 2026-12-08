// Report a problem: the details that go with a bug report, and the link that opens one on GitHub. The details hold no
// amounts, accounts, banks, notes or names of your own templates: only versions, the environment, and which built-in
// templates your terms use, and the error message when the report is about one.
import manifest from '../../manifest.json' with { type: 'json' };
import type { Term } from './engine.ts';
import { BUILT_IN } from './templates.ts';

export const ISSUES_URL = `${manifest.repository}/issues`;

export interface ReportEnvironment {
  /** The Wealthfolio add-on SDK the host provides. */
  sdkVersion: string;
  /** The browser or app's user agent. */
  userAgent: string;
  /** The error the user saw, if the report is about one. */
  error?: string;
}

/** The add-on's version and environment, one fact per line. */
export function reportDetails(terms: Term[], env: ReportEnvironment): string {
  const builtIn = new Set(BUILT_IN.map((t) => t.id));
  const used = [...new Set(terms.map((t) => t.templateId).filter((id): id is string => !!id && builtIn.has(id)))].sort();
  return [
    `Add-on: ${manifest.version}`,
    `Wealthfolio SDK: ${env.sdkVersion}`,
    `User agent: ${env.userAgent}`,
    `Terms: ${terms.length}`,
    `Built-in templates in use: ${used.length ? used.join(', ') : 'none'}`,
    ...(env.error ? [`Error: ${env.error}`] : [])
  ].join('\n');
}

/** A new issue on GitHub from the bug report form, with the details filled in. */
export function reportUrl(details: string): string {
  const q = new URLSearchParams({ template: 'bug_report.yml', version: manifest.version, environment: details });
  return `${ISSUES_URL}/new?${q}`;
}
