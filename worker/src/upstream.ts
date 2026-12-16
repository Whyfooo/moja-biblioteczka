/** A failed call to an external service. Messages must never contain secrets, tokens or response bodies. */
export class UpstreamError extends Error {}
