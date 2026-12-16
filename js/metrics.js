/* GroundUpGrowth: plain-language definitions for every metric.
   One source of truth for the info icons and the Methodology page. */
(function (G) {
  "use strict";

  var M = {
    /* Inputs */
    marketing: {
      label: "Monthly marketing budget",
      plain: "What you spend on marketing each month to find new customers.",
      formula: "Entered directly.",
      why: "This is the only lever that buys new leads. It is counted once, as a marketing expense, and is also the basis for CAC."
    },
    cpl: {
      label: "Cost per lead",
      plain: "The average amount you pay to get one person to show interest, such as a sign-up or an enquiry.",
      formula: "Marketing spend \u00f7 leads generated.",
      why: "A lower cost per lead means the same budget reaches more people. Compare it across channels to see where budget works hardest."
    },
    conv: {
      label: "Lead-to-paid conversion rate",
      plain: "The share of leads who become paying customers.",
      formula: "New paying customers \u00f7 leads.",
      why: "Conversion is often cheaper to improve than lead volume. Better onboarding, offers and follow-up lower CAC without raising the budget."
    },
    price: {
      label: "Monthly subscription price",
      plain: "What one paying customer is billed each month.",
      formula: "Entered directly.",
      why: "Price shapes revenue, gross profit per customer and payback time all at once."
    },
    churn: {
      label: "Monthly customer churn",
      plain: "The share of your paying customers who cancel in a month.",
      formula: "Customers lost \u00f7 customers at the start of the month.",
      why: "Churn caps how long customers stay: 5% monthly churn means customers last about 20 months on average. Small improvements compound into large gains in lifetime value."
    },
    gm: {
      label: "Gross margin",
      plain: "The share of revenue left after the direct costs of delivering your product (cost of goods sold).",
      formula: "(Revenue \u2212 cost of goods sold) \u00f7 revenue.",
      why: "Gross margin decides how much of each sale is available to pay for marketing, salaries and profit."
    },
    customers: {
      label: "Existing paying customers",
      plain: "Customers who are paying you at the start of the month.",
      formula: "Entered directly.",
      why: "Your starting base drives current revenue, and churn is applied to it."
    },
    fixed: {
      label: "Monthly fixed operating costs",
      plain: "Costs that stay about the same however many customers you have, such as salaries, software and rent.",
      formula: "Entered directly.",
      why: "Fixed costs set the bar you must clear before the business makes a profit."
    },
    other: {
      label: "Other operating expenses",
      plain: "Operating costs that are not already inside gross margin or fixed costs, such as one-off tools or contractors.",
      formula: "Entered directly.",
      why: "Kept separate so nothing is counted twice. Leave it at zero if your fixed costs already cover everything."
    },

    /* Acquisition and customers */
    leads: {
      label: "Leads generated",
      plain: "How many interested people your marketing budget is expected to bring in this month.",
      formula: "Marketing budget \u00f7 cost per lead.",
      why: "Leads are the top of the funnel. Too few leads limits growth however well you convert."
    },
    newCust: {
      label: "New customer acquisitions",
      plain: "The number of new paying customers expected this month.",
      formula: "Leads \u00d7 conversion rate.",
      why: "This is your growth engine. Compare it with customers lost to see whether you are growing or only replacing people who leave."
    },
    lost: {
      label: "Customers lost to churn",
      plain: "How many existing customers are expected to cancel this month.",
      formula: "Customers at the start of the month \u00d7 monthly churn.",
      why: "Every customer lost has to be replaced before the business grows. Customers who join this month are not counted as churning in the same month."
    },
    netGrowth: {
      label: "Net customer growth",
      plain: "The change in your customer count over the month.",
      formula: "New customers \u2212 customers lost.",
      why: "Positive means the base is growing. Negative means acquisition is not keeping up with churn."
    },
    cac: {
      label: "Customer acquisition cost (CAC)",
      plain: "What it costs, on average, to win one new paying customer.",
      formula: "Marketing budget \u00f7 new paying customers (the same as cost per lead \u00f7 conversion rate).",
      why: "If CAC is higher than what a customer returns over their lifetime, growth burns cash. This model counts marketing spend only; add sales salaries to the budget if you want a fully loaded CAC."
    },
    lifespan: {
      label: "Estimated customer lifespan",
      plain: "How many months the average customer stays before cancelling.",
      formula: "1 \u00f7 monthly churn.",
      why: "Lifespan is the multiplier in lifetime value. It assumes churn stays constant, which is a simplification."
    },
    ltv: {
      label: "Customer lifetime value (LTV)",
      plain: "The total gross profit you can expect from an average customer before they leave.",
      formula: "Monthly price \u00d7 gross margin \u00f7 monthly churn.",
      why: "LTV is the ceiling on what you can afford to spend to win a customer. It uses gross profit rather than revenue, so delivery costs are already taken out."
    },
    ltvCac: {
      label: "LTV-to-CAC ratio",
      plain: "How many dollars of lifetime gross profit each marketing dollar is expected to bring back.",
      formula: "LTV \u00f7 CAC.",
      why: "A common rule of thumb treats 3\u00d7 or more as healthy and below 1\u00d7 as losing money on every customer. Use it as a starting point, not a verdict: it ignores how long payback takes and how much cash you have."
    },
    payback: {
      label: "CAC payback period",
      plain: "How many months a new customer takes to repay what it cost to win them.",
      formula: "CAC \u00f7 (monthly price \u00d7 gross margin).",
      why: "Shorter payback returns cash faster so you can reinvest sooner. Many subscription businesses look for under 12 months, though the right number depends on your funding."
    },

    /* Financials */
    mrrNow: {
      label: "Current monthly recurring revenue",
      plain: "What your existing customers pay you each month, before this month\u2019s joiners and leavers.",
      formula: "Existing customers \u00d7 monthly price.",
      why: "This is the revenue base the business runs on today."
    },
    mrrProj: {
      label: "Projected month-end recurring revenue",
      plain: "The monthly revenue you will be billing at the end of this month, once new customers join and churned ones leave.",
      formula: "(Existing + new \u2212 lost customers) \u00d7 monthly price.",
      why: "This is a run-rate at month end. It is not the cash collected during the month, which sits between the current and projected figures."
    },
    earned: {
      label: "Estimated revenue earned during the month",
      plain: "A rough estimate of revenue billed during the month, assuming customers join and leave evenly through it.",
      formula: "Monthly price \u00d7 average of starting and ending customers.",
      why: "Use this when you need the revenue a month will actually produce. The run-rate figures above show where you start and end."
    },
    cogs: {
      label: "Cost of goods sold (COGS)",
      plain: "The direct costs of delivering your product to customers.",
      formula: "Revenue \u00d7 (1 \u2212 gross margin).",
      why: "COGS rises and falls with customers, so it is the first cost taken out of revenue."
    },
    grossProfit: {
      label: "Gross profit",
      plain: "Revenue left after the direct costs of delivery.",
      formula: "Revenue \u00d7 gross margin.",
      why: "Gross profit is what pays for marketing, fixed costs and everything else."
    },
    marketingCost: {
      label: "Marketing expenses",
      plain: "Your monthly marketing spend, deducted once.",
      formula: "Equal to the monthly marketing budget.",
      why: "Marketing is an operating expense, not part of COGS, so it never appears twice in the profit calculation."
    },
    fixedCost: {
      label: "Fixed operating costs",
      plain: "Costs that do not change with customer numbers.",
      formula: "Entered directly.",
      why: "They stay the same in a good month and a bad one, which is why profit swings with volume."
    },
    otherCost: {
      label: "Other operating expenses",
      plain: "Operating costs not already counted in COGS or fixed costs.",
      formula: "Entered directly.",
      why: "Kept separate to avoid double counting."
    },
    opProfit: {
      label: "Estimated operating profit",
      plain: "What is left each month after every operating cost.",
      formula: "Gross profit \u2212 marketing \u2212 fixed costs \u2212 other operating expenses.",
      why: "This is the bottom line before tax, interest and one-off items."
    },
    opMargin: {
      label: "Operating profit margin",
      plain: "How many cents of each revenue dollar become operating profit.",
      formula: "Operating profit \u00f7 revenue.",
      why: "Margin lets you compare efficiency as the business grows, where profit in dollars alone cannot."
    },
    breakEven: {
      label: "Break-even customer count",
      plain: "How many paying customers you need for gross profit to cover marketing, fixed and other costs.",
      formula: "(Marketing + fixed + other costs) \u00f7 (monthly price \u00d7 gross margin), rounded up.",
      why: "It shows how far you are from covering your costs. It assumes marketing spend stays at today\u2019s level."
    }
  };

  /* Display order for the Methodology page. */
  var GROUPS = [
    { title: "Inputs you control", keys: ["marketing", "cpl", "conv", "price", "churn", "gm", "customers", "fixed", "other"] },
    { title: "Acquisition and customer economics", keys: ["leads", "newCust", "lost", "netGrowth", "cac", "lifespan", "ltv", "ltvCac", "payback"] },
    { title: "Financial performance", keys: ["mrrNow", "mrrProj", "earned", "cogs", "grossProfit", "marketingCost", "fixedCost", "otherCost", "opProfit", "opMargin", "breakEven"] }
  ];

  M.GROUPS = GROUPS;
  G.metrics = M;
})(window.GUG = window.GUG || {});
