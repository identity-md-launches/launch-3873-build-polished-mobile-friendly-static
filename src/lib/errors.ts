import { BaseError, ContractFunctionRevertedError, InsufficientFundsError, UserRejectedRequestError } from "viem";

/** Plain-language message for a failed wallet or contract call. */
export function explainError(error: unknown): string {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return "You declined the request in your wallet. Nothing was sent.";
    if (error.walk((e) => e instanceof InsufficientFundsError)) return "This wallet needs more ETH on Ink to pay for gas.";
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      return `The contract refused this call: ${revert.reason ?? revert.data?.errorName ?? "no reason given"}.`;
    }
    return error.shortMessage;
  }
  if (typeof error === "object" && error && (error as { code?: number }).code === 4001) {
    return "You declined the request in your wallet. Nothing was sent.";
  }
  return error instanceof Error ? error.message : "Unable to finish. Check your connection and try again.";
}
