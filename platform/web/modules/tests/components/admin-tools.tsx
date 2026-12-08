/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { unlockTestResults } from "@/modules/tests/actions";
import { Button } from "@/common/ui/button";

export function UnlockButton({ testId, instructor }: { testId: string; instructor: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      className="h-9"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          if (!window.confirm(`Unlock ${instructor}'s results so they can edit them again?`)) return;
          const result = await unlockTestResults(testId, instructor);
          if (result.ok) toast.success(`Unlocked for ${instructor}.`);
          else toast.error(result.error);
          router.refresh();
        })
      }
    >
      Unlock
    </Button>
  );
}
