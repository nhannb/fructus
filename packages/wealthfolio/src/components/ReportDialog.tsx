// Report a problem: the details that go with a bug report, and a link to a GitHub bug report with them filled in.
// Opened from the page footer and a load error. Wealthfolio runs add-ons in an iframe sandboxed with allow-scripts
// only, so a link cannot open a window: the user copies the link and pastes it into a browser.
import { SDK_VERSION } from '@wealthfolio/addon-sdk';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label } from '@wealthfolio/ui';
import { useEffect, useRef, useState } from 'react';
import type { Term } from '../lib/engine.ts';
import { reportDetails, reportUrl } from '../lib/report.ts';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  terms: Term[];
  /** The error the user saw, if the report is about one. */
  error?: string;
}

type Copied = '' | 'link' | 'details' | 'link-selected' | 'details-selected';

/**
 * Copies the text of an element. The clipboard API first; where the sandbox refuses it, the element's text is selected
 * and copied with execCommand; where that fails too, the text stays selected for the user to copy with the keyboard.
 */
async function copyFrom(el: HTMLInputElement | HTMLElement, text: string): Promise<'copied' | 'selected'> {
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    if (el instanceof HTMLInputElement) {
      el.focus();
      el.select();
    } else {
      const range = document.createRange();
      range.selectNodeContents(el);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    }
    try {
      if (document.execCommand('copy')) return 'copied';
    } catch { /* selected: the user copies it */ }
    return 'selected';
  }
}

export function ReportDialog({ open, onOpenChange, terms, error }: Props) {
  const details = reportDetails(terms, { sdkVersion: SDK_VERSION, userAgent: navigator.userAgent, error });
  const url = reportUrl(details);
  const [copied, setCopied] = useState<Copied>('');
  const link = useRef<HTMLInputElement>(null);
  const pre = useRef<HTMLPreElement>(null);
  useEffect(() => { if (open) setCopied(''); }, [open]);
  const copy = async (what: 'link' | 'details') => {
    const el = what === 'link' ? link.current : pre.current;
    if (!el) return;
    const result = await copyFrom(el, what === 'link' ? url : details);
    setCopied(result === 'copied' ? what : `${what}-selected`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Report a problem</DialogTitle>
          <DialogDescription>
            Copy the link and open it in your browser. It starts a bug report on GitHub with the details below filled in.
            They hold no amounts, accounts or bank names. Use made-up figures in your description.
          </DialogDescription>
        </DialogHeader>
        <pre ref={pre} className="bg-muted/50 overflow-x-auto rounded-md p-3 text-xs whitespace-pre-wrap">{details}</pre>
        <div className="space-y-1">
          <Label htmlFor="report-link" className="font-normal">Bug report link</Label>
          <Input id="report-link" ref={link} readOnly value={url} className="text-xs" onFocus={(e) => e.currentTarget.select()} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => copy('link')}>{copied === 'link' ? 'Link copied' : 'Copy link'}</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => copy('details')}>
            {copied === 'details' ? 'Details copied' : 'Copy details'}
          </Button>
          {copied.endsWith('-selected') && <span className="text-muted-foreground text-xs">Selected: press ⌘C or Ctrl+C to copy.</span>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
