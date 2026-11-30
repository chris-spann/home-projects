// Entry point referenced by the repo contract ("S3 handled by src/lib/s3.ts").
// Usage after deleting a task:
//   const { deletedS3Keys } = await repo.deleteIssue(id, user.id);
//   await deleteObjects(deletedS3Keys);
export { deleteObjects, getStorage } from "./storage";
