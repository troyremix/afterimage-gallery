declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    GALLERY_SETUP_SHA256?: string;
  }
}
