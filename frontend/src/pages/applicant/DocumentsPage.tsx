import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { DocumentUploader } from "@/components/DocumentUploader";
import { ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { useMyApplication } from "@/hooks/queries";
import { errorMessage } from "@/lib/api";
import { StartApplication } from "./StartApplication";

export default function DocumentsPage() {
  const { data: detail, isLoading, error, refetch } = useMyApplication();
  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;
  if (!detail) return <StartApplication />;
  return (
    <>
      <PageHeader
        title="Document upload"
        description="PDF, JPG or PNG up to 5 MB each. Documents are stored securely and only visible to you and authorised staff."
        actions={<span className="flex items-center gap-2 text-sm">Verification: <StatusBadge status={detail.application.doc_verification_status} /></span>}
      />
      {!detail.is_editable && (
        <Alert className="mb-4" variant="info">
          Your application is submitted, so documents are locked. You can only upload again when the admission office requests a re-upload.
        </Alert>
      )}
      {!detail.application.program && (
        <Alert className="mb-4" variant="warning">Select your programme in the application form first so we can show the right document list.</Alert>
      )}
      <Card>
        <CardContent className="p-5">
          <DocumentUploader detail={detail} />
        </CardContent>
      </Card>
    </>
  );
}
