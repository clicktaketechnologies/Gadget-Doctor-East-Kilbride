"use client";

import * as React from "react";
import { type VariantProps } from "class-variance-authority";
import { Camera, Loader2 } from "lucide-react";
import { useCreateSnapshot } from "@/lib/api-hooks";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SnapshotButtonProps
  extends Omit<React.ComponentProps<"button">, "onClick" | "children">,
    VariantProps<typeof buttonVariants> {
  /** Tag this snapshot with a specific version (e.g. the live appVersion). */
  version?: string;
  /** Optional snapshot category: "manual" | "pre-release" | "pre-rollback" … */
  snapshotType?: string;
  /** Override the default label. */
  label?: string;
}

/**
 * Reusable button that triggers POST /api/system/snapshot and surfaces a
 * toast with the resulting file size + record count.
 */
export function SnapshotButton({
  version,
  snapshotType = "manual",
  label = "Create Manual Snapshot",
  variant = "outline",
  size = "default",
  className,
  disabled,
  ...rest
}: SnapshotButtonProps) {
  const mutation = useCreateSnapshot();

  const handleClick = () => {
    mutation.mutate({
      version,
      snapshotType,
    });
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn(className)}
      onClick={handleClick}
      disabled={disabled || mutation.isPending}
      aria-label={label}
      {...rest}
    >
      {mutation.isPending ? (
        <>
          <Loader2 className="size-4 animate-spin" />
          Capturing…
        </>
      ) : (
        <>
          <Camera className="size-4" />
          {label}
        </>
      )}
    </Button>
  );
}

export default SnapshotButton;
