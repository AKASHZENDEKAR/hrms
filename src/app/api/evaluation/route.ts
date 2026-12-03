import { NextResponse } from "next/server";
import { createAuditEntry, parseJsonBody, requireAuth } from "@/lib/api-guards";
import { loadFullStateFromDb, saveEvaluationDb } from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import { sanitizeTextInput } from "@/lib/validators";

interface EvaluationUpdateBody {
  id: string;
  response?: string;
  reviewerScore?: number;
  reviewerNotes?: string;
  maxScore: number;
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<EvaluationUpdateBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const body = parsed.data;
  const isReviewerUpdate =
    body.reviewerScore !== undefined || body.reviewerNotes !== undefined;

  if (isReviewerUpdate && auth.session.role === "EMPLOYEE") {
    return NextResponse.json(
      { error: "Forbidden: Only HR Admin or Manager can grade candidate evaluation scores." },
      { status: 403 }
    );
  }

  const useDb = isSupabaseDbConfigured();
  let effectiveMaxScore = body.maxScore;
  if (useDb) {
    try {
      const full = await loadFullStateFromDb();
      const existingItem = full.evaluations.find((e) => e.id === body.id);
      if (!existingItem) {
        return NextResponse.json({ error: "Evaluation rubric item not found." }, { status: 404 });
      }
      effectiveMaxScore = existingItem.maxScore;
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database read failed." },
        { status: 500 }
      );
    }
  }

  if (
    body.reviewerScore !== undefined &&
    (typeof body.reviewerScore !== "number" ||
      !Number.isFinite(body.reviewerScore) ||
      typeof effectiveMaxScore !== "number" ||
      !Number.isFinite(effectiveMaxScore) ||
      effectiveMaxScore <= 0 ||
      body.reviewerScore < 0 ||
      body.reviewerScore > effectiveMaxScore)
  ) {
    return NextResponse.json(
      { error: `Score must be a valid number between 0 and ${effectiveMaxScore}.` },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const cleanResponse =
    body.response !== undefined ? sanitizeTextInput(body.response, 2000) : undefined;
  const cleanNotes =
    body.reviewerNotes !== undefined
      ? sanitizeTextInput(body.reviewerNotes, 600)
      : undefined;

  const auditEntry = createAuditEntry(
    auth.session,
    "EVALUATION_UPDATE",
    "CandidateEvaluation",
    body.id,
    `Updated assessment response/rubric for ${body.id}`
  );

  if (useDb) {
    try {
      await saveEvaluationDb({
        id: body.id,
        response: cleanResponse,
        reviewerScore: body.reviewerScore,
        reviewerNotes: cleanNotes,
        modifiedBy: auth.session.name,
        auditEntry,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to save evaluation item." },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({
    id: body.id,
    response: cleanResponse,
    reviewerScore: body.reviewerScore,
    reviewerNotes: cleanNotes,
    updatedAt: nowIso,
    modifiedBy: auth.session.name,
    auditEntry,
  });
}
