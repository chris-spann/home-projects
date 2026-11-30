// Repo error types. Re-exported from ./index (the contract); server actions map them to
// human-readable ActionResult errors.

/** Thrown by addLink when the link would create a "blocks" cycle (or a self-link). */
export class CycleError extends Error {
  constructor(public readonly path: string[]) {
    super("That link would create a circular dependency");
    this.name = "CycleError";
  }
}
/** Thrown for invalid input / missing references (e.g. parent doesn't exist, subtask under epic). */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}
export class NotFoundError extends Error {
  constructor(message = "Not found") {
    super(message);
    this.name = "NotFoundError";
  }
}
