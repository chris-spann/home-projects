"use server";
// CONTRACT: signatures fixed. Implementation owned by the data/logic work.
import type { Quote, QuoteStatus, Room, Vendor } from "@/lib/types";
import type { ActionResult } from "./result";

const notYet = { ok: false as const, error: "Not implemented yet" };
type VendorInput = Omit<Vendor, "id">;

export async function createRoomAction(input: {
  name: string;
  color?: string | null;
}): Promise<ActionResult<Room>> {
  void input;
  return notYet;
}
export async function updateRoomAction(
  id: string,
  patch: { name?: string; color?: string | null },
): Promise<ActionResult<Room>> {
  void id;
  void patch;
  return notYet;
}
export async function deleteRoomAction(id: string): Promise<ActionResult> {
  void id;
  return notYet;
}
export async function createVendorAction(input: VendorInput): Promise<ActionResult<Vendor>> {
  void input;
  return notYet;
}
export async function updateVendorAction(
  id: string,
  patch: Partial<VendorInput>,
): Promise<ActionResult<Vendor>> {
  void id;
  void patch;
  return notYet;
}
export async function deleteVendorAction(id: string): Promise<ActionResult> {
  void id;
  return notYet;
}
export async function addQuoteAction(input: {
  issueId: string;
  vendorId: string;
  amountCents: number;
  status?: QuoteStatus;
  notes?: string | null;
}): Promise<ActionResult<Quote>> {
  void input;
  return notYet;
}
export async function updateQuoteAction(
  id: string,
  patch: { amountCents?: number; status?: QuoteStatus; notes?: string | null },
): Promise<ActionResult<Quote>> {
  void id;
  void patch;
  return notYet;
}
export async function deleteQuoteAction(id: string): Promise<ActionResult> {
  void id;
  return notYet;
}
