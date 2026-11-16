/**
 * Portfolio permissions. Owners and admins always see the whole workspace;
 * an agent may be limited to the contracts they created ("own" scope), which
 * is what lets an agency give each agent their own portfolio.
 */

export type PortfolioScope = "all" | "own";

export interface AccessContext {
  user: { sub: string };
  membership: { role: string; scope?: string | null };
}

/** Effective scope: admins and owners are never restricted. */
export function portfolioScope(context: AccessContext): PortfolioScope {
  if (context.membership.role === "owner" || context.membership.role === "admin") return "all";
  return context.membership.scope === "own" ? "own" : "all";
}

/** Whether the signed-in member may open this contract. */
export function canAccessContract(
  context: AccessContext,
  contract: { created_by: string },
): boolean {
  if (portfolioScope(context) === "all") return true;
  return contract.created_by === context.user.sub;
}

/** Applies the portfolio filter to a contract list. */
export function filterPortfolio<T extends { created_by: string }>(
  context: AccessContext,
  contracts: T[],
): T[] {
  if (portfolioScope(context) === "all") return contracts;
  return contracts.filter((contract) => contract.created_by === context.user.sub);
}
