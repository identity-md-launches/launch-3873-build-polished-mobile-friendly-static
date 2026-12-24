/**
 * Contract interfaces the site calls.
 *
 * Named in the brief: sealPack(tier, mode, items, commitment), ripSeal(tokenId),
 * pendingRewards(tokenId), sync(), claim(tokenId).
 *
 * ASSUMED, because the brief doesn't define them. Check against the verified source before launch:
 *   - the Item struct (kind, token, id, amount) and kind order 0 = ERC-721, 1 = ERC-1155, 2 = ERC-20
 *   - tier and mode as uint8, and commitment as bytes32
 *   - packs(tokenId), which gives a pack's tier, mode, seal time, seal block and ripped flag
 *   - ERC-721 Enumerable on ShrinkSealNFT (without it, owners add packs by token ID)
 *   - ShrinkPackVault as the spender that burns $SHRINK and pulls in the items
 */
import { parseAbi } from "viem";

export const packVaultAbi = parseAbi([
  "struct Item { uint8 kind; address token; uint256 id; uint256 amount; }",
  "function sealPack(uint8 tier, uint8 mode, Item[] items, bytes32 commitment) returns (uint256 tokenId)",
  "function ripSeal(uint256 tokenId)",
  "function packs(uint256 tokenId) view returns (uint8 tier, uint8 mode, uint64 sealedAt, uint64 sealedBlock, bool ripped)",
]);

export const streakVaultAbi = parseAbi([
  "function pendingRewards(uint256 tokenId) view returns (uint256)",
  "function sync()",
  "function claim(uint256 tokenId)",
]);

export const sealNftAbi = parseAbi([
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
  "function balanceOf(address owner) view returns (uint256)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)",
]);

export const erc20Abi = parseAbi([
  "function balanceOf(address owner) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
]);

export const erc721Abi = parseAbi([
  "function name() view returns (string)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function getApproved(uint256 tokenId) view returns (address)",
  "function isApprovedForAll(address owner, address operator) view returns (bool)",
  "function approve(address to, uint256 tokenId)",
]);

export const erc1155Abi = parseAbi([
  "function balanceOf(address account, uint256 id) view returns (uint256)",
  "function isApprovedForAll(address account, address operator) view returns (bool)",
  "function setApprovalForAll(address operator, bool approved)",
]);
