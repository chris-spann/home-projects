// Data-access CONTRACT. Signatures are fixed; implementations are owned by the data/logic work.
// UI code imports reads from here (in server components) and calls mutations via src/app/actions.
// Every mutation takes the acting user's id and writes `activity` rows in the same transaction.
import "server-only";
import type {
  ActivityEntry,
  Attachment,
  AttachmentKind,
  Issue,
  IssueDetail,
  IssueFilter,
  IssueInput,
  IssueLink,
  IssuePatch,
  IssueWithMeta,
  LinkType,
  Quote,
  QuoteStatus,
  Room,
  User,
  Vendor,
} from "@/lib/types";

const todo = (name: string): never => {
  throw new Error(`repo.${name} not implemented`);
};

/** Thrown by addLink when the link would create a "blocks" cycle (or a self-link). */
export class CycleError extends Error {
  constructor(public readonly path: string[]) {
    super("That link would create a circular dependency");
  }
}
/** Thrown for invalid input / missing references (e.g. parent doesn't exist, subtask under epic). */
export class ValidationError extends Error {}
export class NotFoundError extends Error {}

// ---- Reads ----
export async function listIssues(filter?: IssueFilter): Promise<IssueWithMeta[]> {
  void filter;
  return todo("listIssues"); // sorted by rank
}
export async function getIssueDetail(id: string): Promise<IssueDetail | null> {
  void id;
  return todo("getIssueDetail");
}
/** All issues + all links, for the dependency graph. */
export async function getGraph(): Promise<{ issues: IssueWithMeta[]; links: IssueLink[] }> {
  return todo("getGraph");
}
export async function listRooms(): Promise<Room[]> {
  return todo("listRooms");
}
export async function listVendors(): Promise<Vendor[]> {
  return todo("listVendors");
}
export async function getVendor(
  id: string,
): Promise<{ vendor: Vendor; quotes: Quote[]; issues: IssueWithMeta[] } | null> {
  void id;
  return todo("getVendor");
}
export async function listUsers(): Promise<User[]> {
  return todo("listUsers");
}
export async function listActivity(opts?: {
  issueId?: string;
  limit?: number;
}): Promise<ActivityEntry[]> {
  void opts;
  return todo("listActivity"); // newest first
}

// ---- Issue mutations ----
export async function createIssue(input: IssueInput, actorId: string): Promise<Issue> {
  void input;
  void actorId;
  return todo("createIssue"); // assigns key (max+1) and rank (end of list)
}
/** Moving to done/wont_do sets completedAt; moving to done with recurrenceDays creates the next instance. */
export async function updateIssue(id: string, patch: IssuePatch, actorId: string): Promise<Issue> {
  void id;
  void patch;
  void actorId;
  return todo("updateIssue");
}
/** Deletes the issue, its descendants, its links, quotes and attachment rows. Returns deleted S3 keys. */
export async function deleteIssue(
  id: string,
  actorId: string,
): Promise<{ deletedS3Keys: string[] }> {
  void id;
  void actorId;
  return todo("deleteIssue");
}
/** Reorder: place `id` between the two neighbours (either may be null = start/end). */
export async function moveIssue(
  id: string,
  afterId: string | null,
  beforeId: string | null,
  actorId: string,
): Promise<Issue> {
  void id;
  void afterId;
  void beforeId;
  void actorId;
  return todo("moveIssue");
}

// ---- Links ----
export async function addLink(
  sourceId: string,
  targetId: string,
  type: LinkType,
  actorId: string,
): Promise<IssueLink> {
  void sourceId;
  void targetId;
  void type;
  void actorId;
  return todo("addLink"); // throws CycleError for blocks cycles
}
export async function removeLink(linkId: string, actorId: string): Promise<void> {
  void linkId;
  void actorId;
  return todo("removeLink");
}

// ---- Rooms / vendors / quotes ----
export async function createRoom(input: { name: string; color?: string | null }): Promise<Room> {
  void input;
  return todo("createRoom");
}
export async function updateRoom(
  id: string,
  patch: { name?: string; color?: string | null },
): Promise<Room> {
  void id;
  void patch;
  return todo("updateRoom");
}
/** Clears roomId on issues that used it. */
export async function deleteRoom(id: string): Promise<void> {
  void id;
  return todo("deleteRoom");
}
export async function createVendor(input: Omit<Vendor, "id">): Promise<Vendor> {
  void input;
  return todo("createVendor");
}
export async function updateVendor(
  id: string,
  patch: Partial<Omit<Vendor, "id">>,
): Promise<Vendor> {
  void id;
  void patch;
  return todo("updateVendor");
}
/** Clears vendorId on issues; deletes the vendor's quotes. */
export async function deleteVendor(id: string): Promise<void> {
  void id;
  return todo("deleteVendor");
}
export async function addQuote(
  input: {
    issueId: string;
    vendorId: string;
    amountCents: number;
    status?: QuoteStatus;
    notes?: string | null;
  },
  actorId: string,
): Promise<Quote> {
  void input;
  void actorId;
  return todo("addQuote");
}
/** Accepting a quote sets the issue's vendorId and (if empty) estCostCents. */
export async function updateQuote(
  id: string,
  patch: { amountCents?: number; status?: QuoteStatus; notes?: string | null },
  actorId: string,
): Promise<Quote> {
  void id;
  void patch;
  void actorId;
  return todo("updateQuote");
}
export async function deleteQuote(id: string, actorId: string): Promise<void> {
  void id;
  void actorId;
  return todo("deleteQuote");
}

// ---- Attachments (rows only; S3 handled by src/lib/s3.ts) ----
export async function addAttachment(
  input: {
    issueId: string;
    s3Key: string;
    filename: string;
    contentType: string;
    sizeBytes: number;
    kind: AttachmentKind;
  },
  actorId: string,
): Promise<Attachment> {
  void input;
  void actorId;
  return todo("addAttachment");
}
export async function getAttachment(id: string): Promise<Attachment | null> {
  void id;
  return todo("getAttachment");
}
export async function deleteAttachment(id: string, actorId: string): Promise<Attachment> {
  void id;
  void actorId;
  return todo("deleteAttachment"); // returns the deleted row so caller can delete the S3 object
}

// ---- Users (used by auth) ----
export async function getUserByEmail(
  email: string,
): Promise<(User & { passwordHash: string }) | null> {
  void email;
  return todo("getUserByEmail");
}
export async function createUser(input: {
  email: string;
  name: string;
  passwordHash: string;
}): Promise<User> {
  void input;
  return todo("createUser");
}
