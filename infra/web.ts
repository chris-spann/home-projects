// Next.js on Lambda + CloudFront (built with OpenNext by sst.aws.Nextjs).
//
// COST: Lambda (1M requests + 400k GB-s free every month) and CloudFront (1 TB + 10M requests
// free every month) — a household's traffic is far below both, so ≈ $0. The site also creates a
// small S3 bucket for static assets (cents) and a few CloudWatch log groups (cents unless very
// chatty). Route 53 adds $0.50/month per hosted zone if you use a custom domain.
import { database } from "./database";
import { uploads } from "./storage";

const isProduction = $app.stage === "production";

/** Random string used to HMAC session tokens: `npx sst secret set SessionSecret <value>`. */
export const sessionSecret = new sst.Secret("SessionSecret");

/** Anthropic API key for the "Ask Claude" panel: `npx sst secret set AnthropicApiKey <key>`.
 *  COST: billed by Anthropic per token (Claude Opus 5.5) plus $10 per 1,000 web searches;
 *  a household asking ~100 questions a month should expect a few dollars. */
export const anthropicApiKey = new sst.Secret("AnthropicApiKey");

// Optional custom domain, read at deploy time:
//   HP_DOMAIN=projects.example.com            (DNS in Route 53 in this AWS account)
//   HP_DOMAIN_CERT_ARN=arn:aws:acm:us-east-1… (DNS elsewhere: bring an ACM cert, add the CNAME)
const domainName = process.env.HP_DOMAIN?.trim();
const domainCert = process.env.HP_DOMAIN_CERT_ARN?.trim();
const domain = domainName
  ? domainCert
    ? { name: domainName, dns: false as const, cert: domainCert }
    : { name: domainName }
  : undefined;

export const site = new sst.aws.Nextjs("Web", {
  link: [database, uploads, sessionSecret, anthropicApiKey],
  // Linking already grants these; listed explicitly so the IAM intent is visible here.
  permissions: [
    {
      actions: ["dsql:DbConnectAdmin", "dsql:DbConnect"],
      resources: [database.nodes.cluster.arn],
    },
  ],
  environment: {
    DB_DRIVER: "dsql",
    DSQL_ENDPOINT: database.endpoint,
    DSQL_REGION: database.region,
    S3_BUCKET: uploads.name,
    // Plain env var so app code doesn't depend on the SST runtime SDK. It's visible to anyone
    // who can read the Lambda's configuration in this account.
    SESSION_SECRET: sessionSecret.value,
    ANTHROPIC_API_KEY: anthropicApiKey.value,
  },
  domain,
  server: {
    architecture: "arm64", // ~20% cheaper per GB-second than x86
    memory: "1024 MB",
    // Claude's answers (with web searches) can take longer than the 20 s default. 60 s is
    // CloudFront's limit without a quota increase; the chat route stops itself at ~50 s.
    timeout: "60 seconds",
  },
});

// Allow browsers on the site's origin (and `sst dev` on localhost in non-production stages)
// to PUT straight into the bucket with presigned URLs. Viewing uses <img> redirects, which
// don't need CORS.
new aws.s3.BucketCorsConfiguration("UploadsCors", {
  bucket: uploads.name,
  corsRules: [
    {
      allowedMethods: ["PUT"],
      allowedHeaders: ["content-type"],
      allowedOrigins: isProduction
        ? [site.url]
        : [site.url, "http://localhost:3000", "http://127.0.0.1:3000"],
      exposeHeaders: ["ETag"],
      maxAgeSeconds: 3600,
    },
  ],
});
