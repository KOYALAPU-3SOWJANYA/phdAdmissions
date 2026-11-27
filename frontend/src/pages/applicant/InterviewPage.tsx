import { CalendarClock, MapPin, Users, Video } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { useMyApplication } from "@/hooks/queries";
import { errorMessage } from "@/lib/api";
import { formatDate, titleCase } from "@/lib/utils";

export default function InterviewPage() {
  const { data: detail, isLoading, error, refetch } = useMyApplication();
  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;
  const interviews = detail?.interviews ?? [];
  return (
    <>
      <PageHeader title="Interview details" description="Interview schedules appear here once the admission office schedules them." />
      {interviews.length === 0 ? (
        <EmptyState title="No interview scheduled" description="Eligible applicants are invited for an interview after document verification and the entrance exam stage." />
      ) : (
        <div className="space-y-4">
          {interviews.map((i) => (
            <Card key={i.id} className={i.status === "cancelled" ? "opacity-60" : ""}>
              <CardContent className="grid gap-4 p-5 md:grid-cols-[1fr_auto]">
                <div className="space-y-2 text-sm">
                  <p className="flex items-center gap-2 text-base font-semibold text-navy"><CalendarClock className="h-5 w-5 text-gold-700" /> {formatDate(i.scheduled_at, true)}</p>
                  <p className="flex items-center gap-2">{i.mode === "online" ? <Video className="h-4 w-4" /> : <MapPin className="h-4 w-4" />} {titleCase(i.mode)}: <span className="break-all">{i.mode === "online" ? <a className="text-secondary hover:underline" href={i.venue_or_link} target="_blank" rel="noreferrer">{i.venue_or_link}</a> : i.venue_or_link}</span></p>
                  {i.panel && <p className="flex items-center gap-2"><Users className="h-4 w-4" /> Panel: {i.panel}</p>}
                  {i.instructions && <p className="rounded-md bg-muted p-3 text-muted-foreground">{i.instructions}</p>}
                </div>
                <StatusBadge status={i.status} className="h-fit" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
