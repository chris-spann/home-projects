"use server";
// CONTRACT: signatures fixed. Implementation owned by the data/logic work.
import { requireUser } from "@/lib/auth/session";
import {
  idSchema,
  quoteInputSchema,
  quotePatchSchema,
  roomInputSchema,
  roomPatchSchema,
  vendorInputSchema,
  vendorPatchSchema,
} from "@/lib/domain/schemas";
import * as repo from "@/lib/repo";
import { parse, runAction } from "@/lib/repo/action-support";
import type { Quote, QuoteStatus, Room, Vendor } from "@/lib/types";
import type { ActionResult } from "./result";

type VendorInput = Omit<Vendor, "id" | "preferredContact"> &
  Partial<Pick<Vendor, "preferredContact">>;

export async function createRoomAction(input: {
  name: string;
  color?: string | null;
}): Promise<ActionResult<Room>> {
  await requireUser();
  return runAction("createRoom", () => repo.createRoom(parse(roomInputSchema, input)));
}

export async function updateRoomAction(
  id: string,
  patch: { name?: string; color?: string | null },
): Promise<ActionResult<Room>> {
  await requireUser();
  return runAction("updateRoom", () =>
    repo.updateRoom(parse(idSchema, id), parse(roomPatchSchema, patch)),
  );
}

export async function deleteRoomAction(id: string): Promise<ActionResult> {
  await requireUser();
  return runAction("deleteRoom", () => repo.deleteRoom(parse(idSchema, id)));
}

export async function createVendorAction(input: VendorInput): Promise<ActionResult<Vendor>> {
  await requireUser();
  return runAction("createVendor", () => {
    const v = parse(vendorInputSchema, input);
    return repo.createVendor({
      name: v.name,
      trade: v.trade ?? null,
      phone: v.phone ?? null,
      email: v.email ?? null,
      website: v.website ?? null,
      notes: v.notes ?? null,
      preferredContact: v.preferredContact ?? null,
    });
  });
}

export async function updateVendorAction(
  id: string,
  patch: Partial<VendorInput>,
): Promise<ActionResult<Vendor>> {
  await requireUser();
  return runAction("updateVendor", () =>
    repo.updateVendor(parse(idSchema, id), parse(vendorPatchSchema, patch)),
  );
}

export async function deleteVendorAction(id: string): Promise<ActionResult> {
  await requireUser();
  return runAction("deleteVendor", () => repo.deleteVendor(parse(idSchema, id)));
}

export async function addQuoteAction(input: {
  issueId: string;
  vendorId: string;
  amountCents: number;
  status?: QuoteStatus;
  notes?: string | null;
}): Promise<ActionResult<Quote>> {
  const user = await requireUser();
  return runAction("addQuote", () => repo.addQuote(parse(quoteInputSchema, input), user.id));
}

export async function updateQuoteAction(
  id: string,
  patch: { amountCents?: number; status?: QuoteStatus; notes?: string | null },
): Promise<ActionResult<Quote>> {
  const user = await requireUser();
  return runAction("updateQuote", () =>
    repo.updateQuote(parse(idSchema, id), parse(quotePatchSchema, patch), user.id),
  );
}

export async function deleteQuoteAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  return runAction("deleteQuote", () => repo.deleteQuote(parse(idSchema, id), user.id));
}
