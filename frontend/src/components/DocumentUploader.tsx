import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Eye, FileText, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common";
import { api, errorMessage, openProtectedFile } from "@/lib/api";
import { DOCUMENT_TYPES, IMAGE_ONLY_DOCS } from "@/lib/constants";
import type { ApplicationDetail, DocumentItem } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

const MAX_MB = 5;

function Row({ code, required, doc, editable }: { code: string; required: boolean; doc?: DocumentItem; editable: boolean }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const canUpload = editable || doc?.status === "reupload_requested" || doc?.status === "rejected";
  const imageOnly = IMAGE_ONLY_DOCS.has(code);

  const upload = async (file: File) => {
    if (file.size > MAX_MB * 1024 * 1024) return toast.error(`File is larger than ${MAX_MB} MB`);
    const allowed = imageOnly ? ["image/jpeg", "image/png"] : ["image/jpeg", "image/png", "application/pdf"];
    if (!allowed.includes(file.type)) return toast.error(imageOnly ? "Upload a JPG or PNG image" : "Upload a PDF, JPG or PNG file");
    const form = new FormData();
    form.append("doc_type", code);
    form.append("file", file);
    setProgress(0);
    try {
      await api.post("/applicant/documents", form, {
        onUploadProgress: (e) => setProgress(e.total ? Math.round((e.loaded / e.total) * 100) : 50),
      });
      toast.success(`${DOCUMENT_TYPES[code]} uploaded`);
      await qc.invalidateQueries({ queryKey: ["my-application"] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async () => {
    if (!doc) return;
    try {
      await api.delete(`/applicant/documents/${doc.id}`);
      await qc.invalidateQueries({ queryKey: ["my-application"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className={cn("flex flex-col gap-3 rounded-lg border bg-white p-4 sm:flex-row sm:items-center", doc?.status === "reupload_requested" && "border-amber-300 bg-amber-50/40")}>
      <div className="flex flex-1 items-start gap-3">
        {doc ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" /> : <FileText className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />}
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {DOCUMENT_TYPES[code]} {required && <span className="text-destructive">*</span>}
          </p>
          {doc ? (
            <p className="truncate text-xs text-muted-foreground">
              {doc.original_filename} · {formatBytes(doc.size_bytes)} {doc.version > 1 && `· version ${doc.version}`}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">{imageOnly ? "JPG or PNG" : "PDF, JPG or PNG"}, up to {MAX_MB} MB</p>
          )}
          {doc?.rejection_reason && <p className="mt-1 text-xs font-medium text-amber-700">Reason: {doc.rejection_reason}</p>}
          {progress !== null && (
            <div className="mt-2 h-1.5 w-48 overflow-hidden rounded bg-muted">
              <div className="h-full bg-secondary transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {doc && <StatusBadge status={doc.status} />}
        {doc && (
          <Button size="sm" variant="ghost" onClick={() => openProtectedFile(`/applicant/documents/${doc.id}/file`).catch((e) => toast.error(errorMessage(e)))}>
            <Eye /> View
          </Button>
        )}
        {doc && editable && (
          <Button size="sm" variant="ghost" onClick={remove} aria-label="Remove">
            <Trash2 className="text-destructive" />
          </Button>
        )}
        {canUpload && (
          <>
            <input
              ref={input}
              type="file"
              className="hidden"
              accept={imageOnly ? "image/jpeg,image/png" : "application/pdf,image/jpeg,image/png"}
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
            <Button size="sm" variant={doc ? "outline" : "secondary"} onClick={() => input.current?.click()} loading={progress !== null}>
              <Upload /> {doc ? "Replace" : "Upload"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export function DocumentUploader({ detail }: { detail: ApplicationDetail }) {
  const docs = detail.application.documents.filter((d) => d.is_current);
  const byType = Object.fromEntries(docs.map((d) => [d.doc_type, d]));
  const required = detail.required_documents;
  const optional = Object.keys(DOCUMENT_TYPES).filter((c) => !required.includes(c));
  const uploadedRequired = required.filter((c) => byType[c]).length;

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-navy">Required documents</h3>
          <span className="text-xs text-muted-foreground">{uploadedRequired} of {required.length} uploaded</span>
        </div>
        <div className="space-y-2">
          {required.map((c) => (
            <Row key={c} code={c} required doc={byType[c]} editable={detail.is_editable} />
          ))}
        </div>
      </div>
      {(detail.is_editable || optional.some((c) => byType[c])) && (
        <div>
          <h3 className="mb-3 text-sm font-semibold text-navy">Other documents (if applicable)</h3>
          <div className="space-y-2">
            {optional
              .filter((c) => detail.is_editable || byType[c])
              .map((c) => (
                <Row key={c} code={c} required={false} doc={byType[c]} editable={detail.is_editable} />
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
