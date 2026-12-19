"use client";

import { Button } from "@repo/ui";
import { useFormStatus } from "react-dom";

interface DecisionSubmitButtonProps {
  children: React.ReactNode;
  variant?: "default" | "secondary" | "outline";
}

/**
 * The one piece of client state the queue needs: while the form's server action
 * is in flight, the button that started it is disabled and says so. Everything
 * else on the page renders on the server.
 */
export function DecisionSubmitButton({
  children,
  variant = "default",
}: DecisionSubmitButtonProps): React.JSX.Element {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" size="sm" variant={variant} disabled={pending}>
      {pending ? "Saving..." : children}
    </Button>
  );
}
