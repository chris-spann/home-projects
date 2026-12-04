// Collects everything Claude should know about an issue page: loads it from the database and
// storage, then hands it to the pure context builder.
import "server-only";
import { getIssueDetail, listIssues, listRooms, listUsers, listVendors } from "@/lib/repo";
import { getStorage } from "@/lib/storage";
import { todayISO } from "@/lib/issues-view/format";
import type { NameLookup } from "@/lib/issues-view/activity";
import type { Attachment, IssueDetail } from "@/lib/types";
import { buildIssueContext, type ContextPhoto } from "./context";
import { isClaudeImageType, type ChatImage } from "./prompt";

/** Newest photos sent along; more is rarely useful and every image costs tokens each turn. */
export const MAX_IMAGES = 6;
/** The API takes images up to 5 MB once base64-encoded, which is ~3.75 MB of file. */
const MAX_IMAGE_BYTES = 3_750_000;
/** Keeps a request with several photos well under the API's 32 MB limit. */
const MAX_TOTAL_IMAGE_BYTES = 15_000_000;

async function loadPhotos(
  attachments: Attachment[],
): Promise<{ photos: ContextPhoto[]; images: ChatImage[] }> {
  const pictures = attachments
    .filter((a) => a.contentType.startsWith("image/"))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const photos: ContextPhoto[] = [];
  const images: ChatImage[] = [];
  let total = 0;
  const storage = getStorage();

  for (const a of pictures) {
    const skip = (skippedReason: string) =>
      photos.push({ filename: a.filename, kind: a.kind, included: false, skippedReason });
    if (!isClaudeImageType(a.contentType)) {
      skip("a format Claude can't read");
      continue;
    }
    if (images.length >= MAX_IMAGES) {
      skip(`only the ${MAX_IMAGES} newest photos are shown`);
      continue;
    }
    if (a.sizeBytes > MAX_IMAGE_BYTES || total + a.sizeBytes > MAX_TOTAL_IMAGE_BYTES) {
      skip("file too large to send");
      continue;
    }
    let bytes: Uint8Array | null = null;
    try {
      bytes = await storage.read(a.s3Key, MAX_IMAGE_BYTES);
    } catch (err) {
      console.error("Couldn't read a photo for Claude", { attachmentId: a.id, err });
    }
    if (!bytes) {
      skip("couldn't be loaded");
      continue;
    }
    total += bytes.length;
    images.push({ mediaType: a.contentType, data: Buffer.from(bytes).toString("base64") });
    photos.push({ filename: a.filename, kind: a.kind, included: true });
  }
  return { photos, images };
}

export interface GatheredContext {
  detail: IssueDetail;
  context: string;
  images: ChatImage[];
}

/** Null when the issue doesn't exist. */
export async function gatherIssueContext(issueId: string): Promise<GatheredContext | null> {
  const detail = await getIssueDetail(issueId);
  if (!detail) return null;
  const [issues, rooms, vendors, users, { photos, images }] = await Promise.all([
    listIssues(),
    listRooms(),
    listVendors(),
    listUsers(),
    loadPhotos(detail.attachments),
  ]);
  const names: NameLookup = Object.fromEntries([
    ...users.map((u) => [u.id, u.name]),
    ...rooms.map((r) => [r.id, r.name]),
    ...vendors.map((v) => [v.id, v.name]),
    ...issues.map((i) => [i.id, `“${i.title}”`]),
  ]);
  const context = buildIssueContext({
    detail,
    issues,
    vendors,
    names,
    today: todayISO(),
    photos,
  });
  return { detail, context, images };
}
