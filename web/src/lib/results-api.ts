import {
  downloadBlob,
  unwrapAction,
  uploadMultipart,
  type BlobDownload,
} from "./transport";
import {
  applyPartsScheduleImportAction,
  downloadPartsScheduleTemplateAction,
  exportPartsScheduleAction,
  previewPartsScheduleImportAction,
  requestActivityRevisionAction,
  resolveResultsConflictAction,
  resultsDetailAction,
  reviewResultsDeliverableAction,
  saveResultsActivityAction,
  saveResultsBlockerAction,
  saveResultsCommitmentAction,
  setResultsClosureAction,
} from "@/app/actions/results";
import type * as Ops from "./project-results-operations.generated";

export type * from "./project-results.generated";
export type * from "./project-results-operations.generated";
export type ResultsDetail = Ops.OperationsDetail;

export const resultsDetail = (projectId: string) =>
  unwrapAction(resultsDetailAction(projectId));

export const saveResultsCommitment = (input: Ops.OperationsCommitmentInput) =>
  unwrapAction(saveResultsCommitmentAction(input));

export const saveResultsActivity = (input: Ops.OperationsActivityInput) =>
  unwrapAction(saveResultsActivityAction(input));

export const saveResultsBlocker = (input: Ops.OperationsBlockerInput) =>
  unwrapAction(saveResultsBlockerAction(input));

export const requestActivityRevision = (
  input: Ops.OperationsActivityRevisionInput,
) => unwrapAction(requestActivityRevisionAction(input));

export const reviewResultsDeliverable = (input: Ops.OperationsReviewInput) =>
  unwrapAction(reviewResultsDeliverableAction(input));

export const setResultsClosure = (input: Ops.OperationsClosureInput) =>
  unwrapAction(setResultsClosureAction(input));

export const resolveResultsConflict = (input: Ops.OperationsResolveInput) =>
  unwrapAction(resolveResultsConflictAction(input));

export const attachResultsEvidence = (input: {
  project_id: string;
  activity_id: string;
  expected_revision: string;
  file: File;
}): Promise<ResultsDetail> => {
  const form = new FormData();
  form.set("activity_id", input.activity_id);
  form.set("revision", input.expected_revision);
  form.set("file", input.file, input.file.name);
  return uploadMultipart<ResultsDetail>(
    `/api/v1/results/${encodeURIComponent(input.project_id)}/evidence`,
    form,
  );
};

export const downloadResultsEvidence = (
  evidenceId: string,
): Promise<BlobDownload> =>
  downloadBlob(`/api/v1/attachments/${encodeURIComponent(evidenceId)}`);

export const previewPartsScheduleImport = (
  input: Ops.OperationsPartsScheduleImportInput,
) => unwrapAction(previewPartsScheduleImportAction(input));

export const applyPartsScheduleImport = (
  input: Ops.OperationsPartsScheduleImportInput,
) => unwrapAction(applyPartsScheduleImportAction(input));

export const exportPartsSchedule = (
  projectId: string,
  format: "json" | "csv",
) => unwrapAction(exportPartsScheduleAction(projectId, format));

export const downloadPartsScheduleTemplate = (projectId: string) =>
  unwrapAction(downloadPartsScheduleTemplateAction(projectId));
