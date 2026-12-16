"use client";

import { useId, useState } from "react";

// The server accepts at most 4.4 MB per request (next.config.ts), whatever the number of files.
// Anything larger never reaches the upload action, so it is caught here with a clear message.
const MAX_FILE = 4 * 1024 * 1024;
const MAX_TOTAL = 4.3 * 1024 * 1024;
const MAX_FILES = 5;
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

function problem(files: FileList | null): string {
  if (!files?.length) return "";
  const list = Array.from(files);
  if (list.length > MAX_FILES) return `Choose up to ${MAX_FILES} files at a time.`;
  const big = list.find((f) => f.size > MAX_FILE);
  if (big) return `${big.name} is ${mb(big.size)}. Each upload can be up to 4 MB: split the export into smaller files and upload them separately.`;
  const total = list.reduce((s, f) => s + f.size, 0);
  if (total > MAX_TOTAL) return `These files add up to ${mb(total)}. One upload can be up to 4 MB in total: upload them in two or more goes.`;
  return "";
}

export function FilePicker({ multiple, accept = ".csv,.xlsx,.txt,.tsv" }: { multiple?: boolean; accept?: string }) {
  const [message, setMessage] = useState("");
  const id = useId();
  return (
    <>
      <input
        type="file" name="file" accept={accept} multiple={multiple} required className="file-drop"
        aria-describedby={message ? id : undefined} aria-invalid={message ? true : undefined}
        onChange={(e) => {
          const text = problem(e.currentTarget.files);
          // A custom validity message stops the form from submitting until the choice is fixed.
          e.currentTarget.setCustomValidity(text);
          setMessage(text);
        }}
      />
      {message && <span id={id} role="alert" className="mt-1 block text-xs text-danger">{message}</span>}
    </>
  );
}
