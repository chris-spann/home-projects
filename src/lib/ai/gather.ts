// Collects what Claude should know about an issue page (from the database), and loads photos
// from storage when they're needed: ones attached to questions, and ones Claude asks to see.
import "server-only";
import {
  getHomeProfile,
  getIssueDetail,
  listIssues,
  listRooms,
  listUsers,
  listVendors,
} from "@/lib/repo";
import { getStorage } from "@/lib/storage";
import { todayISO } from "@/lib/issues-view/format";
import type { NameLookup } from "@/lib/issues-view/activity";
import type { Attachment, HomeProfile, IssueDetail, Vendor } from "@/lib/types";
import { buildIssueContext } from "./context";
import { isClaudeImageType, type LoadedPhoto } from "./prompt";

/** The API takes images up to 5 MB once base64-encoded, which is ~3.75 MB of file. Uploads are
 *  shrunk in the browser to well under this; older or PNG files might not be. */
const MAX_IMAGE_BYTES = 3_750_000;

export interface GatheredContext {
  detail: IssueDetail;
  vendors: Vendor[];
  home: HomeProfile;
  context: string;
}

/** Null when the issue doesn't exist. */
export async function gatherIssueContext(issueId: string): Promise<GatheredContext | null> {
  const detail = await getIssueDetail(issueId);
  if (!detail) return null;
  const [issues, rooms, vendors, users, home] = await Promise.all([
    listIssues(),
    listRooms(),
    listVendors(),
    listUsers(),
    getHomeProfile(),
  ]);
  const names: NameLookup = Object.fromEntries([
    ...users.map((u) => [u.id, u.name]),
    ...rooms.map((r) => [r.id, r.name]),
    ...vendors.map((v) => [v.id, v.name]),
    ...issues.map((i) => [i.id, `“${i.title}”`]),
  ]);
  const context = buildIssueContext({ detail, issues, vendors, names, today: todayISO(), home });
  return { detail, vendors, home, context };
}

/**
 * Loads the given photos of an issue for Claude. Each id ends up in `loaded`, or in `problems`
 * with a reason Claude can pass on.
 */
export async function loadPhotos(
  attachments: Attachment[],
  ids: string[],
): Promise<{ loaded: Map<string, LoadedPhoto>; problems: Map<string, string> }> {
  const byId = new Map(attachments.map((a) => [a.id, a]));
  const loaded = new Map<string, LoadedPhoto>();
  const problems = new Map<string, string>();
  const storage = getStorage();
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      const a = byId.get(id);
      if (!a) return void problems.set(id, "no photo with that id on this item");
      if (!isClaudeImageType(a.contentType)) {
        return void problems.set(id, `${a.filename} isn't an image Claude can read`);
      }
      if (a.sizeBytes > MAX_IMAGE_BYTES) {
        return void problems.set(id, `${a.filename} is too large to send (over 3.75 MB)`);
      }
      try {
        const bytes = await storage.read(a.s3Key, MAX_IMAGE_BYTES);
        if (!bytes) return void problems.set(id, `${a.filename} couldn't be loaded`);
        loaded.set(id, {
          filename: a.filename,
          mediaType: a.contentType,
          data: Buffer.from(bytes).toString("base64"),
        });
      } catch (err) {
        console.error("Couldn't read a photo for Claude", { attachmentId: id, err });
        problems.set(id, `${a.filename} couldn't be loaded`);
      }
    }),
  );
  return { loaded, problems };
}

/** For web search: where the house is, when the profile says. */
export function searchLocation(home: HomeProfile) {
  if (!home.city && !home.region) return undefined;
  return {
    type: "approximate" as const,
    ...(home.city && { city: home.city }),
    ...(home.region && { region: home.region }),
    ...(home.country && { country: home.country }),
  };
}
