/**
 * THE VISITOR'S HEADERS A SERVER-SIDE CALL TO THE BACKEND PASSES ON.
 *
 * When this server reads the API on a visitor's behalf (`thetaServerApi()` for
 * pages, `resolveLegacyId()` for middleware), the request leaves from this
 * process, not from the visitor. Two things about the visitor must travel with
 * it, and they are the only two:
 *
 *   cookie           whose session it is. Without it the read is anonymous and
 *                    the row-level rules answer for a stranger (spec §5.4).
 *   x-forwarded-for  where they are. The backend's rate limits and
 *                    `request.ip` read this chain, trusting the hops its
 *                    `TRUST_PROXY` names. Without it every page read arrives
 *                    from this server's own address, and all visitors share one
 *                    rate-limit bucket per server.
 *
 * The chain is passed on UNCHANGED, exactly as the browser path does: the
 * `/api/v1` rewrite in `next.config.ts` forwards it as it came and adds no hop.
 * This server is one of the trusted hops, so the backend walks past it to the
 * entry the edge wrote, and anything a client typed further left is never
 * reached. Appending our own address here would be the one wrong move: it
 * would add a trusted entry the browser path does not have.
 */
const FORWARDED = ["cookie", "x-forwarded-for"] as const;

export type ForwardedHeaders = Partial<Record<(typeof FORWARDED)[number], string>>;

/** Take the headers above from the visitor's incoming request. */
export function pickForwardedHeaders(incoming: Headers): ForwardedHeaders {
  const picked: ForwardedHeaders = {};
  for (const name of FORWARDED) {
    const value = incoming.get(name);
    if (value) picked[name] = value;
  }
  return picked;
}

/** Set them on an outgoing request to the backend. */
export function applyForwardedHeaders(request: Request, forwarded: ForwardedHeaders): void {
  for (const [name, value] of Object.entries(forwarded)) {
    if (value) request.headers.set(name, value);
  }
}
