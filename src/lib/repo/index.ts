// Data-access CONTRACT. Signatures are fixed; implementations live in the sibling modules.
// UI code imports reads from here (in server components) and calls mutations via src/app/actions.
// Every mutation takes the acting user's id and writes `activity` rows in the same transaction.
//
// Implementation notes:
//  - No foreign keys (Aurora DSQL): referential integrity is enforced in these modules.
//  - Graph-shaped logic (blocked state, rollups, ancestors, cycle checks, filters) loads the
//    household's issues + links and computes in TypeScript (see ./snapshot and src/lib/domain).
//  - Activity values are raw strings (see src/lib/domain/activity.ts): "updated" uses the
//    camelCase Issue field; link_added/link_removed use field "blocks"/"relates" and the OTHER
//    issue's id; quote_added/quote_updated use field "amountCents"/"status"; "recurred" holds
//    the other instance's id.
//  - Tests (and scripts/seed.ts) inject a database with setDbForTests(db).
import "server-only";

export { CycleError, NotFoundError, ValidationError } from "./errors";
export { setDbForTests } from "./db";

// ---- Reads + issue mutations ----
export {
  createIssue,
  deleteIssue,
  getGraph,
  getIssueDetail,
  getIssueTitles,
  getProjectSlug,
  resolveProjectSlug,
  listIssues,
  moveIssue,
  updateIssue,
  createProject,
  type ProjectImport,
} from "./issues";
export { listActivity } from "./activity";

// ---- Links ----
export { addLink, removeLink } from "./links";

// ---- Rooms / vendors / quotes ----
export {
  addQuote,
  createRoom,
  createVendor,
  deleteQuote,
  deleteRoom,
  deleteVendor,
  getVendor,
  listRooms,
  listVendors,
  updateQuote,
  updateRoom,
  updateVendor,
} from "./catalog";

// ---- Attachments (rows only; S3 handled by src/lib/s3.ts) ----
export { addAttachment, deleteAttachment, getAttachment } from "./attachments";

// ---- Users (used by auth) ----
export { createUser, getUserByEmail, listUsers } from "./users";

// ---- Per-user settings ----
export { getUserSetting, setUserSetting } from "./settings";

// ---- Notes ----
export { addNote, deleteNote, updateNote } from "./notes";
export { addVendorNote, deleteVendorNote, listVendorNotes, updateVendorNote } from "./vendor-notes";

// ---- "Ask Claude" threads ----
export {
  addChatMessage,
  getChatMessage,
  getChatThread,
  MAX_QUESTION,
  MAX_QUESTION_PHOTOS,
  reopenChatProposal,
  resolveChatProposal,
} from "./chat";

// ---- Household settings (home profile) and Claude usage ----
export {
  aiUsageSince,
  getHomeProfile,
  recordAiUsage,
  saveHomeProfile,
  type UsageTotals,
} from "./household";

// ---- Contractor reviews ----
export { addReview, deleteReview, listReviews, ratingSummaries, updateReview } from "./reviews";
