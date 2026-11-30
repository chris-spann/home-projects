// Private S3 bucket for issue photos/receipts/documents.
// Browsers upload with presigned PUT URLs and view through short-lived presigned GET URLs
// (minted by GET /api/attachments/[id] after an auth check). Nothing is public.
//
// COST: S3 Standard ~$0.023/GB-month + requests ($0.005 per 1k PUTs, $0.0004 per 1k GETs).
// A few GB of photos ≈ $0.05–0.25/month. Versioning keeps deleted/overwritten objects for 30
// days (lifecycle below) so an accidental delete can be recovered without growing forever.

export const uploads = new sst.aws.Bucket("Uploads", {
  // CORS is configured in web.ts once the site's URL is known (origins = the site only).
  cors: false,
  versioning: true,
});

new aws.s3.BucketLifecycleConfiguration("UploadsLifecycle", {
  bucket: uploads.name,
  rules: [
    {
      id: "expire-old-versions",
      status: "Enabled",
      filter: {},
      noncurrentVersionExpiration: { noncurrentDays: 30 },
      expiration: { expiredObjectDeleteMarker: true },
    },
    {
      id: "abort-incomplete-multipart",
      status: "Enabled",
      filter: {},
      abortIncompleteMultipartUpload: { daysAfterInitiation: 1 },
    },
  ],
});
