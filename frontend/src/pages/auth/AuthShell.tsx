import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AuthShell({ title, description, children, footer }: { title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100vh-14rem)] items-center justify-center bg-gradient-to-b from-navy-50 to-background px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2 pb-4 text-center">
          <CardTitle className="font-serif text-2xl">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent>{children}</CardContent>
        {footer && <div className="border-t px-5 py-4 text-center text-sm text-muted-foreground">{footer}</div>}
      </Card>
    </div>
  );
}
