import { describe, expect, it } from "vitest";
import { itemHref } from "./routes";

describe("itemHref", () => {
  it("puts projects under /projects and tasks/subtasks under /tasks", () => {
    expect(itemHref({ id: "p", type: "epic" })).toBe("/projects/p");
    expect(itemHref({ id: "t", type: "task" })).toBe("/tasks/t");
    expect(itemHref({ id: "s", type: "subtask" }, "?edit=1")).toBe("/tasks/s?edit=1");
  });
});
