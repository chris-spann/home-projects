// OpenNext build settings (used by `sst deploy` through sst.aws.Nextjs).
// Stream responses from Lambda instead of buffering them, so "Ask Claude" answers appear word by
// word in production as they do locally. This applies to the whole site's server function.
const config = {
  default: {
    override: {
      wrapper: "aws-lambda-streaming",
    },
  },
};

export default config;
