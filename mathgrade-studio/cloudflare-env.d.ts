declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    AZURE_OPENAI_API_KEY?: string;
    AZURE_OPENAI_BASE_URL?: string;
    AZURE_OPENAI_DEPLOYMENT?: string;
    OPENAI_API_KEY?: string;
    OPENAI_MODEL?: string;
    AI_GRADING_PROVIDER?: string;
    AI_GRADING_V2?: string;
    AI_LEARNING_DATA_ENABLED?: string;
    AI_DATA_EXPORT_ENABLED?: string;
    AI_INPUT_TOKEN_LIMIT?: string;
    AI_INPUT_USD_PER_MILLION?: string;
    AI_CACHED_INPUT_USD_PER_MILLION?: string;
    AI_OUTPUT_USD_PER_MILLION?: string;
  }
}

interface ImportMetaEnv {
  readonly SITES_HOSTING: boolean;
}
