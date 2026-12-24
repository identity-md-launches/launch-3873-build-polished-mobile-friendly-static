// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

// TEST FIXTURES ONLY. Minimal stand-ins so tests/e2e/wallet.mjs can exercise the site's
// transactions on a local chain. They are not the Shrink Wrapped contracts. Do not deploy them.

contract TestERC20 {
    string public symbol;
    uint8 public decimals;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    event Transfer(address indexed from, address indexed to, uint256 value);

    constructor(string memory s, uint8 d, uint256 supply) { symbol = s; decimals = d; balanceOf[msg.sender] = supply; }
    function approve(address to, uint256 v) external returns (bool) { allowance[msg.sender][to] = v; return true; }
    function transfer(address to, uint256 v) external returns (bool) { balanceOf[msg.sender] -= v; balanceOf[to] += v; return true; }
    function transferFrom(address from, address to, uint256 v) external returns (bool) {
        allowance[from][msg.sender] -= v; balanceOf[from] -= v; balanceOf[to] += v; return true;
    }
    function burnFrom(address from, uint256 v) external { allowance[from][msg.sender] -= v; balanceOf[from] -= v; emit Transfer(from, address(0), v); }
}

contract TestERC721 {
    string public name = "Test Terminal";
    mapping(uint256 => address) public ownerOf;
    mapping(uint256 => address) public getApproved;
    mapping(address => mapping(address => bool)) public isApprovedForAll;
    function mint(uint256 id) external { ownerOf[id] = msg.sender; }
    function approve(address to, uint256 id) external { require(ownerOf[id] == msg.sender); getApproved[id] = to; }
    function transferFrom(address from, address to, uint256 id) external {
        require(ownerOf[id] == from && (msg.sender == from || getApproved[id] == msg.sender), "not approved");
        ownerOf[id] = to; delete getApproved[id];
    }
}

contract TestERC1155 {
    mapping(address => mapping(uint256 => uint256)) public balanceOf;
    mapping(address => mapping(address => bool)) public isApprovedForAll;
    function mint(uint256 id, uint256 v) external { balanceOf[msg.sender][id] += v; }
    function setApprovalForAll(address op, bool ok) external { isApprovedForAll[msg.sender][op] = ok; }
    function safeTransferFrom(address from, address to, uint256 id, uint256 v, bytes calldata) external {
        require(msg.sender == from || isApprovedForAll[from][msg.sender], "not approved");
        balanceOf[from][id] -= v; balanceOf[to][id] += v;
    }
}

contract TestSealNFT {
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    mapping(uint256 => address) public ownerOf;
    uint256[] ids;
    bool public enumerable = true;
    function setEnumerable(bool v) external { enumerable = v; }
    function mint(address to) external returns (uint256 id) { id = ids.length + 1; ids.push(id); ownerOf[id] = to; emit Transfer(address(0), to, id); }
    function balanceOf(address o) public view returns (uint256 n) { for (uint256 i; i < ids.length; i++) if (ownerOf[ids[i]] == o) n++; }
    function tokenOfOwnerByIndex(address o, uint256 k) external view returns (uint256) {
        require(enumerable);
        for (uint256 i; i < ids.length; i++) if (ownerOf[ids[i]] == o) { if (k == 0) return ids[i]; k--; }
        revert();
    }
}

contract TestPackVault {
    struct Item { uint8 kind; address token; uint256 id; uint256 amount; }
    struct Pack { uint8 tier; uint8 mode; uint64 sealedAt; uint64 sealedBlock; bool ripped; }
    TestERC20 shrink; TestSealNFT nft;
    mapping(uint256 => Pack) public packs;
    mapping(uint256 => Item[]) contents;
    mapping(uint256 => bytes32) public commitments;
    constructor(TestERC20 s, TestSealNFT n) { shrink = s; nft = n; }

    function sealPack(uint8 tier, uint8 mode, Item[] calldata items, bytes32 commitment) external returns (uint256 id) {
        uint256[3] memory burns = [uint256(10_000 ether), 25_000 ether, 50_000 ether];
        uint256[3] memory maxItems = [uint256(4), 8, 12];
        require(items.length > 0 && items.length <= maxItems[tier], "item count");
        require(commitment != 0 && mode < 3, "bad input");
        shrink.burnFrom(msg.sender, burns[tier]);
        id = nft.mint(msg.sender);
        for (uint256 i; i < items.length; i++) { contents[id].push(items[i]); _move(items[i], msg.sender, address(this)); }
        packs[id] = Pack(tier, mode, uint64(block.timestamp), uint64(block.number), false);
        commitments[id] = commitment;
    }
    function ripSeal(uint256 id) external {
        require(nft.ownerOf(id) == msg.sender, "not owner");
        require(!packs[id].ripped, "already ripped");
        packs[id].ripped = true;
        for (uint256 i; i < contents[id].length; i++) _move(contents[id][i], address(this), msg.sender);
    }
    function _move(Item memory it, address from, address to) internal {
        if (it.kind == 0) TestERC721(it.token).transferFrom(from, to, it.id);
        else if (it.kind == 1) TestERC1155(it.token).safeTransferFrom(from, to, it.id, it.amount, "");
        else if (from == address(this)) TestERC20(it.token).transfer(to, it.amount);
        else TestERC20(it.token).transferFrom(from, to, it.amount);
    }
}

contract TestStreakVault {
    TestSealNFT nft;
    uint256 accounted;
    mapping(uint256 => uint256) public pendingRewards;
    constructor(TestSealNFT n) { nft = n; }
    receive() external payable {}
    function sync() external { uint256 fresh = address(this).balance - accounted; accounted += fresh; pendingRewards[1] += fresh; }
    function claim(uint256 id) external {
        require(nft.ownerOf(id) == msg.sender, "not owner");
        uint256 v = pendingRewards[id]; pendingRewards[id] = 0; accounted -= v;
        (bool ok,) = msg.sender.call{value: v}(""); require(ok);
    }
}
