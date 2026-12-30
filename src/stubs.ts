/** Stands in for the webhook helper inside the Anthropic SDK. Wordplay never receives webhooks, so the real one is left out of the build. */
export class Webhook {
  constructor() {
    throw new Error("Webhooks are not part of this build");
  }
}
