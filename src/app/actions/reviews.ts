"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { addReview, deleteReview, updateReview } from "@/lib/repo";
import { describeError } from "@/lib/repo/action-support";
import type { ReviewInput, VendorReview } from "@/lib/types";
import type { ActionResult } from "./result";

const id = z.string().uuid();

async function run<T>(action: string, fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    revalidatePath("/vendors", "layout");
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: await describeError(err, action) };
  }
}

export async function addReviewAction(
  vendorId: string,
  input: ReviewInput,
): Promise<ActionResult<VendorReview>> {
  const user = await requireUser();
  return run("addReview", () => addReview(id.parse(vendorId), input, user.id));
}

export async function updateReviewAction(
  reviewId: string,
  input: ReviewInput,
): Promise<ActionResult<VendorReview>> {
  const user = await requireUser();
  return run("updateReview", () => updateReview(id.parse(reviewId), input, user.id));
}

export async function deleteReviewAction(reviewId: string): Promise<ActionResult> {
  const user = await requireUser();
  return run("deleteReview", async () => {
    await deleteReview(id.parse(reviewId), user.id);
  });
}
