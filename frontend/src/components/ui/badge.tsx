import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium", {
  variants: {
    variant: {
      default: "border-transparent bg-navy-50 text-navy",
      success: "border-transparent bg-green-50 text-green-700",
      warning: "border-transparent bg-amber-50 text-amber-700",
      danger: "border-transparent bg-red-50 text-red-700",
      info: "border-transparent bg-blue-50 text-blue-700",
      gold: "border-transparent bg-gold-50 text-gold-700",
      outline: "text-foreground",
      muted: "border-transparent bg-muted text-muted-foreground",
    },
  },
  defaultVariants: { variant: "default" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
