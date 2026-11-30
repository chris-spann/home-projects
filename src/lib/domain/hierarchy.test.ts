import { describe, expect, it } from "vitest";
import type { IssueType } from "@/lib/types";
import { ancestorsOf, descendantIdsOf, validateChildrenForType, validateParent } from "./hierarchy";

const node = (id: string, type: IssueType, parentId: string | null = null) => ({
  id,
  type,
  parentId,
});
const nodes = [
  node("epic", "epic"),
  node("epic2", "epic"),
  node("task", "task", "epic"),
  node("task2", "task"),
  node("sub", "subtask", "task"),
  node("sub2", "subtask", "task"),
];
const byId = new Map(nodes.map((n) => [n.id, n]));

describe("validateParent", () => {
  it("allows the epic -> task -> subtask hierarchy", () => {
    expect(validateParent({ id: "new", type: "task" }, "epic", byId)).toBeNull();
    expect(validateParent({ id: "new", type: "subtask" }, "task", byId)).toBeNull();
    expect(validateParent({ id: "new", type: "task" }, null, byId)).toBeNull();
    expect(validateParent({ id: "new", type: "epic" }, null, byId)).toBeNull();
  });

  it("rejects an epic with a parent", () => {
    expect(validateParent({ id: "new", type: "epic" }, "epic2", byId)).toMatch(/project/);
  });

  it("requires a task's parent to be an epic", () => {
    expect(validateParent({ id: "new", type: "task" }, "task2", byId)).toMatch(/must be a project/);
  });

  it("requires a subtask's parent to be a task, and requires a parent", () => {
    expect(validateParent({ id: "new", type: "subtask" }, "epic", byId)).toMatch(/must be a task/);
    expect(validateParent({ id: "new", type: "subtask" }, null, byId)).toMatch(/needs a parent/);
  });

  it("rejects missing parents and self-parenting", () => {
    expect(validateParent({ id: "new", type: "task" }, "ghost", byId)).toMatch(/not found/);
    expect(validateParent({ id: "task", type: "task" }, "task", byId)).toMatch(/own parent/);
  });

  it("rejects parent cycles", () => {
    // Pretend a task could sit under its own subtask's chain (types aside) by using a corrupt map.
    const corrupt = new Map([
      ["a", node("a", "epic", "c")],
      ["b", node("b", "task", "a")],
      ["c", node("c", "epic", "b")],
    ]);
    expect(validateParent({ id: "a", type: "task" }, "c", corrupt)).toMatch(/own ancestor/);
  });
});

describe("validateChildrenForType", () => {
  it("allows a type change that keeps children valid", () => {
    expect(validateChildrenForType("epic", [])).toBeNull();
    expect(validateChildrenForType("epic", [{ type: "task" }])).toBeNull();
    expect(validateChildrenForType("task", [{ type: "subtask" }])).toBeNull();
  });
  it("rejects type changes that would orphan children", () => {
    expect(validateChildrenForType("subtask", [{ type: "subtask" }])).toMatch(
      /can't have children/,
    );
    expect(validateChildrenForType("task", [{ type: "task" }])).toMatch(/only contain subtasks/);
  });
});

describe("ancestorsOf / descendantIdsOf", () => {
  it("lists ancestors root first", () => {
    expect(ancestorsOf("sub", byId).map((n) => n.id)).toEqual(["epic", "task"]);
    expect(ancestorsOf("epic", byId)).toEqual([]);
  });
  it("lists all descendants", () => {
    expect(new Set(descendantIdsOf("epic", nodes))).toEqual(new Set(["task", "sub", "sub2"]));
    expect(descendantIdsOf("sub", nodes)).toEqual([]);
  });
  it("terminates on corrupt cycles", () => {
    const loop = [node("a", "epic", "b"), node("b", "task", "a")];
    expect(ancestorsOf("a", new Map(loop.map((n) => [n.id, n]))).map((n) => n.id)).toEqual(["b"]);
    expect(descendantIdsOf("a", loop)).toEqual(["b"]);
  });
});
