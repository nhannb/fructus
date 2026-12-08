// Report a problem: the details that go with a bug report, a link that opens one on GitHub, and a copy of the details
// for when the link does not open. Opened from the page footer, a load error, and Settings.
import { SDK_VERSION } from '@wealthfolio/addon-sdk';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@wealthfolio/ui';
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

export function ReportDialog({ open, onOpenChange, terms, error }: Props) {
  const details = reportDetails(terms, { sdkVersion: SDK_VERSION, userAgent: navigator.userAgent, error });
  const [copied, setCopied] = useState<'' | 'copied' | 'selected'>('');
  const pre = useRef<HTMLPreElement>(null);
  useEffect(() => { if (open) setCopied(''); }, [open]);
  // Some hosts refuse clipboard access: then select the text, for the user to copy with the keyboard.
  const select = () => {
    if (!pre.current) return;
    const range = document.createRange();
    range.selectNodeContents(pre.current);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    setCopied('selected');
  };
  const copy = () => navigator.clipboard.writeText(details).then(() => setCopied('copied'), select);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Report a problem</DialogTitle>
          <DialogDescription>
            Opens a bug report on GitHub with these details. They hold no amounts, accounts or bank names. Read them before
            you send, and use made-up figures in your description.
          </DialogDescription>
        </DialogHeader>
        <pre ref={pre} className="bg-muted/50 overflow-x-auto rounded-md p-3 text-xs whitespace-pre-wrap">{details}</pre>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" nativeButton={false} render={<a href={reportUrl(details)} target="_blank" rel="noreferrer" />}>
            Report on GitHub
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={copy}>{copied === 'copied' ? 'Copied' : 'Copy details'}</Button>
          {copied === 'selected' && <span className="text-muted-foreground self-center text-xs">Selected: press ⌘C or Ctrl+C to copy.</span>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
