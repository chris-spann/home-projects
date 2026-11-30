import { describe, expect, it, vi } from "vitest";
import { createDsqlPoolConfig, regionFromEndpoint, resolveDsqlConfig } from "./dsql";

describe("DSQL config", () => {
  it("parses the region out of a cluster endpoint", () => {
    expect(regionFromEndpoint("abcdefghijklmnopqrstuvwxyz.dsql.us-east-1.on.aws")).toBe(
      "us-east-1",
    );
    expect(regionFromEndpoint("localhost")).toBeUndefined();
  });

  it("reads endpoint/region/user from env", () => {
    expect(
      resolveDsqlConfig({ DSQL_ENDPOINT: "abc.dsql.eu-west-1.on.aws", DSQL_USER: "app" }),
    ).toEqual({ endpoint: "abc.dsql.eu-west-1.on.aws", region: "eu-west-1", user: "app" });
    expect(resolveDsqlConfig({ DSQL_ENDPOINT: "x.example", DSQL_REGION: "us-west-2" })).toEqual({
      endpoint: "x.example",
      region: "us-west-2",
      user: "admin",
    });
  });

  it("explains what's missing", () => {
    expect(() => resolveDsqlConfig({})).toThrow(/DSQL_ENDPOINT/);
  });

  it("builds a TLS pool config with a per-connection token function", async () => {
    const config = await createDsqlPoolConfig({
      endpoint: "abc.dsql.us-east-1.on.aws",
      region: "us-east-1",
      user: "admin",
    });
    expect(config.ssl).toEqual({ rejectUnauthorized: true });
    expect(config.database).toBe("postgres");
    expect(config.port).toBe(5432);
    expect(typeof config.password).toBe("function");
    expect(config.max).toBeLessThanOrEqual(5);
    // Signing is local (SigV4 presign, no network); it only needs some credentials to exist.
    vi.stubEnv("AWS_ACCESS_KEY_ID", "AKIDEXAMPLE");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "example-secret");
    vi.stubEnv("AWS_PROFILE", "");
    try {
      const token = await (config.password as () => Promise<string>)();
      expect(token).toContain("abc.dsql.us-east-1.on.aws");
      expect(token).toContain("Action=DbConnectAdmin");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
