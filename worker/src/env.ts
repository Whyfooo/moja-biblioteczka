export interface Env {
  FIREBASE_PROJECT_ID: string;
  OWNER_UID: string;
  /** Comma-separated list of exact origins, e.g. "https://whyfooo.github.io,http://localhost:5500". */
  ALLOWED_ORIGINS: string;
  MISTRAL_MODEL: string;
  /** Secret, set with `wrangler secret put` / .dev.vars. Never log it. */
  MISTRAL_API_KEY?: string;
  /** "owner/name" of the repository with pictures. */
  IMAGE_REPO?: string;
  /** Secret: fine-grained token with write access to the contents of IMAGE_REPO only. Never log it. */
  GITHUB_TOKEN?: string;
}
