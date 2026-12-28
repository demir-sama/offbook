/**
 * OffBook Skill Agent — zero-dependency deterministic Q&A engine (EN + 中文).
 *
 * Scores the user's message against 14 intent clusters (EN + Chinese keywords, phrase boosts),
 * then renders a grounded answer from the OffBook knowledge base with live protocol telemetry
 * injected. No external API is required; an optional LLM enrichment lives in the API route.
 */

export type AssistantLang = "en" | "zh";

export interface LiveTelemetry {
  bnbPriceUsd: number;
  encryptedOps: number;
  uniqueBorrowers: number;
  chainId: number;
  maxLtvPct: number;
  liqLtvPct: number;
  plaintextLeakedBytes: number;
  lastIndexedBlock: string | null;
  syncLagSeconds: number | null;
  breakdown: {
    deposits: number;
    borrows: number;
    repays: number;
    withdrawals: number;
    liquidationChecks: number;
    healthyChecks: number;
    liquidations: number;
  } | null;
  live: boolean;
}

export interface AssistantAction {
  label: string;
  href: string;
  external?: boolean;
}

export interface AssistantContract {
  label: string;
  address: string;
}

export interface AssistantReply {
  answer: string;
  steps?: string[];
  actions?: AssistantAction[];
  contracts?: AssistantContract[];
  followUps: string[];
  liveSnapshot: {
    bnbPriceUsd: number;
    encryptedOps: number;
    chainId: number;
    maxLtvPct: number;
    liqLtvPct: number;
  };
  skillTag: string;
  intent: IntentId;
  engine: "skill-agent" | "skill-agent+llm";
}

export const CONTRACTS = {
  vault: "0x9C535B153a64d3F815F67b6C04a6BC5fa112cEB5",
  cwbnb: "0x65a3C90B68255BF1027830B0b0d492381751b688",
  oracle: "0xc92bd02c2DB249B701ABB842f6E797263EDB587c",
  cUSDCMock: "0xbD875FBC6048461f703691793049Da082CeF9e78",
  usdcMock: "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
  zamaAcl: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
  zamaKms: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
  zamaInputVerifier: "0xDd378841F0125656b97818d9d371e1027Df4c424",
} as const;

export const FALLBACK_TELEMETRY: LiveTelemetry = {
  bnbPriceUsd: 600,
  encryptedOps: 0,
  uniqueBorrowers: 0,
  chainId: 97,
  maxLtvPct: 75,
  liqLtvPct: 80,
  plaintextLeakedBytes: 0,
  lastIndexedBlock: null,
  syncLagSeconds: null,
  breakdown: null,
  live: false,
};

export type IntentId =
  | "quickstart"
  | "wallet"
  | "borrowing"
  | "liquidation"
  | "privacy"
  | "repay"
  | "stats"
  | "contracts"
  | "security"
  | "markets"
  | "backend"
  | "builder"
  | "troubleshoot"
  | "fallback";

type Loc = Record<AssistantLang, string>;

interface IntentDef {
  id: Exclude<IntentId, "fallback">;
  /** [keyword, weight] — matched as substrings on the normalized message. */
  keywords: Array<[string, number]>;
  tag: Loc;
}

const INTENTS: IntentDef[] = [
  {
    id: "quickstart",
    tag: { en: "Vault Onboarding Skill", zh: "金库入门技能" },
    keywords: [
      ["how do i use", 5], ["how to use", 5], ["how do i start", 5], ["get started", 5], ["getting started", 5],
      ["quickstart", 5], ["quick start", 5], ["step by step", 4], ["step-by-step", 4], ["tutorial", 4],
      ["walkthrough", 3], ["how does it work", 2], ["how it works", 2], ["guide", 3], ["first time", 3],
      ["how do i borrow", 4], ["how to borrow", 4], ["begin", 2], ["onboard", 3], ["instructions", 3],
      ["怎么用", 5], ["如何使用", 5], ["怎么使用", 5], ["如何开始", 5], ["怎么开始", 5], ["入门", 4],
      ["步骤", 4], ["教程", 4], ["新手", 3], ["指南", 3], ["怎么借", 4], ["如何借款", 4], ["使用方法", 5],
    ],
  },
  {
    id: "wallet",
    tag: { en: "Wallet & Network Skill", zh: "钱包与网络技能" },
    keywords: [
      ["metamask", 5], ["mobile", 3], ["wallet", 3], ["connect", 3], ["-32005", 6], ["32005", 5],
      ["chain id", 4], ["chainid", 4], ["network", 3], ["switch network", 4], ["add network", 4],
      ["coinbase", 4], ["trust wallet", 4], ["walletconnect", 4], ["eip-6963", 5], ["6963", 4],
      ["deep link", 4], ["tbnb", 3], ["faucet", 2], ["wrong network", 4], ["rabby", 3], ["okx", 3],
      ["钱包", 4], ["连接", 3], ["网络", 3], ["切换网络", 4], ["添加网络", 4], ["手机", 3], ["移动端", 3],
      ["链 id", 3], ["水龙头", 2],
    ],
  },
  {
    id: "borrowing",
    tag: { en: "Confidential Borrowing Skill", zh: "机密借款技能" },
    keywords: [
      ["confidential borrow", 5], ["borrowing", 3], ["borrow", 2], ["max ltv", 5], ["75%", 4], ["75 %", 4],
      ["ltv", 2], ["fhe.select", 6], ["branchless", 5], ["erc-7984", 4], ["erc7984", 4], ["7984", 3],
      ["collateral", 2], ["loan", 3], ["how much can i borrow", 5], ["borrow limit", 4], ["revert", 2],
      ["借款", 3], ["借贷", 3], ["最高 ltv", 5], ["抵押率", 3], ["贷款", 3], ["能借多少", 5], ["无分支", 5],
    ],
  },
  {
    id: "liquidation",
    tag: { en: "Blind Liquidation Skill", zh: "盲化清算技能" },
    keywords: [
      ["blind liquidation", 6], ["liquidation", 4], ["liquidat", 4], ["80%", 4], ["80 %", 4],
      ["threshold", 2], ["kms", 3], ["checksignatures", 5], ["makepubliclydecryptable", 6],
      ["oracle", 3], ["crash", 3], ["simulator", 3], ["-25%", 3], ["price drop", 3], ["health factor", 2],
      ["清算", 5], ["盲化", 4], ["盲清算", 6], ["阈值", 2], ["预言机", 3], ["暴跌", 3], ["模拟器", 3], ["健康因子", 2],
    ],
  },
  {
    id: "privacy",
    tag: { en: "Privacy & MEV Shield Skill", zh: "隐私与 MEV 防护技能" },
    keywords: [
      ["mev", 5], ["bot", 3], ["explorer", 3], ["bscscan", 2], ["can't see", 4], ["cannot see", 4],
      ["cant see", 4], ["hidden", 3], ["privacy", 3], ["private", 2], ["ciphertext", 4], ["handle", 2],
      ["eip-712", 4], ["eip712", 4], ["re-encrypt", 4], ["reencrypt", 4], ["adversarial", 3],
      ["split dashboard", 5], ["what bots see", 5], ["who can see", 4], ["leak", 2],
      ["机器人", 4], ["浏览器", 3], ["看不到", 4], ["隐私", 4], ["密文", 4], ["谁能看到", 4], ["双视角", 5], ["泄露", 2],
    ],
  },
  {
    id: "repay",
    tag: { en: "Repay & Withdraw Skill", zh: "还款与提取技能" },
    keywords: [
      ["repay", 5], ["repayment", 5], ["withdraw", 5], ["withdrawal", 5], ["fhe.min", 6], ["over-repay", 5],
      ["overpay", 5], ["over repay", 5], ["pay back", 4], ["close position", 3], ["get my collateral", 4],
      ["还款", 5], ["偿还", 5], ["提取", 5], ["取出", 4], ["赎回", 4], ["多还", 4], ["关闭仓位", 3],
    ],
  },
  {
    id: "stats",
    tag: { en: "Live Telemetry Skill", zh: "实时数据技能" },
    keywords: [
      ["stats", 5], ["statistics", 5], ["analytics", 4], ["telemetry", 5], ["live data", 4], ["bnb price", 4],
      ["price of bnb", 4], ["encrypted ops", 5], ["operations", 2], ["how many", 2], ["postgres", 3],
      ["neon", 3], ["indexer", 3], ["sync lag", 4], ["metrics", 4], ["dashboard data", 3],
      ["统计", 5], ["数据", 3], ["实时", 2], ["分析", 3], ["价格", 3], ["多少笔", 4], ["索引", 3], ["指标", 4],
    ],
  },
  {
    id: "contracts",
    tag: { en: "Contract Directory Skill", zh: "合约地址技能" },
    keywords: [
      ["contract address", 6], ["contracts", 4], ["contract", 3], ["address", 3], ["addresses", 4],
      ["deployed", 3], ["deployment", 3], ["offbookvault", 4], ["cwbnb", 2], ["cusdcmock", 2],
      ["verify contract", 4], ["acl", 2],
      ["合约地址", 6], ["合约", 4], ["地址", 4], ["部署", 3],
    ],
  },
  {
    id: "security",
    tag: { en: "Security & Audit Skill", zh: "安全与审计技能" },
    keywords: [
      ["security", 5], ["secure", 4], ["audit", 5], ["semgrep", 6], ["slither", 6], ["tests", 3],
      ["tested", 3], ["33/33", 6], ["invariant", 4], ["safe", 3], ["vulnerab", 4], ["acl refusal", 4],
      ["安全", 5], ["审计", 5], ["测试", 3], ["漏洞", 4], ["可靠", 3],
    ],
  },
  {
    id: "markets",
    tag: { en: "Markets & Roadmap Skill", zh: "市场与路线图技能" },
    keywords: [
      ["market", 4], ["roadmap", 5], ["mainnet", 5], ["cbtc", 4], ["ceth", 4], ["cfdusd", 4], ["slisbnb", 4],
      ["future", 2], ["risk planner", 4], ["planner", 3], ["supported assets", 4], ["which tokens", 4],
      ["市场", 4], ["路线图", 5], ["主网", 5], ["未来", 2], ["风险规划", 4], ["支持哪些", 4],
    ],
  },
  {
    id: "backend",
    tag: { en: "Backend & API Skill", zh: "后端与 API 技能" },
    keywords: [
      ["backend", 5], ["api", 4], ["/api", 5], ["endpoint", 4], ["architecture", 3], ["rpc", 3],
      ["failover", 4], ["keeper", 3], ["stream", 3], ["sse", 4], ["redis", 3], ["upstash", 3],
      ["rate limit", 3], ["server", 3], ["database", 3], ["tech stack", 4], ["stack", 2],
      ["后端", 5], ["接口", 4], ["架构", 4], ["服务器", 3], ["数据库", 3], ["技术栈", 4],
    ],
  },
  {
    id: "builder",
    tag: { en: "Builder & Hackathon Skill", zh: "开发者与黑客松技能" },
    keywords: [
      ["who built", 6], ["who made", 6], ["who created", 6], ["builder", 4], ["author", 4], ["daniel", 4],
      ["demir", 4], ["hackathon", 5], ["track", 3], ["zama track", 4], ["github", 3], ["open source", 4],
      ["open-source", 4], ["team", 3], ["repo", 3],
      ["谁开发", 6], ["谁做的", 6], ["开发者", 4], ["作者", 4], ["黑客松", 5], ["赛道", 4], ["开源", 4], ["团队", 3],
    ],
  },
  {
    id: "troubleshoot",
    tag: { en: "Troubleshooting Skill", zh: "故障排查技能" },
    keywords: [
      ["error", 4], ["fail", 4], ["failed", 4], ["not working", 5], ["doesn't work", 5], ["doesnt work", 5],
      ["stuck", 4], ["problem", 4], ["issue", 3], ["troubleshoot", 5], ["operator", 4], ["approve", 3],
      ["approval", 3], ["gas", 3], ["out of gas", 5], ["insufficient", 4], ["decrypt", 3], ["rejected", 3],
      ["pending", 2], ["zero", 1], ["fix", 3], ["help", 1],
      ["错误", 4], ["失败", 4], ["不能用", 5], ["无法", 3], ["卡住", 4], ["问题", 3], ["排查", 5], ["授权", 4],
      ["批准", 3], ["手续费", 3], ["解密", 3], ["修复", 3],
    ],
  },
];

function normalize(s: string): string {
  return s.toLowerCase().replace(/[?!.,;:，。？！、]/g, " ").replace(/\s+/g, " ").trim();
}

export function scoreIntents(message: string): Array<{ id: IntentId; score: number }> {
  const m = normalize(message);
  const scores = INTENTS.map((intent) => {
    let score = 0;
    for (const [kw, w] of intent.keywords) {
      if (m.includes(kw)) score += w;
    }
    return { id: intent.id as IntentId, score };
  });
  return scores.sort((a, b) => b.score - a.score);
}

export function detectIntent(
  message: string,
  history?: Array<{ role: "user" | "assistant"; content: string }>,
): { primary: IntentId; secondary: IntentId | null } {
  let ranked = scoreIntents(message);
  // Very short follow-ups ("and then?", "继续") inherit context from the previous user turn.
  if ((ranked[0]?.score ?? 0) < 2 && history && history.length > 0) {
    const prevUser = [...history].reverse().find((h) => h.role === "user");
    if (prevUser && normalize(message).length <= 24) {
      ranked = scoreIntents(prevUser.content + " " + message);
    }
  }
  const top = ranked[0];
  if (!top || top.score < 2) return { primary: "fallback", secondary: null };
  const second = ranked[1];
  return {
    primary: top.id,
    secondary: second && second.score >= 3 && second.score >= top.score * 0.6 ? second.id : null,
  };
}

const fmtUsd = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function lagText(t: LiveTelemetry, lang: AssistantLang): string {
  if (t.syncLagSeconds == null) return lang === "zh" ? "同步延迟暂不可用" : "sync lag unavailable";
  const s = Math.max(0, Math.round(t.syncLagSeconds));
  if (lang === "zh") return s < 90 ? "索引同步延迟约 " + s + " 秒" : "索引同步延迟约 " + Math.round(s / 60) + " 分钟";
  return s < 90 ? "indexer sync lag ~" + s + "s" : "indexer sync lag ~" + Math.round(s / 60) + " min";
}

const A = {
  app: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "打开实时金库 → /app" : "Open Live Vault → /app", href: "/app" }),
  analytics: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "查看数据分析 → /analytics" : "Inspect Analytics → /analytics", href: "/analytics" }),
  sim: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "体验暴跌模拟器 →" : "Try Crash Simulator →", href: "/#crash-simulator" }),
  markets: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "查看市场 → /markets" : "Explore Markets → /markets", href: "/markets" }),
  security: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "查看安全页 → /security" : "View Security → /security", href: "/security" }),
  docs: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "阅读文档 → /docs" : "Read Docs → /docs", href: "/docs" }),
  about: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "关于 OffBook → /about" : "About OffBook → /about", href: "/about" }),
  faucet: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "领取 tBNB（BNB Chain 水龙头）" : "Get tBNB (BNB Chain faucet)", href: "https://www.bnbchain.org/en/testnet-faucet", external: true }),
  metamask: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "在 MetaMask 手机 App 中打开" : "Open in MetaMask Mobile", href: "https://metamask.app.link/dapp/offbook-eight.vercel.app/app", external: true }),
  github: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "GitHub 开源仓库" : "GitHub Repository", href: "https://github.com/demir-sama/offbook", external: true }),
  vaultScan: (l: AssistantLang): AssistantAction => ({ label: l === "zh" ? "在 BscScan 查看金库" : "Vault on BscScan", href: "https://testnet.bscscan.com/address/" + CONTRACTS.vault, external: true }),
};

const CONTRACT_LIST = (l: AssistantLang): AssistantContract[] => [
  { label: "OffBookVault", address: CONTRACTS.vault },
  { label: l === "zh" ? "CWBNB（ERC-7984 抵押品）" : "CWBNB (ERC-7984 collateral)", address: CONTRACTS.cwbnb },
  { label: "TestnetDemoOracle", address: CONTRACTS.oracle },
  { label: l === "zh" ? "cUSDCMock（ERC-7984 债务）" : "cUSDCMock (ERC-7984 debt)", address: CONTRACTS.cUSDCMock },
  { label: l === "zh" ? "USDCMock（ERC-20 封装源）" : "USDCMock (ERC-20 wrap source)", address: CONTRACTS.usdcMock },
  { label: l === "zh" ? "Zama ACL（BSC 测试网）" : "Zama ACL (BSC Testnet)", address: CONTRACTS.zamaAcl },
  { label: l === "zh" ? "Zama KMS（BSC 测试网）" : "Zama KMS (BSC Testnet)", address: CONTRACTS.zamaKms },
  { label: "Zama InputVerifier", address: CONTRACTS.zamaInputVerifier },
];

type Draft = Omit<AssistantReply, "liveSnapshot" | "engine" | "intent">;

function render(intent: IntentId, lang: AssistantLang, t: LiveTelemetry): Draft {
  const zh = lang === "zh";
  const price = fmtUsd(t.bnbPriceUsd);
  const ops = t.encryptedOps.toLocaleString("en-US");
  const liveNote = t.live
    ? zh ? "（实时数据）" : "(live)"
    : zh ? "（缓存/默认值，实时源暂时不可用）" : "(cached default — live source momentarily unavailable)";

  switch (intent) {
    case "quickstart":
      return {
        skillTag: zh ? "金库入门技能" : "Vault Onboarding Skill",
        answer: zh
          ? "按以下 7 步即可在 BSC 测试网（链 ID 97）完成一次完整的机密借款。所有金额都在你的浏览器中加密，链上只保存密文。"
          : "Follow these 7 steps to complete a full confidential borrow on BSC Testnet (chain ID 97). Every amount is encrypted in your browser, so only ciphertext is stored onchain.",
        steps: zh
          ? [
              "打开 /app，点击「连接钱包」，选择 MetaMask、Coinbase Wallet 或任意 EIP-6963 钱包。",
              "切换到 BNB Smart Chain 测试网（链 ID 97）；如钱包没有该网络，OffBook 会提示自动添加。",
              "领取 tBNB 作为 Gas：使用 BNB Chain 测试网水龙头。",
              "在「测试网水龙头与授权」栏点击 faucetMint，铸造 10 cWBNB 测试抵押品。",
              "授权金库为操作员：对 cWBNB 和 cUSDCMock 调用 setOperator（有效期 30 天），否则金库只能转入加密的 0。",
              "在「存入与借款」中存入 cWBNB，然后借出 cUSDCMock，保持 LTV ≤ 75%。超过 75% 的请求会以无分支方式变为加密 0，不会回滚。",
              "在「双视角面板」签名 EIP-712 许可，在本地解密你的私密余额；之后可在「还款与提取」中还款或取回抵押品。",
            ]
          : [
              "Open /app and click Connect Wallet — pick MetaMask, Coinbase Wallet, or any EIP-6963 wallet.",
              "Switch to BNB Smart Chain Testnet (chain ID 97). If your wallet lacks it, OffBook offers to add it automatically.",
              "Get tBNB for gas from the BNB Chain testnet faucet.",
              "In the Testnet faucet & approvals bar, click faucetMint to mint 10 cWBNB of test collateral.",
              "Approve the vault as operator: call setOperator on cWBNB and cUSDCMock (valid 30 days), otherwise the vault can only pull an encrypted zero.",
              "In Deposit & Borrow, deposit cWBNB, then borrow cUSDCMock while keeping LTV ≤ 75%. Requests above 75% become an encrypted 0 branchlessly instead of reverting.",
              "In the Split Dashboard, sign the EIP-712 permit to decrypt your private balances locally; later use Repay & Withdraw to repay or take collateral back.",
            ],
        actions: [A.app(lang), A.faucet(lang), A.sim(lang)],
        followUps: zh
          ? ["如何在 MetaMask 手机端连接？", "盲化清算是如何工作的？", "为什么 MEV 机器人看不到我的仓位？"]
          : ["How do I connect MetaMask Mobile?", "How does Blind Liquidation work?", "Why can't MEV bots see my position?"],
      };

    case "wallet":
      return {
        skillTag: zh ? "钱包与网络技能" : "Wallet & Network Skill",
        answer: zh
          ? "OffBook 运行在 BNB Smart Chain 测试网（链 ID 97，十六进制 0x61）。桌面端通过 EIP-6963 自动发现已安装的钱包（MetaMask、Rabby、OKX、Trust、Binance Web3 等），也支持 Coinbase Wallet。手机上请在 MetaMask App 内置浏览器中打开 OffBook。错误 -32005 表示 RPC 节点限流（“Request exceeds defined limit”），属于临时问题：OffBook 的 /api/rpc 会在 4 个 BSC 测试网节点间自动故障切换，稍等几秒重试即可。"
          : "OffBook runs on BNB Smart Chain Testnet (chain ID 97, hex 0x61). On desktop, EIP-6963 discovery surfaces every installed wallet (MetaMask, Rabby, OKX, Trust, Binance Web3…) and Coinbase Wallet is supported too. On a phone, open OffBook inside the MetaMask app's built-in browser. Error -32005 means an RPC node is rate-limiting you (\"Request exceeds defined limit\") — it is transient: OffBook's /api/rpc proxy fails over across 4 BSC Testnet nodes, so wait a few seconds and retry.",
        steps: zh
          ? [
              "手机端：点击下方「在 MetaMask 手机 App 中打开」，或在 MetaMask 浏览器输入 offbook-eight.vercel.app/app。",
              "点击「连接钱包」并批准连接请求。",
              "若提示网络错误，点击「切换到 97」；钱包会请求添加 BNB Smart Chain Testnet（RPC https://bsc-testnet-rpc.publicnode.com，浏览器 testnet.bscscan.com）。",
              "若没有 tBNB，前往 BNB Chain 测试网水龙头领取 Gas。",
              "若出现 -32005，等待几秒后重试；交易不会因为临时限流而被阻止。",
            ]
          : [
              "On mobile: tap \"Open in MetaMask Mobile\" below, or type offbook-eight.vercel.app/app in the MetaMask browser.",
              "Tap Connect Wallet and approve the connection request.",
              "If you see a network warning, tap \"Switch to 97\"; your wallet will offer to add BNB Smart Chain Testnet (RPC https://bsc-testnet-rpc.publicnode.com, explorer testnet.bscscan.com).",
              "If you have no tBNB, use the BNB Chain testnet faucet for gas.",
              "If -32005 appears, wait a few seconds and retry; a transient rate limit does not block your transaction.",
            ],
        actions: [A.metamask(lang), A.app(lang), A.faucet(lang)],
        followUps: zh
          ? ["如何一步步完成借款？", "交易失败或卡住怎么办？", "合约地址是什么？"]
          : ["How do I borrow step by step?", "My transaction failed or is stuck — what now?", "What are the contract addresses?"],
      };

    case "borrowing":
      return {
        skillTag: zh ? "机密借款技能" : "Confidential Borrowing Skill",
        answer: zh
          ? "机密借款让你以加密的 cWBNB（ERC-7984）为抵押借出加密的 cUSDCMock，最高 LTV 为 " + t.maxLtvPct + "%。偿付能力检查 debt × 10000 ≤ collateral × price × 7500 直接在 euint128 密文上计算。关键在于 OffBook 使用无分支的 FHE.select：超额借款不会回滚，而是把转账金额替换为加密的 0。这样观察者无法通过“是否回滚”的模式二分搜索你的仓位大小。当前 BNB 价格为 " + price + " " + liveNote + "。"
          : "Confidential borrowing lets you post encrypted cWBNB (ERC-7984) as collateral and borrow encrypted cUSDCMock up to " + t.maxLtvPct + "% LTV. The solvency check debt × 10000 ≤ collateral × price × 7500 runs directly on euint128 ciphertexts. Crucially, OffBook uses branchless FHE.select: an oversized borrow does not revert — it substitutes an encrypted 0 as the transferred amount. Observers therefore cannot binary-search your position size from revert patterns. The current BNB price is " + price + " " + liveNote + ".",
        steps: zh
          ? [
              "存入：浏览器加密金额并附带零知识输入证明，金库更新你的加密抵押品句柄。",
              "借款：输入 cUSDCMock 数量，金库在密文上检查新 LTV 是否 ≤ 75%。",
              "安全请求：加密的 cUSDCMock 转入你的钱包，债务句柄增加。",
              "不安全请求（> 75%）：交易仍然成功，但 FHE.select 选择加密 0，债务保持不变。",
              "只有你本人能通过 EIP-712 签名解密并确认实际结果。",
            ]
          : [
              "Deposit: your browser encrypts the amount with a zero-knowledge input proof, and the vault updates your encrypted collateral handle.",
              "Borrow: enter a cUSDCMock amount; the vault checks on ciphertext whether the new LTV stays ≤ 75%.",
              "Safe request: encrypted cUSDCMock is transferred to you and your debt handle increases.",
              "Unsafe request (> 75%): the transaction still succeeds, but FHE.select picks an encrypted 0 and your debt is unchanged.",
              "Only you can decrypt with an EIP-712 signature to confirm the actual outcome.",
            ],
        actions: [A.app(lang), A.docs(lang)],
        followUps: zh
          ? ["盲化清算是如何工作的？", "如何还款和提取？", "如何一步步完成借款？"]
          : ["How does Blind Liquidation work?", "How do repay and withdraw work?", "How do I borrow step by step?"],
      };

    case "liquidation":
      return {
        skillTag: zh ? "盲化清算技能" : "Blind Liquidation Skill",
        answer: zh
          ? "当加密 LTV 超过 " + t.liqLtvPct + "% 时，仓位可被清算——但整个过程是“盲化”的。任何人都可以调用 checkLiquidation(borrower)，合约在密文上计算布尔值 LTV > " + t.liqLtvPct + "%，并通过 FHE.makePubliclyDecryptable(ebool) 将其标记为可公开解密。Zama KMS 只解密这一个 true/false，settleLiquidation 用 FHE.checkSignatures 验证门限签名证明。除这 1 比特外，抵押品、债务和 LTV 始终保持加密。检查期间仓位会被锁定，直到结算完成。"
          : "A position becomes liquidatable when its encrypted LTV exceeds " + t.liqLtvPct + "% — but the process is blind. Anyone can call checkLiquidation(borrower); the contract computes the boolean LTV > " + t.liqLtvPct + "% on ciphertext and marks it publicly decryptable with FHE.makePubliclyDecryptable(ebool). The Zama KMS decrypts only that single true/false, and settleLiquidation verifies the threshold-signature proof with FHE.checkSignatures. Apart from that 1 bit, collateral, debt and LTV stay encrypted. The position is locked while a check is pending until it is settled.",
        steps: zh
          ? [
              "在首页暴跌模拟器中拖动价格滑块，观察私密 LTV 变化。",
              "在测试网上，任何人都可以使用 TestnetDemoOracle 的 -10% / -25% / -40% 按钮模拟 BNB 下跌，或用 Reset 恢复 $600。",
              "调用 checkLiquidation(borrower)：生成加密布尔值并锁定仓位操作。",
              "Zama KMS 公开解密该布尔值并返回门限签名证明。",
              "调用 settleLiquidation：若为 true，则扣押抵押品并重置仓位；若为 false，则安全解锁，不发生清算。",
            ]
          : [
              "Drag the price slider in the homepage Crash Simulator to watch your private LTV move.",
              "On testnet, anyone can use the TestnetDemoOracle -10% / -25% / -40% buttons to simulate a BNB drop, or Reset to restore $600.",
              "Call checkLiquidation(borrower): an encrypted boolean is produced and position mutations are locked.",
              "The Zama KMS publicly decrypts that boolean and returns a threshold-signature proof.",
              "Call settleLiquidation: if true, collateral is seized and the position resets; if false, the vault unlocks cleanly with no liquidation.",
            ],
        actions: [A.sim(lang), A.app(lang), A.security(lang)],
        followUps: zh
          ? ["为什么 MEV 机器人看不到我的仓位？", "75% 最高 LTV 是如何执行的？", "安全情况如何？"]
          : ["Why can't MEV bots see my position?", "How is the 75% Max LTV enforced?", "How secure is OffBook?"],
      };

    case "privacy":
      return {
        skillTag: zh ? "隐私与 MEV 防护技能" : "Privacy & MEV Shield Skill",
        answer: zh
          ? "在透明借贷协议中，每个仓位的规模和清算价格都公开可见，MEV 机器人和巨鲸追踪者会据此猎杀清算。OffBook 把抵押品和债务存为 32 字节的不透明密文句柄；区块浏览器、索引器和机器人只能看到这些句柄，看不到任何数值、LTV 或清算距离。只有仓位所有者签名 EIP-712 许可后，Zama 才会将数据重新加密给该用户，在浏览器内存中解密。每个句柄只授权给金库和所有者，第二个钱包通过 Zama Relayer 解密会被密码学拒绝——这一点已通过实时双钱包对抗测试验证。/app 的「双视角面板」并排展示“你看到的”与“机器人看到的”。"
          : "On transparent lending protocols every position's size and liquidation price are public, so MEV bots and whale trackers hunt liquidations. OffBook stores collateral and debt as opaque 32-byte ciphertext handles; block explorers, indexers and bots see only those handles — no amounts, no LTV, no distance to liquidation. Only after the position owner signs an EIP-712 permit does Zama re-encrypt the data to that user, who decrypts it in browser memory. Each handle is granted only to the vault and its owner, so a second wallet asking the Zama Relayer to decrypt is cryptographically refused — verified by a live 2-wallet adversarial test. The Split Dashboard in /app shows \"What You See\" vs \"What Bots See\" side by side.",
        actions: [A.app(lang), A.docs(lang), A.security(lang)],
        followUps: zh
          ? ["盲化清算是如何工作的？", "后端数据库里存了什么？", "安全情况如何？"]
          : ["How does Blind Liquidation work?", "How is the backend API architected?", "How secure is OffBook?"],
      };

    case "repay":
      return {
        skillTag: zh ? "还款与提取技能" : "Repay & Withdraw Skill",
        answer: zh
          ? "还款使用 FHE.min 将实际还款额限制在当前加密债务以内，因此即使你输入了更大的金额，也不会发生无声的多还。提取同样是无分支且安全的：只有在提取后加密 LTV 仍 ≤ " + t.maxLtvPct + "% 时才会释放抵押品，否则 FHE.select 释放加密的 0，且交易不会回滚泄露信息。"
          : "Repayment uses FHE.min to cap the actual amount repaid at your current encrypted debt, so even if you enter more you never silently over-repay. Withdrawals are branchless and safe too: collateral is released only if your encrypted LTV stays ≤ " + t.maxLtvPct + "% afterwards; otherwise FHE.select releases an encrypted 0, and the transaction does not revert in a way that leaks information.",
        steps: zh
          ? [
              "打开 /app 的「还款与提取」标签。",
              "还款：确保已授权金库为 cUSDCMock 的操作员，然后输入还款金额并确认。",
              "实际扣除额 = min(输入金额, 当前债务)，多余部分不会被转走。",
              "提取：输入要取回的 cWBNB 数量。",
              "若提取后 LTV ≤ 75%，抵押品回到你的钱包；否则本次提取为加密 0。",
              "签名 EIP-712 许可，在本地确认新的私密余额。",
            ]
          : [
              "Open the Repay & Withdraw tab in /app.",
              "Repay: make sure the vault is an approved operator on cUSDCMock, then enter the repay amount and confirm.",
              "The actual amount taken = min(entered amount, current debt); any excess is never pulled.",
              "Withdraw: enter how much cWBNB you want back.",
              "If LTV stays ≤ 75% afterwards, the collateral returns to your wallet; otherwise the withdrawal is an encrypted 0.",
              "Sign the EIP-712 permit to confirm your new private balances locally.",
            ],
        actions: [A.app(lang), A.docs(lang)],
        followUps: zh
          ? ["75% 最高 LTV 是如何执行的？", "交易失败或卡住怎么办？", "盲化清算是如何工作的？"]
          : ["How is the 75% Max LTV enforced?", "My transaction failed or is stuck — what now?", "How does Blind Liquidation work?"],
      };

    case "stats": {
      const b = t.breakdown;
      const breakdownText = b
        ? zh
          ? "明细：存入 " + b.deposits + "、借款 " + b.borrows + "、还款 " + b.repays + "、提取 " + b.withdrawals + "、清算检查 " + b.liquidationChecks + "（健康 " + b.healthyChecks + "、已清算 " + b.liquidations + "）。"
          : "Breakdown: " + b.deposits + " deposits, " + b.borrows + " borrows, " + b.repays + " repays, " + b.withdrawals + " withdrawals, " + b.liquidationChecks + " liquidation checks (" + b.healthyChecks + " healthy, " + b.liquidations + " liquidated)."
        : "";
      const block = t.lastIndexedBlock ? (zh ? "已同步至区块 #" + t.lastIndexedBlock + "，" : "synced to block #" + t.lastIndexedBlock + ", ") : "";
      return {
        skillTag: zh ? "实时数据技能" : "Live Telemetry Skill",
        answer: zh
          ? "实时协议数据 " + liveNote + "：BNB/USD 价格 " + price + "（来自 TestnetDemoOracle），Neon Postgres 已索引 " + ops + " 笔加密操作，独立金库钱包 " + t.uniqueBorrowers + " 个，" + block + lagText(t, lang) + "。明文泄露量：" + t.plaintextLeakedBytes + " 字节——Postgres 和 Redis 从不存储明文抵押品、债务或 LTV。" + breakdownText
          : "Live protocol telemetry " + liveNote + ": BNB/USD price " + price + " (from TestnetDemoOracle), " + ops + " encrypted operations indexed in Neon Postgres, " + t.uniqueBorrowers + " unique vault wallets, " + block + lagText(t, lang) + ". Plaintext leaked: " + t.plaintextLeakedBytes + " bytes — Postgres and Redis never store plaintext collateral, debt, or LTV. " + breakdownText,
        actions: [A.analytics(lang), { label: "GET /api/stats", href: "/api/stats", external: true }, { label: "GET /api/health", href: "/api/health", external: true }],
        followUps: zh
          ? ["后端 API 是如何架构的？", "合约地址是什么？", "为什么 MEV 机器人看不到我的仓位？"]
          : ["How is the backend API architected?", "What are the contract addresses?", "Why can't MEV bots see my position?"],
      };
    }

    case "contracts":
      return {
        skillTag: zh ? "合约目录技能" : "Contract Directory Skill",
        answer: zh
          ? "以下是 OffBook 在 BNB Smart Chain 测试网（链 ID 97）上的实时合约，以及 Zama FHEVM 在该网络上的基础设施合约。点击任意地址即可复制，或在 /security 页面跳转 BscScan 验证。"
          : "These are OffBook's live contracts on BNB Smart Chain Testnet (chain ID 97), plus the Zama FHEVM infrastructure contracts on that network. Click any address to copy it, or verify on BscScan from the /security page.",
        contracts: CONTRACT_LIST(lang),
        actions: [A.vaultScan(lang), A.security(lang)],
        followUps: zh
          ? ["安全情况如何？", "当前实时数据是多少？", "如何一步步完成借款？"]
          : ["How secure is OffBook?", "What are the live protocol stats?", "How do I borrow step by step?"],
      };

    case "security":
      return {
        skillTag: zh ? "安全与审计技能" : "Security & Audit Skill",
        answer: zh
          ? "OffBook 的安全建立在五项链上不变量之上，并有自动化测试与实时测试网交易佐证：33/33 项 Hardhat FHEVM 测试通过，覆盖 74.9% / 75.0% / 75.1% 借款边界、80.0% 清算阈值、第二钱包 ACL 拒绝、KMS 证明校验和待处理检查锁。实时双钱包对抗测试证明：非所有者钱包无法解密他人句柄。"
          : "OffBook's security rests on five onchain invariants, backed by automated tests and live testnet transactions: 33/33 Hardhat FHEVM tests pass, covering the 74.9% / 75.0% / 75.1% borrow boundaries, the 80.0% liquidation threshold, second-wallet ACL refusal, KMS proof validation, and pending-check lock enforcement. A live 2-wallet adversarial test proves a non-owner wallet cannot decrypt someone else's handles.",
        steps: zh
          ? [
              "无分支 FHE.select：不安全的借款和提取不会因密文比较而回滚，杜绝回滚侧信道。",
              "严格的借款人 + 金库 ACL：更新后的句柄只授权给 OffBookVault 和所有者。",
              "KMS 门限证明与防重放/重入锁：单调递增的 requestId 与 pendingLiquidationCheck 锁。",
              "无溢出的 euint128 交叉相乘数学，避免除零和精度截断。",
              "隔离的测试网演示预言机：价格控制位于 IPriceOracle 接口之后，主网可直接替换为 Chainlink/Pyth。",
            ]
          : [
              "Branchless FHE.select: unsafe borrows and withdrawals never revert on ciphertext comparisons, removing the revert side-channel.",
              "Strict borrower + vault ACLs: updated handles grant access only to OffBookVault and the owner.",
              "KMS threshold proof with replay/reentrancy lock: a monotonic requestId plus the pendingLiquidationCheck lock.",
              "Overflow-free euint128 cross-multiplied math, avoiding division-by-zero and precision truncation.",
              "Isolated testnet demo oracle: price controls sit behind the IPriceOracle interface, so Chainlink/Pyth can replace it for mainnet.",
            ],
        actions: [A.security(lang), A.github(lang)],
        followUps: zh
          ? ["为什么 MEV 机器人看不到我的仓位？", "合约地址是什么？", "主网路线图是什么？"]
          : ["Why can't MEV bots see my position?", "What are the contract addresses?", "What is the mainnet roadmap?"],
      };

    case "markets":
      return {
        skillTag: zh ? "市场与路线图技能" : "Markets & Roadmap Skill",
        answer: zh
          ? "目前在 BSC 测试网上线的市场是 cWBNB / cUSDCMock，最高 LTV " + t.maxLtvPct + "%，盲化清算线 " + t.liqLtvPct + "%。/markets 页面展示了主网路线图市场：cBTCB / cUSDC、cETH / cUSDC、cslisBNB / cUSDC（最高 LTV 70%）以及 cWBNB / cUSDT，并配有风险规划器，可在 0% 到 -40% 的 BNB 价格冲击下绘制健康因子曲线（HF = 1.00 触发盲化清算）。主网计划还包括用 Chainlink/Pyth 适配器替换演示预言机、时间锁多签治理、部分加密清算与守护者激励，以及正式安全审计。"
          : "The live market on BSC Testnet today is cWBNB / cUSDCMock, with " + t.maxLtvPct + "% Max LTV and an " + t.liqLtvPct + "% Blind Liquidation line. The /markets page previews roadmap markets: cBTCB / cUSDC, cETH / cUSDC, cslisBNB / cUSDC (70% Max LTV) and cWBNB / cUSDT, plus a Risk Planner that charts the Health Factor curve across 0% to -40% BNB price shocks (HF = 1.00 triggers blind liquidation). The mainnet plan also swaps the demo oracle for a Chainlink/Pyth adapter, adds timelocked multisig governance, partial encrypted liquidations with keeper incentives, and a formal security audit.",
        actions: [A.markets(lang), A.docs(lang)],
        followUps: zh
          ? ["盲化清算是如何工作的？", "谁开发了 OffBook？", "当前实时数据是多少？"]
          : ["How does Blind Liquidation work?", "Who built OffBook?", "What are the live protocol stats?"],
      };

    case "backend":
      return {
        skillTag: zh ? "后端与 API 技能" : "Backend & API Skill",
        answer: zh
          ? "OffBook 的后端是 Next.js 服务端路由，将 BSC 测试网事件索引到 Neon Postgres，并使用 Upstash Redis（不可用时回退到内存）做滑动窗口限流与缓存。读取链上数据通过 /api/rpc 在 4 个 BSC 测试网节点间故障切换。后端只保存事件元数据和密文句柄，从不保存明文金额。"
          : "OffBook's backend is a set of Next.js server routes that index BSC Testnet events into Neon Postgres, with Upstash Redis (in-memory fallback) for sliding-window rate limits and caching. Onchain reads go through /api/rpc, which fails over across 4 BSC Testnet nodes. The backend stores only event metadata and ciphertext handles — never plaintext amounts.",
        steps: [
          "GET /api/stats — " + (zh ? "Neon Postgres 聚合的协议数据（缓存 15 秒）。" : "aggregated protocol telemetry from Neon Postgres (cached 15s)."),
          "GET /api/activity — " + (zh ? "可筛选、分页的加密事件流。" : "filterable, paginated encrypted event feed."),
          "GET /api/health — " + (zh ? "RPC、Zama Relayer、Neon Postgres、Redis 四支柱健康状态。" : "4-pillar health: RPC, Zama Relayer, Neon Postgres, Redis."),
          "POST /api/rpc — " + (zh ? "Zod 校验的只读 JSON-RPC 故障切换代理。" : "Zod-validated read-only JSON-RPC failover proxy."),
          "GET /api/stream — " + (zh ? "实时事件推送流。" : "live event stream."),
          "GET /api/keeper — " + (zh ? "盲化清算守护者监控。" : "Blind Liquidation keeper monitor."),
          "POST /api/indexer/sync — " + (zh ? "限流且带锁的增量索引同步。" : "rate-limited, lock-guarded incremental indexer sync."),
          "GET /api/borrower/[address] — " + (zh ? "某个借款人的公开事件历史（仅句柄）。" : "public event history for one borrower (handles only)."),
          "POST /api/assistant — " + (zh ? "本技能助手的问答接口。" : "this Skill Agent's Q&A endpoint."),
        ],
        actions: [A.docs(lang), A.analytics(lang), { label: "GET /api/health", href: "/api/health", external: true }],
        followUps: zh
          ? ["当前实时数据是多少？", "为什么 MEV 机器人看不到我的仓位？", "合约地址是什么？"]
          : ["What are the live protocol stats?", "Why can't MEV bots see my position?", "What are the contract addresses?"],
      };

    case "builder":
      return {
        skillTag: zh ? "开发者与黑客松技能" : "Builder & Hackathon Skill",
        answer: zh
          ? "OffBook 由 Daniel Ocheli（GitHub：demir-sama）为 BNB Chain Privacy Hackathon 的 Zama「Confidential Onchain Finance」赛道打造。项目完全开源，合约、前端、后端与测试都在 GitHub 仓库中。"
          : "OffBook was built by Daniel Ocheli (GitHub: demir-sama) for the BNB Chain Privacy Hackathon, Zama \"Confidential Onchain Finance\" track. The project is fully open source — contracts, frontend, backend and tests are all in the GitHub repository.",
        actions: [A.github(lang), A.about(lang), A.app(lang)],
        followUps: zh
          ? ["如何一步步完成借款？", "安全情况如何？", "后端 API 是如何架构的？"]
          : ["How do I borrow step by step?", "How secure is OffBook?", "How is the backend API architected?"],
      };

    case "troubleshoot":
      return {
        skillTag: zh ? "故障排查技能" : "Troubleshooting Skill",
        answer: zh
          ? "大多数问题来自网络、Gas、操作员授权或解密签名。按下面的清单逐项检查即可解决。"
          : "Most issues come down to network, gas, operator approval, or the decryption signature. Work through this checklist to fix them.",
        steps: zh
          ? [
              "网络不对：确认钱包在 BNB Smart Chain 测试网（链 ID 97），点击「切换到 97」。",
              "Gas 不足：钱包 tBNB 为 0 时无法发送交易，请到 BNB Chain 测试网水龙头领取。",
              "存入或还款没有变化：先在水龙头栏授权金库为 cWBNB / cUSDCMock 的操作员（setOperator），否则金库只能转入加密 0。",
              "-32005 或 429：RPC 限流，等待几秒重试，/api/rpc 会自动切换节点。",
              "Gas 估算异常：FHE 交易消耗更多 Gas，请在钱包中保留默认 Gas 上限，不要手动调低。",
              "看不到余额：在双视角面板点击解密并在钱包中签署 EIP-712 许可；拒绝签名则无法解密。",
              "借款后债务没增加：请求可能超过 75% LTV，被无分支地处理为加密 0——解密后查看实际结果。",
              "操作一直待处理：可能有待结算的清算检查锁定了仓位，等待 settleLiquidation 完成。",
            ]
          : [
              "Wrong network: make sure the wallet is on BNB Smart Chain Testnet (chain ID 97); tap \"Switch to 97\".",
              "No gas: if your wallet has 0 tBNB it cannot send transactions — use the BNB Chain testnet faucet.",
              "Deposit or repay changes nothing: first approve the vault as operator on cWBNB / cUSDCMock (setOperator) in the faucet bar, otherwise the vault pulls an encrypted zero.",
              "-32005 or 429: RPC rate limit — wait a few seconds and retry; /api/rpc fails over between nodes automatically.",
              "Odd gas estimates: FHE transactions use more gas, so keep the wallet's default gas limit and do not lower it manually.",
              "Balances not visible: in the Split Dashboard click decrypt and sign the EIP-712 permit in your wallet; rejecting the signature prevents decryption.",
              "Debt didn't increase after borrowing: the request may have exceeded 75% LTV and was branchlessly turned into an encrypted 0 — decrypt to see the real result.",
              "Actions stuck pending: a pending liquidation check may lock the position until settleLiquidation completes.",
            ],
        actions: [A.app(lang), A.faucet(lang), A.metamask(lang)],
        followUps: zh
          ? ["如何在 MetaMask 手机端连接？", "如何还款和提取？", "如何一步步完成借款？"]
          : ["How do I connect MetaMask Mobile?", "How do repay and withdraw work?", "How do I borrow step by step?"],
      };

    case "fallback":
    default:
      return {
        skillTag: zh ? "引导助手技能" : "Guided Assistant Skill",
        answer: zh
          ? "我是 OffBook 技能助手。OffBook 是 BNB Chain 上的自托管机密借贷协议：抵押品、债务、LTV 和清算价格都通过 Zama FHE 以密文保存在链上，最高借款 LTV 为 " + t.maxLtvPct + "%，盲化清算线为 " + t.liqLtvPct + "%，清算只公开一个 true/false。当前 BNB 价格 " + price + "，已索引 " + ops + " 笔加密操作 " + liveNote + "。你可以问我使用步骤、钱包连接、合约地址、隐私原理、实时数据或故障排查。"
          : "I'm the OffBook Skill Agent. OffBook is self-custodial confidential borrowing on BNB Chain: collateral, debt, LTV and liquidation price stay encrypted onchain with Zama FHE, with a " + t.maxLtvPct + "% Max LTV and an " + t.liqLtvPct + "% Blind Liquidation line that reveals only a single true/false. BNB is currently " + price + " and " + ops + " encrypted operations are indexed " + liveNote + ". Ask me about the usage steps, wallet setup, contract addresses, how privacy works, live stats, or troubleshooting.",
        actions: [A.app(lang), A.analytics(lang), A.docs(lang)],
        followUps: zh
          ? ["如何一步步使用 OffBook？", "盲化清算是如何工作的？", "合约地址是什么？"]
          : ["How do I use OffBook step by step?", "How does Blind Liquidation work?", "What are the contract addresses?"],
      };
  }
}

const SECONDARY_HINT: Record<AssistantLang, string> = { en: "Related: ", zh: "相关内容：" };

export function answerQuestion(input: {
  message: string;
  lang?: AssistantLang;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  telemetry?: LiveTelemetry;
}): AssistantReply {
  const lang: AssistantLang = input.lang === "zh" ? "zh" : "en";
  const t = input.telemetry ?? FALLBACK_TELEMETRY;
  const { primary, secondary } = detectIntent(input.message ?? "", input.history);
  const draft = render(primary, lang, t);

  let answer = draft.answer;
  const followUps = [...draft.followUps];
  if (secondary && secondary !== "fallback" && primary !== "fallback") {
    const sec = render(secondary, lang, t);
    const label = sec.skillTag.replace(/ Skill$/, "").replace(/技能$/, "").trim();
    answer +=
      " " +
      SECONDARY_HINT[lang] +
      (lang === "zh"
        ? "你的问题也涉及「" + label + "」，可点击下方相关问题继续了解。"
        : "your question also touches " + label + " — tap a related question below to go deeper.");
    const secPrompt = sec.followUps[0];
    if (secPrompt && !followUps.includes(secPrompt)) followUps[2] = secPrompt;
  }

  return {
    ...draft,
    answer,
    followUps: followUps.slice(0, 3),
    liveSnapshot: {
      bnbPriceUsd: t.bnbPriceUsd,
      encryptedOps: t.encryptedOps,
      chainId: 97,
      maxLtvPct: 75,
      liqLtvPct: 80,
    },
    intent: primary,
    engine: "skill-agent",
  };
}

/** Compact knowledge base used to ground the optional LLM enrichment. */
export function knowledgeBase(t: LiveTelemetry): string {
  return [
    "OffBook: self-custodial confidential borrowing on BNB Smart Chain Testnet (chain ID 97) using Zama FHEVM and ERC-7984 tokens.",
    "Live: BNB/USD " + fmtUsd(t.bnbPriceUsd) + ", " + t.encryptedOps + " encrypted ops indexed in Neon Postgres, plaintext leaked " + t.plaintextLeakedBytes + " bytes.",
    "Max LTV 75% (branchless FHE.select, unsafe borrows become encrypted 0, no revert). Blind liquidation at 80%: checkLiquidation marks ebool publicly decryptable, Zama KMS reveals only true/false, settleLiquidation verifies FHE.checkSignatures.",
    "Repay caps at debt via FHE.min; withdraw only if LTV stays <= 75%.",
    "Flow: connect wallet -> get tBNB -> faucetMint 10 cWBNB -> setOperator vault on cWBNB & cUSDCMock -> deposit & borrow <=75% -> EIP-712 decrypt -> repay/withdraw.",
    "MetaMask Mobile deep link: https://metamask.app.link/dapp/offbook-eight.vercel.app/app. -32005 = transient RPC rate limit.",
    "Contracts: OffBookVault " + CONTRACTS.vault + ", CWBNB " + CONTRACTS.cwbnb + ", TestnetDemoOracle " + CONTRACTS.oracle + ", cUSDCMock " + CONTRACTS.cUSDCMock + ", USDCMock " + CONTRACTS.usdcMock + ", Zama ACL " + CONTRACTS.zamaAcl + ", Zama KMS " + CONTRACTS.zamaKms + ".",
    "Security: 33/33 FHEVM tests, 2-wallet adversarial ACL refusal. Built by Daniel Ocheli (demir-sama) for BNB Chain Privacy Hackathon, Zama Confidential Onchain Finance track. GitHub https://github.com/demir-sama/offbook.",
    "API routes: /api/stats, /api/activity, /api/health, /api/rpc, /api/stream, /api/keeper, /api/indexer/sync, /api/borrower/[address], /api/assistant.",
  ].join("\n");
}
