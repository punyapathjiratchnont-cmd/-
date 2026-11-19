"use client";

import { Notice } from "@/components/notice";
import { Paper } from "@/components/paper";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Paper>
      <Notice kind="error" onRetry={reset} />
    </Paper>
  );
}
