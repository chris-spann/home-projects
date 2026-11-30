// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- SST's generated globals
/// <reference path="./.sst/platform/config.d.ts" />
//
// home-projects on AWS (SST v4): Next.js on Lambda + CloudFront, Aurora DSQL, private S3 bucket.
// See docs/DEPLOY.md. Expected cost for one household: roughly $0–2/month (mostly free tiers;
// see the COST notes in infra/*.ts).
//
//   npx sst secret set SessionSecret "$(openssl rand -base64 48)" --stage production
//   npx sst deploy --stage production
//
// Region defaults to us-east-1; override with HP_AWS_REGION (must be a region with Aurora DSQL).
// Credentials come from the standard AWS chain (AWS_PROFILE, SSO, env vars).
export default $config({
  app(input) {
    const production = input?.stage === "production";
    return {
      name: "home-projects",
      home: "aws",
      // Production keeps the database and bucket even on `sst remove`; dev stages clean up.
      removal: production ? "retain" : "remove",
      protect: production,
      providers: {
        aws: {
          // The SSO profile created with `aws configure sso` (see docs/DEPLOY.md). Override with
          // AWS_PROFILE, or leave both unset in CI where credentials come from env vars.
          profile: process.env.AWS_ACCESS_KEY_ID
            ? undefined
            : (process.env.AWS_PROFILE ?? "home-projects"),
          region: (process.env.HP_AWS_REGION ?? "us-east-1") as aws.Region,
          defaultTags: { tags: { app: "home-projects", stage: input?.stage ?? "dev" } },
        },
      },
    };
  },
  async run() {
    const { database } = await import("./infra/database");
    const { uploads } = await import("./infra/storage");
    const { site } = await import("./infra/web");
    return {
      url: site.url,
      bucket: uploads.name,
      dsqlEndpoint: database.endpoint,
    };
  },
});
