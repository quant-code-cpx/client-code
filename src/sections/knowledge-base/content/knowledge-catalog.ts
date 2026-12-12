import { knowledgeMajorMetadataByCode } from './knowledge-major-metadata';

import type { KnowledgeMajor, KnowledgeTopic } from '../types';

export type KnowledgeMajorEntry = Omit<KnowledgeMajor, 'topics'> & {
  publishedTopicCount: number;
  loadTopics: () => Promise<readonly KnowledgeTopic[]>;
};

export const knowledgeMajors: readonly KnowledgeMajorEntry[] = [
  {
    ...knowledgeMajorMetadataByCode['01'],
    summary: '先建立收入、支出、资产、负债与风险边界，再讨论任何投资产品或交易机会。',
    plannedTopicCount: 12,
    publishedTopicCount: 12,
    loadTopics: () => import('./personal-finance/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['02'],
    summary: '用数字、公式和概率建立可核对的风险收益语言，再进入复利、杠杆、相关性与优化。',
    plannedTopicCount: 12,
    publishedTopicCount: 12,
    loadTopics: () => import('./math-risk-return/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['03'],
    summary: '从经济部门和账户关系出发，理解资源配置、价格、激励、制度、分配、创新与策略互动。',
    plannedTopicCount: 11,
    publishedTopicCount: 11,
    loadTopics: () => import('./economics-social-system/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['04'],
    summary: '从货币与信用的资产负债关系出发，理解银行、中央银行、支付结算、金融机构与监管安全网。',
    plannedTopicCount: 10,
    publishedTopicCount: 10,
    loadTopics: () =>
      import('./money-credit-financial-system/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['05'],
    summary:
      '从国民经济核算出发，理解增长、就业、通胀、周期、财政货币政策、国际收支及宏观数据与资产价格的联系。',
    plannedTopicCount: 11,
    publishedTopicCount: 11,
    loadTopics: () => import('./macroeconomics-policy-data/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['06'],
    summary:
      '沿货币、银行、公司与资本市场的制度演进，理解技术革命、通胀通缩、金融危机、泡沫与历史类比的适用边界。',
    plannedTopicCount: 9,
    publishedTopicCount: 9,
    loadTopics: () =>
      import('./financial-history-market-cycles/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['07'],
    summary:
      '从资产权利、收益和风险来源出发，理解发行交易、市场场所、参与者、基础设施及跨资产比较与产品文件阅读。',
    plannedTopicCount: 9,
    publishedTopicCount: 9,
    loadTopics: () =>
      import('./financial-assets-capital-markets/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['08'],
    summary:
      '从公司法人、股本与股东权利出发，理解发行上市、股票价值与收益、公司行动、信息披露、投资者保护及常见认知陷阱。',
    plannedTopicCount: 10,
    publishedTopicCount: 10,
    loadTopics: () =>
      import('./stocks-listed-companies-shareholder-system/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['09'],
    summary:
      '从集合投资的法律与运作结构出发，理解基金分类、指数编制、ETF 与其他上市基金机制，以及选择、费用和长期持有方法。',
    plannedTopicCount: 9,
    publishedTopicCount: 9,
    loadTopics: () =>
      import('./funds-index-passive-investing/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['10'],
    summary:
      '从债券合同现金流出发，理解价格与收益率、利率和信用风险、主要券种、交易市场、组合管理与债券基金的特殊风险。',
    plannedTopicCount: 9,
    publishedTopicCount: 9,
    loadTopics: () => import('./bonds-fixed-income/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['11'],
    summary:
      '从产权、供需、现金流和市场结构出发，理解房地产、基础设施、商品、贵金属、外汇、私募与其他另类资产的收益来源和特殊风险。',
    plannedTopicCount: 9,
    publishedTopicCount: 9,
    loadTopics: () => import('./commodities-alternatives/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['12'],
    summary:
      '从监管、交易所和登记结算基础设施出发，逐步掌握 A 股账户、交易时段、申报成交、交收、价格机制、公司行动及交易监管。',
    plannedTopicCount: 11,
    publishedTopicCount: 11,
    loadTopics: () =>
      import('./a-share-market-system-account-practice/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['13'],
    summary:
      '比较不同法域的交易制度、订单与账户、交收税费和投资者保护，并理解跨境渠道、汇率、托管及地缘风险。',
    plannedTopicCount: 10,
    publishedTopicCount: 10,
    loadTopics: () =>
      import('./global-markets-cross-border-investing/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['14'],
    summary:
      '从订单字段和生命周期出发，理解订单类型、订单簿、流动性、价格发现、竞价、高频行情与图表证据边界。',
    plannedTopicCount: 12,
    publishedTopicCount: 12,
    loadTopics: () =>
      import('./order-book-market-microstructure/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['15'],
    summary:
      '从杠杆和保证金出发，理解卖空、期货、期权、互换及复杂衍生品的权利义务、定价、运营和灾难场景。',
    plannedTopicCount: 12,
    publishedTopicCount: 12,
    loadTopics: () =>
      import('./leverage-shorts-futures-options-derivatives/topics').then(
        (module) => module.topics
      ),
  },
  {
    ...knowledgeMajorMetadataByCode['16'],
    summary:
      '从会计假设、复式记账和三张主表出发，理解确认计量、报表勾稽、合并披露及重点行业会计的专业边界。',
    plannedTopicCount: 14,
    publishedTopicCount: 14,
    loadTopics: () =>
      import('./accounting-financial-statements/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['17'],
    summary:
      '从可比口径、增长盈利和周转偿债出发，评估现金流与盈利质量，识别会计估计、异常科目、舞弊信号及重点行业专用指标。',
    plannedTopicCount: 12,
    publishedTopicCount: 12,
    loadTopics: () =>
      import('./financial-analysis-earnings-quality-fraud-detection/topics').then(
        (module) => module.topics
      ),
  },
  {
    ...knowledgeMajorMetadataByCode['18'],
    summary:
      '从企业融资投资循环出发，理解治理、激励、资本预算、资本结构及资本配置如何共同影响长期每股价值。',
    plannedTopicCount: 10,
    publishedTopicCount: 10,
    loadTopics: () =>
      import('./corporate-finance-governance-capital-allocation/topics').then(
        (module) => module.topics
      ),
  },
  {
    ...knowledgeMajorMetadataByCode['19'],
    summary:
      '从价格、价值与预期出发，建立一致的业务预测与现金流估值框架，并把模型结果转化为可审查的预期收益区间。',
    plannedTopicCount: 12,
    publishedTopicCount: 12,
    loadTopics: () =>
      import('./business-valuation-expected-returns/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['20'],
    summary:
      '从行业边界、规模、供需与竞争格局出发，研究产业链利润池、商业模式、周期、政策约束及重点行业的关键价值驱动。',
    plannedTopicCount: 20,
    publishedTopicCount: 20,
    loadTopics: () =>
      import('./industry-research-value-chain-analysis/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['21'],
    summary:
      '从可复核研究流程出发，拆解公司业务、客户、供应链、竞争优势和治理，并把证据、预测、催化剂与反方论证整合为可持续更新的投资论点。',
    plannedTopicCount: 12,
    publishedTopicCount: 12,
    loadTopics: () =>
      import('./company-research-investment-thesis/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['22'],
    summary:
      '从有限理性与概率判断出发，理解个体和群体偏差、市场叙事与反馈循环，并建立可校准、可复盘的决策流程。',
    plannedTopicCount: 12,
    publishedTopicCount: 12,
    loadTopics: () =>
      import('./behavioral-finance-narratives-decision-science/topics').then(
        (module) => module.topics
      ),
  },
  {
    ...knowledgeMajorMetadataByCode['23'],
    summary:
      '从数据、变量和概率语言出发，掌握分布、抽样、估计、检验、回归、重抽样、贝叶斯方法与科学推断边界。',
    plannedTopicCount: 16,
    publishedTopicCount: 16,
    loadTopics: () =>
      import('./probability-statistics-scientific-inference/topics').then(
        (module) => module.topics
      ),
  },
  {
    ...knowledgeMajorMetadataByCode['24'],
    summary:
      '从计算思维与 Python 基础出发，掌握数据结构、表格计算、SQL、文件接口、测试、版本环境、性能与安全边界。',
    plannedTopicCount: 10,
    publishedTopicCount: 10,
    loadTopics: () =>
      import('./programming-sql-reproducible-research/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['25'],
    summary:
      '从金融数据生命周期出发，理解行情、披露、公司行动、主数据、时间语义、数据版本、质量、时点正确性、管道、血缘、许可与治理。',
    plannedTopicCount: 14,
    publishedTopicCount: 14,
    loadTopics: () =>
      import('./financial-data-governance-engineering/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['26'],
    summary:
      '从时间序列结构和变量变换出发，理解平稳性、动态模型、季节滤波、波动率、多变量关系、协整、面板、状态切换、高频数据和预测评估。',
    plannedTopicCount: 14,
    publishedTopicCount: 14,
    loadTopics: () =>
      import('./time-series-financial-econometrics/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['27'],
    summary:
      '从可检验问题和因果图出发，建立实验、自然实验、事件研究、双重差分、断点、工具变量、匹配与稳健性分析框架。',
    plannedTopicCount: 10,
    publishedTopicCount: 10,
    loadTopics: () =>
      import('./empirical-research-design-causal-inference/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['28'],
    summary:
      '从跨期消费、均值方差与无套利出发，理解因子构建、各类风险溢价、行为和制度摩擦、证据等级、拥挤与基准选择。',
    plannedTopicCount: 12,
    publishedTopicCount: 12,
    loadTopics: () =>
      import('./asset-pricing-factors-risk-premia/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['29'],
    summary:
      '从研究闭环和可交易投资域出发，系统构建、组合和审视价值、动量、相对价值、事件、波动率、文本及做市策略。',
    plannedTopicCount: 14,
    publishedTopicCount: 14,
    loadTopics: () =>
      import('./systematic-strategy-taxonomy-signal-design/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['30'],
    summary:
      '从事前研究协议出发，以时点正确的数据、成交与成本仿真建立可复现回测，并用样本外、压力测试和失败诊断评估证据强度。',
    plannedTopicCount: 14,
    publishedTopicCount: 14,
    loadTopics: () =>
      import('./backtesting-simulation-evidence-strength/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['31'],
    summary:
      '在严格时点、样本外与治理边界下，理解机器学习、文本、图像和图网络如何形成可解释、可监控、可部署的金融模型。',
    plannedTopicCount: 13,
    publishedTopicCount: 13,
    loadTopics: () =>
      import('./financial-machine-learning-text-alternative-data/topics').then(
        (module) => module.topics
      ),
  },
  {
    ...knowledgeMajorMetadataByCode['32'],
    summary:
      '从投资政策、风险收益和分散化出发，建立可实施的资产配置、优化、再平衡、风险预算、绩效衡量与多层归因体系。',
    plannedTopicCount: 14,
    publishedTopicCount: 14,
    loadTopics: () =>
      import('./portfolio-asset-allocation-performance-attribution/topics').then(
        (module) => module.topics
      ),
  },
  {
    ...knowledgeMajorMetadataByCode['33'],
    summary:
      '从风险定义与映射出发，建立市场、信用、流动性、杠杆、操作和模型风险的度量、压力测试、限额、生存缓冲及危机治理体系。',
    plannedTopicCount: 14,
    publishedTopicCount: 14,
    loadTopics: () =>
      import('./risk-management-stress-testing-capital-survival/topics').then(
        (module) => module.topics
      ),
  },
  {
    ...knowledgeMajorMetadataByCode['34'],
    summary:
      '从投资决策到订单生命周期，建立执行基准、成本与冲击分解、算法和场所选择、大额容量及交易控制体系。',
    plannedTopicCount: 11,
    publishedTopicCount: 11,
    loadTopics: () =>
      import('./trade-execution-cost-capacity/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['35'],
    summary:
      '从研究与生产环境隔离出发，建立策略上线、交易运营、账务对账、事故响应、变更治理、绩效诊断和有序退役的完整生命周期。',
    plannedTopicCount: 15,
    publishedTopicCount: 15,
    loadTopics: () =>
      import('./research-to-production-operations-review/topics').then((module) => module.topics),
  },
  {
    ...knowledgeMajorMetadataByCode['36'],
    summary:
      '从规则层级、投资者适当性和账户资产安全出发，建立内幕交易、操纵、披露、程序化交易、职业伦理、反洗钱、税务及个人信息保护的角色化合规框架。',
    plannedTopicCount: 15,
    publishedTopicCount: 15,
    loadTopics: () =>
      import('./legal-compliance-ethics-account-security/topics').then((module) => module.topics),
  },
];

export function findKnowledgeMajor(slug: string | undefined) {
  return knowledgeMajors.find((major) => major.slug === slug);
}

export function findKnowledgeTopic(major: KnowledgeMajor, slug: string | undefined) {
  return major.topics.find((topic) => topic.slug === slug);
}
