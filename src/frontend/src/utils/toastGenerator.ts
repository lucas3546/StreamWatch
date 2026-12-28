import { toast } from "react-toastify";
import type { ProblemDetails } from "../components/types/ProblemDetails";
import type { ZodError } from "zod";

const feedbackDuration = 4000;
const errorDuration = 8000;

function getErrorMessage(error: unknown, fallback: string) {
  const problem = error as Partial<ProblemDetails> | null | undefined;
  const messages = Object.values(problem?.errors ?? {}).flat();
  if (messages.length) return messages.map((message) => `- ${message}`).join("\n");
  return problem?.detail || fallback;
}

export function generatePromiseToast<T>(
  executable: Promise<T>,
  successMessage: string,
): Promise<T> {
  return toast.promise(
    executable,
    {
      pending: "Loading",
      success: successMessage,
      error: {
        render: ({ data }) => getErrorMessage(data, "Something went wrong."),
      },
    },
    { autoClose: errorDuration },
  );
}

export function generateSuccessToast(message: string) {
  toast.success(message, { autoClose: feedbackDuration });
}

export function generateInfoToast(message: string) {
  toast.info(message, { autoClose: feedbackDuration });
}

export function generateProblemDetailsErrorToast(error: unknown, fallback = "Something went wrong.") {
  toast.error(getErrorMessage(error, fallback), { autoClose: errorDuration });
}

export function generateZodErrorsToast(error: ZodError) {
  const message = error.issues.map((issue) => `- ${issue.message}`).join("\n");
  toast.error(message, { autoClose: errorDuration });
}
