import { describe, expect, it } from "vitest";
import { itemHref, projectSlugs, slugify } from "./routes";

describe("itemHref", () => {
  it("puts projects under /projects/<slug> and tasks/subtasks under /tasks/<id>", () => {
    expect(itemHref({ id: "p", type: "epic", slug: "kitchen-remodel" })).toBe(
      "/projects/kitchen-remodel",
    );
    expect(itemHref({ id: "t", type: "task" })).toBe("/tasks/t");
    expect(itemHref({ id: "s", type: "subtask" }, "?edit=1")).toBe("/tasks/s?edit=1");
  });

  it("falls back to the id for a project without a slug", () => {
    expect(itemHref({ id: "p", type: "epic" })).toBe("/projects/p");
    expect(itemHref({ id: "p", type: "epic", slug: null }, "?edit=1")).toBe("/projects/p?edit=1");
  });
});

describe("slugify", () => {
  it("makes lowercase dash-separated slugs", () => {
    expect(slugify("Project Fairway")).toBe("project-fairway");
    expect(slugify("  Kitchen   remodel!! ")).toBe("kitchen-remodel");
    expect(slugify("Bath & laundry")).toBe("bath-and-laundry");
    expect(slugify("Café terrasse")).toBe("cafe-terrasse");
    expect(slugify("Phase 2: drains/gutters")).toBe("phase-2-drains-gutters");
  });

  it("can come out empty, and is capped at 80 characters without a trailing dash", () => {
    expect(slugify("🏡🌱")).toBe("");
    const long = slugify(`${"a".repeat(79)} b`);
    expect(long).toBe("a".repeat(79));
  });
});

describe("projectSlugs", () => {
  const p = (id: string, key: number, title: string) => ({ id, key, title });

  it("uses the plain name when it's unique", () => {
    const s = projectSlugs([p("1", 1, "Kitchen remodel"), p("2", 2, "Project Fairway")]);
    expect([...s.values()]).toEqual(["kitchen-remodel", "project-fairway"]);
  });

  it("appends the key when names collide, are empty, reserved or look like an id", () => {
    const s = projectSlugs([
      p("1", 3, "Kitchen remodel"),
      p("2", 9, "kitchen REMODEL"),
      p("3", 10, "🏡"),
      p("4", 11, "New"),
      p("5", 12, "0f2d8b26-ceee-451a-8a5c-f1f68fcad44a"),
    ]);
    expect(Object.fromEntries(s)).toEqual({
      "1": "kitchen-remodel-3",
      "2": "kitchen-remodel-9",
      "3": "project-10",
      "4": "new-11",
      "5": "0f2d8b26-ceee-451a-8a5c-f1f68fcad44a-12",
    });
  });

  it("never hands out the same slug twice", () => {
    // "Roof 2" is literally what the duplicate "Roof" (key 2) would become.
    const s = projectSlugs([p("a", 1, "Roof"), p("b", 2, "Roof"), p("c", 5, "Roof 2")]);
    expect(new Set(s.values()).size).toBe(3);
    expect(s.get("c")).toBe("roof-2");
    expect(s.get("a")).toBe("roof-1");
    expect(s.get("b")).toBe("b");
  });
});
