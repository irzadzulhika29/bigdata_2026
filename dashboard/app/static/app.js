const state = {
  periods: [],
  currentPeriod: null,
  yearlySales: [],
};

const elements = {
  periodSelect: document.getElementById("period-select"),
  revenue: document.getElementById("kpi-revenue"),
  invoices: document.getElementById("kpi-invoices"),
  customers: document.getElementById("kpi-customers"),
  churn: document.getElementById("kpi-churn"),
  topSegment: document.getElementById("kpi-top-segment"),
  topProducts: document.getElementById("top-products"),
  storeRevenueChart: document.getElementById("store-revenue-chart"),
  categoryPerformanceChart: document.getElementById("category-performance-chart"),
  brandPerformance: document.getElementById("brand-performance"),
  rfmReferenceDate: document.getElementById("rfm-reference-date"),
  churnReferenceDate: document.getElementById("churn-reference-date"),
  avgChurnProbability: document.getElementById("avg-churn-probability"),
  atRiskCustomers: document.getElementById("at-risk-customers"),
  refreshTime: document.getElementById("refresh-time"),
  loadingState: document.getElementById("loading-state"),
  errorState: document.getElementById("error-state"),
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-US");
const percentFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});
const compactNumberFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function setLoading(message) {
  elements.loadingState.textContent = message;
  elements.loadingState.classList.remove("hidden");
}

function clearLoading() {
  elements.loadingState.classList.add("hidden");
}

function setError(message) {
  elements.errorState.textContent = message;
  elements.errorState.classList.remove("hidden");
}

function clearError() {
  elements.errorState.textContent = "";
  elements.errorState.classList.add("hidden");
}

async function getJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const payload = await response.json();
      detail = payload.detail || detail;
    } catch (error) {
      detail = response.statusText || detail;
    }
    throw new Error(detail);
  }
  return response.json();
}

function formatDate(value) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return value;
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatCompactNumber(value) {
  return compactNumberFormatter.format(value || 0);
}

function formatCompactCurrency(value) {
  const amount = value || 0;
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    return `$${(amount / 1_000).toFixed(1)}K`;
  }
  return currencyFormatter.format(amount);
}

function renderTopProducts(rows) {
  const maxRevenue = Math.max(...rows.map((row) => row.total_revenue || 0), 1);

  elements.topProducts.innerHTML = rows
    .map((row, index) => {
      const revenue = row.total_revenue || 0;
      const width = Math.max((revenue / maxRevenue) * 100, 8);

      return `
        <article class="product-bar-card compact">
          <div class="product-bar-header">
            <strong><span class="rank">${index + 1}</span>${row.product_name}</strong>
            <div class="product-bar-meta">
              <span>${formatCompactCurrency(revenue)}</span>
              <span>${numberFormatter.format(row.invoice_count || 0)}</span>
            </div>
          </div>
          <div class="product-bar-track">
            <div class="product-bar-fill" style="width: ${width}%"></div>
          </div>
        </article>
      `;
    })
    .join("");
}

function createYearlyComboChart(svgId, data) {
  const svg = document.getElementById(svgId);
  const width = 720;
  const height = 360;
  const padding = { top: 84, right: 26, bottom: 46, left: 50 };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  if (!data.length) {
    svg.innerHTML = "";
    return;
  }

  const revenueValues = data.map((item) => item.total_revenue || 0);
  const invoiceValues = data.map((item) => item.total_invoices || 0);
  const maxRevenue = Math.max(...revenueValues, 1);
  const minInvoices = Math.min(...invoiceValues);
  const maxInvoices = Math.max(...invoiceValues, 1);
  const usableHeight = height - padding.top - padding.bottom;
  const usableWidth = width - padding.left - padding.right;
  const step = usableWidth / data.length;
  const barWidth = Math.max(24, step * 0.54);
  const barOffset = (step - barWidth) / 2;

  const scaleBarX = (index) => padding.left + step * index + barOffset;
  const scalePointX = (index) => padding.left + step * index + step / 2;
  const scaleRevenueY = (value) => padding.top + usableHeight - (value / maxRevenue) * usableHeight;
  const scaleInvoiceY = (value) => {
    if (maxInvoices === minInvoices) return padding.top + usableHeight / 2;
    return padding.top + usableHeight - ((value - minInvoices) / (maxInvoices - minInvoices)) * usableHeight;
  };

  const path = data
    .map((item, index) => `${index === 0 ? "M" : "L"} ${scalePointX(index)} ${scaleInvoiceY(item.total_invoices || 0)}`)
    .join(" ");

  const bars = data
    .map((item, index) => {
      const barHeight = height - padding.bottom - scaleRevenueY(item.total_revenue || 0);
      const x = scaleBarX(index);
      const y = scaleRevenueY(item.total_revenue || 0);
      const labelY = Math.max(y - 16, padding.top - 8);
      return `
        <rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="10" fill="rgba(14, 106, 95, 0.75)" />
        <text x="${x + barWidth / 2}" y="${labelY}" text-anchor="middle" fill="#0e6a5f" font-size="10" font-weight="700">${formatCompactCurrency(item.total_revenue || 0)}</text>
        <text x="${x + barWidth / 2}" y="${height - 14}" text-anchor="middle" fill="#6d746d" font-size="11">${item.year}</text>
      `;
    })
    .join("");

  const points = data
    .map((item, index) => {
      const x = scalePointX(index);
      const y = scaleInvoiceY(item.total_invoices || 0);
      const textY = y - 16;
      return `
        <circle cx="${x}" cy="${y}" r="4.5" fill="#a35a2f" />
        <text x="${x}" y="${textY}" text-anchor="middle" fill="#a35a2f" font-size="9" font-weight="700">${formatCompactNumber(item.total_invoices || 0)}</text>
      `;
    })
    .join("");

  const guides = Array.from({ length: 4 }, (_, index) => {
    const ratio = index / 3;
    const y = padding.top + usableHeight * ratio;
    return `<line x1="${padding.left}" x2="${width - padding.right}" y1="${y}" y2="${y}" stroke="rgba(57,73,64,0.12)" stroke-dasharray="4 6" />`;
  }).join("");

  const legend = `
    <g transform="translate(${padding.left}, 16)">
      <rect x="0" y="0" width="14" height="14" rx="4" fill="rgba(14, 106, 95, 0.75)" />
      <text x="22" y="11" fill="#6d746d" font-size="12">Revenue</text>
      <line x1="92" y1="7" x2="118" y2="7" stroke="#a35a2f" stroke-width="3" stroke-linecap="round" />
      <circle cx="105" cy="7" r="4" fill="#a35a2f" />
      <text x="126" y="11" fill="#6d746d" font-size="12">Invoices</text>
    </g>
  `;

  svg.innerHTML = `
    ${guides}
    ${bars}
    <path d="${path}" fill="none" stroke="#a35a2f" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
    ${points}
    ${legend}
  `;
}

function createStoreRevenueDonut(stores) {
  const svg = elements.storeRevenueChart;
  const width = 420;
  const height = 260;
  const cx = 120;
  const cy = 130;
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const palette = ["#0e6a5f", "#a35a2f", "#d6a24a", "#6d746d", "#335c67", "#7d8f69"];
  const total = stores.reduce((sum, store) => sum + (store.total_revenue || 0), 0) || 1;
  let offset = 0;

  const rings = stores
    .map((store, index) => {
      const share = (store.total_revenue || 0) / total;
      const dash = share * circumference;
      const stroke = palette[index % palette.length];
      const segment = `
        <circle
          cx="${cx}"
          cy="${cy}"
          r="${radius}"
          fill="none"
          stroke="${stroke}"
          stroke-width="26"
          stroke-dasharray="${dash} ${circumference - dash}"
          stroke-dashoffset="${-offset}"
          transform="rotate(-90 ${cx} ${cy})"
        />
      `;
      offset += dash;
      return segment;
    })
    .join("");

  const legend = stores
    .map((store, index) => {
      const y = 42 + index * 32;
      const stroke = palette[index % palette.length];
      const share = ((store.total_revenue || 0) / total) * 100;
      return `
        <rect x="235" y="${y - 10}" width="12" height="12" rx="3" fill="${stroke}" />
        <text x="255" y="${y}" fill="#1f2b24" font-size="12" font-weight="700">Store ${store.store_id}</text>
        <text x="255" y="${y + 14}" fill="#6d746d" font-size="11">${formatCompactCurrency(store.total_revenue || 0)} · ${percentFormatter.format(share)}%</text>
      `;
    })
    .join("");

  svg.innerHTML = `
    <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="rgba(57,73,64,0.08)" stroke-width="26" />
    ${rings}
    <text x="${cx}" y="${cy - 6}" text-anchor="middle" font-size="22" font-family="Palatino Linotype, serif" fill="#1f2b24">${stores.length}</text>
    <text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="12" fill="#6d746d">active stores</text>
    ${legend}
  `;
}

function createSvgBarChart(svgId, data, config) {
  const svg = document.getElementById(svgId);
  const width = 520;
  const height = config.height || 280;
  const padding = { top: 16, right: 16, bottom: 40, left: 40 };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  if (!data.length) {
    svg.innerHTML = "";
    return;
  }

  const maxValue = Math.max(...data.map((item) => item[config.valueKey] || 0), 1);
  const barAreaWidth = width - padding.left - padding.right;
  const barWidth = Math.max(32, (barAreaWidth / data.length) * 0.6);
  const gap = (barAreaWidth - barWidth * data.length) / Math.max(data.length - 1, 1);

  const bars = data
    .map((item, index) => {
      const value = item[config.valueKey] || 0;
      const barHeight = ((height - padding.top - padding.bottom) * value) / maxValue;
      const x = padding.left + index * (barWidth + gap);
      const y = height - padding.bottom - barHeight;
      return `
        <rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="12" fill="${config.color}" />
        <text x="${x + barWidth / 2}" y="${height - 14}" text-anchor="middle" fill="#6d746d" font-size="11">${item[config.labelKey]}</text>
      `;
    })
    .join("");

  svg.innerHTML = bars;
}

function createRfmSegmentChart(rows) {
  const svg = document.getElementById("rfm-chart");
  const width = 520;
  const height = 280;
  const padding = { top: 24, right: 14, bottom: 54, left: 16 };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  if (!rows.length) {
    svg.innerHTML = "";
    return;
  }

  const maxValue = Math.max(...rows.map((row) => row.customer_count || 0), 1);
  const usableWidth = width - padding.left - padding.right;
  const usableHeight = height - padding.top - padding.bottom;
  const step = usableWidth / rows.length;
  const barWidth = Math.max(52, step * 0.58);
  const offset = (step - barWidth) / 2;

  const bars = rows
    .map((row, index) => {
      const value = row.customer_count || 0;
      const barHeight = (value / maxValue) * usableHeight;
      const x = padding.left + step * index + offset;
      const y = height - padding.bottom - barHeight;
      return `
        <rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="12" fill="#0e6a5f" />
        <text x="${x + barWidth / 2}" y="${Math.max(y - 8, 16)}" text-anchor="middle" fill="#0e6a5f" font-size="11" font-weight="700">${numberFormatter.format(value)}</text>
        <text x="${x + barWidth / 2}" y="${height - 30}" text-anchor="middle" fill="#1f2b24" font-size="11" font-weight="700">${row.segment}</text>
      `;
    })
    .join("");

  svg.innerHTML = bars;
}

function createDonutChart(svgId, statusCounts) {
  const svg = document.getElementById(svgId);
  const width = 280;
  const height = 280;
  const cx = width / 2;
  const cy = height / 2;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const total = statusCounts.reduce((sum, item) => sum + (item.count || 0), 0) || 1;
  const colors = {
    churn: "#a73a33",
    active: "#0e6a5f",
  };

  let offset = 0;
  const rings = statusCounts
    .map((item) => {
      const share = (item.count || 0) / total;
      const dash = share * circumference;
      const element = `
        <circle
          cx="${cx}"
          cy="${cy}"
          r="${radius}"
          fill="none"
          stroke="${colors[item.predicted_status] || "#d6a24a"}"
          stroke-width="24"
          stroke-dasharray="${dash} ${circumference - dash}"
          stroke-dashoffset="${-offset}"
          transform="rotate(-90 ${cx} ${cy})"
          stroke-linecap="butt"
        />
      `;
      offset += dash;
      return element;
    })
    .join("");

  const churnCount = statusCounts.find((item) => item.predicted_status === "churn")?.count || 0;

  svg.innerHTML = `
    <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="rgba(57,73,64,0.08)" stroke-width="24" />
    ${rings}
    <text x="${cx}" y="${cy - 8}" text-anchor="middle" font-size="36" font-family="Palatino Linotype, serif" fill="#1f2b24">${numberFormatter.format(churnCount)}</text>
    <text x="${cx}" y="${cy + 22}" text-anchor="middle" font-size="13" fill="#6d746d">predicted churn</text>
  `;
}

function createCategoryVerticalChart(rows) {
  const svg = elements.categoryPerformanceChart;
  const width = 320;
  const height = 250;
  const padding = { top: 24, right: 10, bottom: 50, left: 10 };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  if (!rows.length) {
    svg.innerHTML = "";
    return;
  }

  const maxValue = Math.max(...rows.map((row) => row.total_revenue || 0), 1);
  const usableWidth = width - padding.left - padding.right;
  const usableHeight = height - padding.top - padding.bottom;
  const step = usableWidth / rows.length;
  const barWidth = Math.max(32, step * 0.56);
  const offset = (step - barWidth) / 2;

  const bars = rows
    .map((row, index) => {
      const value = row.total_revenue || 0;
      const barHeight = (value / maxValue) * usableHeight;
      const x = padding.left + step * index + offset;
      const y = height - padding.bottom - barHeight;
      const label = String(row.category || "").slice(0, 8);
      return `
        <rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="10" fill="rgba(14, 106, 95, 0.82)" />
        <text x="${x + barWidth / 2}" y="${Math.max(y - 6, 14)}" text-anchor="middle" fill="#0e6a5f" font-size="10" font-weight="700">${formatCompactCurrency(value)}</text>
        <text x="${x + barWidth / 2}" y="${height - 28}" text-anchor="middle" fill="#6d746d" font-size="10">${label}</text>
        <text x="${x + barWidth / 2}" y="${height - 14}" text-anchor="middle" fill="#8a8f8a" font-size="9">${formatCompactNumber(row.invoice_count || 0)} inv</text>
      `;
    })
    .join("");

  svg.innerHTML = bars;
}

function renderMixPerformance(container, rows) {
  const maxRevenue = Math.max(...rows.map((row) => row.total_revenue || 0), 1);

  container.innerHTML = rows
    .map((row) => {
      const revenue = row.total_revenue || 0;
      const width = Math.max((revenue / maxRevenue) * 100, 10);

      return `
        <article class="mix-row">
          <div class="mix-row-head">
            <strong>${row.category || row.brand}</strong>
            <span>${currencyFormatter.format(revenue)} - ${numberFormatter.format(row.invoice_count || 0)} invoices</span>
          </div>
          <div class="mix-track">
            <div class="mix-fill" style="width: ${width}%"></div>
          </div>
        </article>
      `;
    })
    .join("");
}

function updateOverview(overview) {
  elements.revenue.textContent = currencyFormatter.format(overview.total_revenue || 0);
  elements.invoices.textContent = numberFormatter.format(overview.total_invoices || 0);
  elements.customers.textContent = numberFormatter.format(overview.unique_customers || 0);
  elements.churn.textContent = `${percentFormatter.format(overview.churn_rate || 0)}%`;
  if (elements.topSegment) {
    elements.topSegment.textContent = overview.top_segment ? `Top segment: ${overview.top_segment}` : "Segment data unavailable";
  }
}

function updateRfm(rfm) {
  elements.rfmReferenceDate.textContent = formatDate(rfm.reference_date);
  createRfmSegmentChart(rfm.segments);
}

function updateChurn(churn) {
  elements.churnReferenceDate.textContent = formatDate(churn.reference_date);
  createDonutChart("churn-donut", churn.status_counts);
  elements.avgChurnProbability.textContent = `${percentFormatter.format((churn.avg_churn_probability || 0) * 100)}%`;
  elements.atRiskCustomers.textContent = numberFormatter.format(churn.at_risk_customers || 0);
}

function updatePerformanceMix(performance) {
  createCategoryVerticalChart(performance.categories || []);
  renderMixPerformance(elements.brandPerformance, performance.brands || []);
}

function updateStoreRevenue(storeData) {
  createStoreRevenueDonut(storeData.stores || []);
}

async function loadStaticData() {
  state.periods = await getJson("/api/dashboard/periods");
  state.currentPeriod = state.periods[0];
  elements.periodSelect.innerHTML = state.periods
    .map((period) => `<option value="${period}">${period}</option>`)
    .join("");
  elements.periodSelect.value = state.currentPeriod;

  state.yearlySales = await getJson("/api/dashboard/sales/yearly");
  createYearlyComboChart("yearly-sales-chart", state.yearlySales);
}

async function loadPeriodData(period) {
  setLoading(`Loading period ${period}...`);
  clearError();

  try {
    const [overview, products, performance, stores, rfm, churn] = await Promise.all([
      getJson(`/api/dashboard/overview?period=${encodeURIComponent(period)}`),
      getJson(`/api/dashboard/products/top?period=${encodeURIComponent(period)}&limit=10`),
      getJson(`/api/dashboard/performance?period=${encodeURIComponent(period)}&limit=5`),
      getJson(`/api/dashboard/stores?period=${encodeURIComponent(period)}`),
      getJson(`/api/dashboard/rfm?period=${encodeURIComponent(period)}`),
      getJson(`/api/dashboard/churn?period=${encodeURIComponent(period)}`),
    ]);

    updateOverview(overview);
    renderTopProducts(products);
    updatePerformanceMix(performance);
    updateStoreRevenue(stores);
    updateRfm(rfm);
    updateChurn(churn);
    elements.refreshTime.textContent = `Refresh time: ${new Date().toLocaleString("en-US")}`;
  } catch (error) {
    setError(error.message || "Failed to load dashboard data.");
  } finally {
    clearLoading();
  }
}

elements.periodSelect.addEventListener("change", async (event) => {
  const period = event.target.value;
  state.currentPeriod = period;
  await loadPeriodData(period);
});

async function boot() {
  setLoading("Loading dashboard shell...");
  try {
    await loadStaticData();
    await loadPeriodData(state.currentPeriod);
  } catch (error) {
    clearLoading();
    setError(error.message || "Failed to initialize dashboard.");
  }
}

boot();
