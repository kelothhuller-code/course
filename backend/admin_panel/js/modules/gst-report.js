// Admin GST Tax Reports Module - Dark Admin Theme
const GstReportModule = {
    state: {
        periodType: 'all', // 'all' | 'monthly' | 'yearly' | 'fy' | 'custom'
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear(),
        fy: (() => {
            const d = new Date();
            const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
            return `${start}-${String(start + 1).slice(-2)}`;
        })(),
        startDate: '',
        endDate: '',
        status: 'all',
        search: '',
        page: 1,
        limit: 20
    },

    esc(val) {
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    getToken() {
        return localStorage.getItem('adminToken') || localStorage.getItem('token') || '';
    },

    buildQueryParams(includePagination = true) {
        const s = this.state;
        const params = new URLSearchParams();
        if (includePagination) {
            params.set('page', String(s.page));
            params.set('limit', String(s.limit));
        }
        if (s.status && s.status !== 'all') params.set('status', s.status);
        if (s.search && s.search.trim()) params.set('search', s.search.trim());

        if (s.periodType === 'monthly') {
            params.set('month', String(s.month));
            params.set('year', String(s.year));
        } else if (s.periodType === 'yearly') {
            params.set('year', String(s.year));
        } else if (s.periodType === 'fy' && s.fy) {
            params.set('fy', s.fy);
        } else if (s.periodType === 'custom') {
            if (s.startDate) params.set('startDate', s.startDate);
            if (s.endDate) params.set('endDate', s.endDate);
        }
        return params.toString();
    },

    getPeriodLabel() {
        const s = this.state;
        const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        if (s.periodType === 'monthly') return `${months[(Number(s.month) || 1) - 1] || ''} ${s.year}`;
        if (s.periodType === 'yearly') return `Year ${s.year}`;
        if (s.periodType === 'fy') return `FY ${s.fy}`;
        if (s.periodType === 'custom') {
            if (s.startDate && s.endDate) return `${s.startDate} to ${s.endDate}`;
            if (s.startDate) return `From ${s.startDate}`;
            if (s.endDate) return `Up to ${s.endDate}`;
            return 'Custom Range';
        }
        return 'All Time';
    },

    async reload() {
        const container = document.getElementById('view-container');
        if (!container) return;
        container.innerHTML = '<div class="loading">Loading GST report...</div>';
        container.innerHTML = await this.render();
    },

    setPeriodType(type) {
        this.state.periodType = type;
        this.state.page = 1;
        this.reload();
    },

    setMonth(month) {
        this.state.month = Number(month);
        this.state.page = 1;
        this.reload();
    },

    setYear(year) {
        this.state.year = Number(year);
        this.state.page = 1;
        this.reload();
    },

    setFy(fy) {
        this.state.fy = fy;
        this.state.page = 1;
        this.reload();
    },

    applyCustomDates() {
        const startEl = document.getElementById('gst-start-date');
        const endEl = document.getElementById('gst-end-date');
        this.state.startDate = startEl ? startEl.value : '';
        this.state.endDate = endEl ? endEl.value : '';
        this.state.page = 1;
        this.reload();
    },

    setStatus(status) {
        this.state.status = status;
        this.state.page = 1;
        this.reload();
    },

    applySearch() {
        const searchEl = document.getElementById('gst-search-input');
        this.state.search = searchEl ? searchEl.value.trim() : '';
        this.state.page = 1;
        this.reload();
    },

    resetFilters() {
        this.state.periodType = 'all';
        this.state.startDate = '';
        this.state.endDate = '';
        this.state.status = 'all';
        this.state.search = '';
        this.state.page = 1;
        this.reload();
    },

    setLimit(limit) {
        this.state.limit = Number(limit) || 20;
        this.state.page = 1;
        this.reload();
    },

    goToPage(page) {
        this.state.page = Math.max(1, Number(page) || 1);
        this.reload();
    },

    buildPaginationControls(pg) {
        if (!pg || pg.totalItems === 0) return '';
        const { currentPage, totalPages, totalItems, itemsPerPage, hasPrevPage, hasNextPage } = pg;
        const startItem = (currentPage - 1) * itemsPerPage + 1;
        const endItem = Math.min(totalItems, currentPage * itemsPerPage);

        const pages = [];
        const winStart = Math.max(1, currentPage - 2);
        const winEnd = Math.min(totalPages, currentPage + 2);
        for (let p = winStart; p <= winEnd; p++) pages.push(p);

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:16px; padding-top:16px; border-top:1px solid var(--border);">
                <div class="text-muted" style="font-size:0.85rem;">
                    Showing <strong>${startItem}–${endItem}</strong> of <strong>${totalItems}</strong> record(s)
                    &nbsp;·&nbsp; Page <strong>${currentPage}</strong> of <strong>${totalPages}</strong>
                </div>
                <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                    <button class="btn btn-secondary btn-sm" ${!hasPrevPage ? 'disabled' : ''} onclick="GstReportModule.goToPage(1)">« First</button>
                    <button class="btn btn-secondary btn-sm" ${!hasPrevPage ? 'disabled' : ''} onclick="GstReportModule.goToPage(${currentPage - 1})">‹ Prev</button>
                    ${winStart > 1 ? `<span class="text-muted" style="padding:0 4px;">…</span>` : ''}
                    ${pages.map(p => `
                        <button class="btn btn-sm ${p === currentPage ? 'btn-primary' : 'btn-secondary'}" onclick="GstReportModule.goToPage(${p})">${p}</button>
                    `).join('')}
                    ${winEnd < totalPages ? `<span class="text-muted" style="padding:0 4px;">…</span>` : ''}
                    <button class="btn btn-secondary btn-sm" ${!hasNextPage ? 'disabled' : ''} onclick="GstReportModule.goToPage(${currentPage + 1})">Next ›</button>
                    <button class="btn btn-secondary btn-sm" ${!hasNextPage ? 'disabled' : ''} onclick="GstReportModule.goToPage(${totalPages})">Last »</button>
                </div>
            </div>
        `;
    },

    async render() {
        try {
            const token = this.getToken();
            const qs = this.buildQueryParams(true);
            const [configRes, reportRes] = await Promise.all([
                fetch('/api/admin/gst/config', {
                    headers: { 'Authorization': `Bearer ${token}` }
                }).then(r => r.json()).catch(() => ({})),
                fetch(`/api/admin/gst/report?${qs}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                }).then(r => r.json()).catch(() => ({}))
            ]);

            if (reportRes && reportRes.message && !reportRes.summary) {
                return `<div class="stat-card"><h3 style="color:var(--danger);">Unable to load GST Report</h3><p>${this.esc(reportRes.message)}</p></div>`;
            }

            const config = configRes || {};
            const report = reportRes || { allTransactions: [], creditNotes: [], summary: {}, pagination: {} };
            const summary = report.summary || {};
            const creditNotes = report.creditNotes || [];
            const txns = report.allTransactions || [];
            const pagination = report.pagination || {
                currentPage: 1,
                totalPages: 1,
                totalItems: txns.length,
                itemsPerPage: this.state.limit,
                hasNextPage: false,
                hasPrevPage: false
            };
            this.state.page = pagination.currentPage || 1;

            const currentYear = new Date().getFullYear();
            const availableYears = Array.isArray(report.availableYears) && report.availableYears.length > 0
                ? report.availableYears
                : [currentYear, currentYear - 1, currentYear - 2];
            if (!availableYears.includes(this.state.year)) {
                availableYears.push(this.state.year);
                availableYears.sort((a, b) => b - a);
            }

            const fyOptions = Array.from(new Set([
                this.state.fy,
                ...availableYears.map(y => `${y}-${String(y + 1).slice(-2)}`),
                ...availableYears.map(y => `${y - 1}-${String(y).slice(-2)}`)
            ])).sort().reverse();

            const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
            const s = this.state;

            return `
                <div class="gst-report-module">
                    <div class="flex justify-between items-center" style="margin-bottom:20px; flex-wrap:wrap; gap:16px;">
                        <div>
                            <h2>🇮🇳 Indian GST Tax Reports (GSTR-1 / GSTR-3B)</h2>
                            <p class="text-muted" style="margin-top:4px;">Official GST Billing, Credit Notes (Sec 9B), Reversal Breakup & Net Tax Liability</p>
                        </div>
                        <div style="display:flex; gap:10px; flex-wrap:wrap;">
                            <button id="export-gst-csv-btn" class="btn btn-primary" onclick="GstReportModule.exportCsv()" style="display:inline-flex; align-items:center; gap:8px;">
                                📥 Export Filtered GSTR-1 CSV
                            </button>
                            <button id="export-gst-json-btn" class="btn btn-secondary" onclick="GstReportModule.exportJson()" style="display:inline-flex; align-items:center; gap:8px;">
                                📄 Export GSTR-1 JSON
                            </button>
                        </div>
                    </div>

                    <!-- Date-Wise Filtering & Search Toolbar -->
                    <div class="stat-card" style="margin-bottom:24px;">
                        <div class="flex justify-between items-center" style="margin-bottom:14px; flex-wrap:wrap; gap:10px;">
                            <h4 style="margin:0; font-size:1rem; font-weight:600;">📅 Filter GST Details by Period</h4>
                            <span class="badge" style="background:var(--primary); color:#fff;">Period: ${this.esc(this.getPeriodLabel())}</span>
                        </div>
                        <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:flex-end;">
                            <div>
                                <label style="display:block; font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">Filter Type</label>
                                <select id="gst-period-type" class="form-control" style="min-width:160px;" onchange="GstReportModule.setPeriodType(this.value)">
                                    <option value="all" ${s.periodType === 'all' ? 'selected' : ''}>All Time</option>
                                    <option value="monthly" ${s.periodType === 'monthly' ? 'selected' : ''}>Monthly</option>
                                    <option value="yearly" ${s.periodType === 'yearly' ? 'selected' : ''}>Yearly (Calendar)</option>
                                    <option value="fy" ${s.periodType === 'fy' ? 'selected' : ''}>Financial Year (Apr–Mar)</option>
                                    <option value="custom" ${s.periodType === 'custom' ? 'selected' : ''}>Custom Date Range</option>
                                </select>
                            </div>

                            ${s.periodType === 'monthly' ? `
                                <div>
                                    <label style="display:block; font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">Month</label>
                                    <select id="gst-month-select" class="form-control" style="min-width:140px;" onchange="GstReportModule.setMonth(this.value)">
                                        ${monthNames.map((m, idx) => `<option value="${idx + 1}" ${s.month === idx + 1 ? 'selected' : ''}>${m}</option>`).join('')}
                                    </select>
                                </div>
                                <div>
                                    <label style="display:block; font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">Year</label>
                                    <select id="gst-year-select" class="form-control" style="min-width:110px;" onchange="GstReportModule.setYear(this.value)">
                                        ${availableYears.map(y => `<option value="${y}" ${s.year === y ? 'selected' : ''}>${y}</option>`).join('')}
                                    </select>
                                </div>
                            ` : ''}

                            ${s.periodType === 'yearly' ? `
                                <div>
                                    <label style="display:block; font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">Year</label>
                                    <select id="gst-year-select" class="form-control" style="min-width:120px;" onchange="GstReportModule.setYear(this.value)">
                                        ${availableYears.map(y => `<option value="${y}" ${s.year === y ? 'selected' : ''}>${y}</option>`).join('')}
                                    </select>
                                </div>
                            ` : ''}

                            ${s.periodType === 'fy' ? `
                                <div>
                                    <label style="display:block; font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">Financial Year</label>
                                    <select id="gst-fy-select" class="form-control" style="min-width:140px;" onchange="GstReportModule.setFy(this.value)">
                                        ${fyOptions.map(fy => `<option value="${fy}" ${s.fy === fy ? 'selected' : ''}>FY ${fy}</option>`).join('')}
                                    </select>
                                </div>
                            ` : ''}

                            ${s.periodType === 'custom' ? `
                                <div>
                                    <label style="display:block; font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">From Date</label>
                                    <input type="date" id="gst-start-date" class="form-control" value="${this.esc(s.startDate)}" />
                                </div>
                                <div>
                                    <label style="display:block; font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">To Date</label>
                                    <input type="date" id="gst-end-date" class="form-control" value="${this.esc(s.endDate)}" />
                                </div>
                                <button class="btn btn-primary btn-sm" onclick="GstReportModule.applyCustomDates()">Apply Dates</button>
                            ` : ''}

                            <div>
                                <label style="display:block; font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">Status</label>
                                <select id="gst-status-select" class="form-control" style="min-width:130px;" onchange="GstReportModule.setStatus(this.value)">
                                    <option value="all" ${s.status === 'all' ? 'selected' : ''}>All Status</option>
                                    <option value="success" ${s.status === 'success' ? 'selected' : ''}>Paid Only</option>
                                    <option value="refunded" ${s.status === 'refunded' ? 'selected' : ''}>Refunded Only</option>
                                </select>
                            </div>

                            <div style="flex:1; min-width:200px;">
                                <label style="display:block; font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">Search Invoice / Buyer / GSTIN</label>
                                <div style="display:flex; gap:6px;">
                                    <input type="text" id="gst-search-input" class="form-control" placeholder="WT/26-27/..., buyer, GSTIN..." value="${this.esc(s.search)}" onkeydown="if(event.key==='Enter'){event.preventDefault();GstReportModule.applySearch();}" />
                                    <button class="btn btn-secondary btn-sm" onclick="GstReportModule.applySearch()">Search</button>
                                </div>
                            </div>

                            ${(s.periodType !== 'all' || s.status !== 'all' || s.search) ? `
                                <button class="btn btn-secondary btn-sm" onclick="GstReportModule.resetFilters()">✕ Reset</button>
                            ` : ''}
                        </div>
                    </div>

                    <!-- GST Configuration Profile -->
                    <div class="stat-card" style="margin-bottom:24px;">
                        <div class="flex justify-between items-center" style="margin-bottom:16px;">
                            <h4 style="margin:0; font-size:1.1rem; font-weight:600;">⚙️ GST Registration Profile</h4>
                            <span class="badge" style="background:#059669;">State Code: ${this.esc(config.sellerStateCode || '32')} (Kerala)</span>
                        </div>
                        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:16px; font-size:0.9rem;">
                            <div>
                                <span class="stat-title" style="display:block;">Legal Trade Name</span>
                                <strong style="color:var(--text-main); font-size:0.95rem;">${this.esc(config.tradeName || 'WIDE VENTURES (WIDE TECH / BROFFY)')}</strong>
                            </div>
                            <div>
                                <span class="stat-title" style="display:block;">GSTIN Number</span>
                                <strong style="color:var(--primary); font-family:monospace; font-size:1.05rem;">${this.esc(config.gstin || '32FBEPK9712B1Z0')}</strong>
                            </div>
                            <div>
                                <span class="stat-title" style="display:block;">Principal Place of Business</span>
                                <strong style="color:var(--text-main); font-size:0.95rem;">${this.esc(config.registeredAddress || 'Thettamala, Wayanad, Kerala - 670731')}</strong>
                            </div>
                            <div>
                                <span class="stat-title" style="display:block;">HSN / SAC Code</span>
                                <strong style="color:var(--text-main); font-size:0.95rem;">${this.esc(config.hsnSacCode || '999249')} (Online Education)</strong>
                            </div>
                            <div>
                                <span class="stat-title" style="display:block;">Tax Rate</span>
                                <strong style="color:var(--success); font-size:0.95rem;">18% GST (9% CGST + 9% SGST in Kerala / 18% IGST Outside)</strong>
                            </div>
                        </div>
                    </div>

                    <!-- Key Metric Summary Cards -->
                    <div class="grid-cards" style="margin-bottom:24px;">
                        <div class="stat-card" style="border-left:4px solid #6366f1;">
                            <span class="stat-title">Gross Sales (Invoices)</span>
                            <div class="stat-value" style="color: var(--primary-text);">₹${(summary.totalGrossSales || 0).toLocaleString('en-IN')}</div>
                            <span style="font-size:0.75rem; color:var(--text-muted);">${summary.totalInvoices || 0} Successful Invoice(s)</span>
                        </div>
                        <div class="stat-card" style="border-left:4px solid #ef4444;">
                            <span class="stat-title">Refunds / Credit Notes (Sec 9B)</span>
                            <div class="stat-value" style="color: var(--danger);">-₹${(summary.totalRefundedAmount || 0).toLocaleString('en-IN')}</div>
                            <span style="font-size:0.75rem; color:var(--text-muted);">${summary.totalRefundsCount || 0} Reversal(s) Issued</span>
                        </div>
                        <div class="stat-card" style="border-left:4px solid #10b981;">
                            <span class="stat-title">Net Taxable Turnover</span>
                            <div class="stat-value" style="color: var(--success);">₹${(summary.netTaxableTurnover !== undefined ? summary.netTaxableTurnover : summary.totalTaxableValue || 0).toLocaleString('en-IN')}</div>
                            <span style="font-size:0.75rem; color:var(--text-muted);">(After Refund Adjustments)</span>
                        </div>
                        <div class="stat-card" style="border-left:4px solid #0284c7;">
                            <span class="stat-title">Net CGST Payable</span>
                            <div class="stat-value" style="color: var(--info);">₹${(summary.netCgstPayable !== undefined ? summary.netCgstPayable : summary.totalCgst || 0).toLocaleString('en-IN')}</div>
                            <span style="font-size:0.75rem; color:var(--text-muted);">Kerala Central Tax (9%)</span>
                        </div>
                        <div class="stat-card" style="border-left:4px solid #f59e0b;">
                            <span class="stat-title">Net SGST Payable</span>
                            <div class="stat-value" style="color: var(--warning);">₹${(summary.netSgstPayable !== undefined ? summary.netSgstPayable : summary.totalSgst || 0).toLocaleString('en-IN')}</div>
                            <span style="font-size:0.75rem; color:var(--text-muted);">Kerala State Tax (9%)</span>
                        </div>
                        <div class="stat-card" style="border-left:4px solid #ec4899;">
                            <span class="stat-title">Net IGST Payable</span>
                            <div class="stat-value" style="color: #be185d;">₹${(summary.netIgstPayable !== undefined ? summary.netIgstPayable : summary.totalIgst || 0).toLocaleString('en-IN')}</div>
                            <span style="font-size:0.75rem; color:var(--text-muted);">Inter-State Integrated Tax (18%)</span>
                        </div>
                    </div>

                    <!-- Credit Notes & Refunds Section (GSTR-1 Sec 9B) -->
                    ${creditNotes.length > 0 ? `
                    <div class="stat-card" style="margin-bottom:24px; border:1px solid var(--danger);">
                        <div class="flex justify-between items-center" style="margin-bottom:16px;">
                            <h3 style="font-size:1.15rem; margin:0; color: var(--danger);">⚠️ Credit Notes & Tax Reversals (GSTR-1 Section 9B)</h3>
                            <span class="badge" style="background:#ef4444;">${creditNotes.length} Credit Note(s)</span>
                        </div>
                        <div style="overflow-x:auto;">
                            <table style="width:100%; border-collapse:collapse; font-size:0.85rem; text-align:left; color:var(--text-main);">
                                <thead>
                                    <tr style="background: var(--danger-soft); border-bottom:2px solid var(--danger); color: var(--danger);">
                                        <th style="padding:10px;">Refund Date</th>
                                        <th style="padding:10px;">Credit Note No</th>
                                        <th style="padding:10px;">Original Invoice</th>
                                        <th style="padding:10px;">Customer</th>
                                        <th style="padding:10px;">Place of Supply</th>
                                        <th style="padding:10px;">Refund Amount</th>
                                        <th style="padding:10px;">Base Reversed</th>
                                        <th style="padding:10px;">Tax Reversed</th>
                                        <th style="padding:10px;">Reason</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${creditNotes.map(cn => `
                                        <tr style="border-bottom:1px solid var(--border);">
                                            <td style="padding:10px; white-space:nowrap;">${new Date(cn.refundDate).toLocaleDateString('en-IN')}</td>
                                            <td style="padding:10px; font-family:monospace; font-weight:700; color: var(--danger);">${this.esc(cn.creditNoteNo)}</td>
                                            <td style="padding:10px; font-family:monospace; color:var(--text-muted);">${this.esc(cn.originalInvoiceNo)}</td>
                                            <td style="padding:10px; font-weight:600;">${this.esc(cn.buyerName)}</td>
                                            <td style="padding:10px;">${this.esc(cn.buyerState)}</td>
                                            <td style="padding:10px; font-weight:700; color: var(--danger);">-₹${cn.refundAmount}</td>
                                            <td style="padding:10px; color: var(--danger);">-₹${cn.refundBaseAmount}</td>
                                            <td style="padding:10px; color: var(--danger);">-₹${cn.refundGstAmount}</td>
                                            <td style="padding:10px; font-size:0.8rem; color:var(--text-muted);">${this.esc(cn.reason || 'Cancellation')}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>` : ''}

                    <!-- Tax Invoices & Transactions Table (Paginated) -->
                    <div class="stat-card">
                        <div class="flex justify-between items-center" style="margin-bottom:16px; flex-wrap:wrap; gap:12px;">
                            <div>
                                <h3 style="font-size:1.15rem; margin:0;">🧾 B2C & B2B Tax Transactions Log</h3>
                                <span class="text-muted" style="font-size:0.82rem;">Total Matching Records: <strong>${pagination.totalItems}</strong> (${this.esc(this.getPeriodLabel())})</span>
                            </div>
                            <div style="display:flex; align-items:center; gap:8px;">
                                <label style="font-size:0.82rem; color:var(--text-muted);">Rows per page:</label>
                                <select class="form-control" style="width:auto; padding:4px 10px;" onchange="GstReportModule.setLimit(this.value)">
                                    ${[10, 20, 50, 100].map(n => `<option value="${n}" ${s.limit === n ? 'selected' : ''}>${n}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        ${txns.length === 0 ? `
                            <div style="padding:32px; text-align:center; color:var(--text-muted);">
                                <p style="font-size:1.05rem; margin:0;">No transactions found for the selected filter (${this.esc(this.getPeriodLabel())}).</p>
                            </div>
                        ` : `
                            <div style="overflow-x:auto;">
                                <table style="width:100%; border-collapse:collapse; font-size:0.88rem; text-align:left; color:var(--text-main);">
                                    <thead>
                                        <tr style="background: var(--overlay); border-bottom:2px solid var(--border); color:var(--text-muted);">
                                            <th style="padding:12px;">Date</th>
                                            <th style="padding:12px;">Invoice No</th>
                                            <th style="padding:12px;">Buyer</th>
                                            <th style="padding:12px;">Place of Supply</th>
                                            <th style="padding:12px;">Gross (₹)</th>
                                            <th style="padding:12px;">Taxable (₹)</th>
                                            <th style="padding:12px;">Tax Breakdown</th>
                                            <th style="padding:12px;">Status</th>
                                            <th style="padding:12px;">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${txns.map(t => {
                                            const d = new Date(t.date).toLocaleDateString('en-IN');
                                            const isRefunded = t.status === 'refunded';
                                            const isIntraState = (t.buyerState || 'Kerala').trim().toLowerCase() === (config.sellerState || 'Kerala').trim().toLowerCase();
                                            return `
                                                <tr style="border-bottom:1px solid var(--border); ${isRefunded ? 'opacity:0.75; background: var(--danger-soft);' : ''}">
                                                    <td style="padding:12px; white-space:nowrap;">${d}</td>
                                                    <td style="padding:12px; font-family:monospace; font-weight:600; color:var(--primary);">
                                                        ${this.esc(t.invoiceNo)}
                                                        ${isRefunded ? `<div style="font-size:0.75rem; color: var(--danger); font-family:monospace;">CN: ${this.esc(t.creditNoteNo)}</div>` : ''}
                                                    </td>
                                                    <td style="padding:12px;">
                                                        <div style="font-weight:600;">${this.esc(t.buyerName)}</div>
                                                        ${t.buyerGstin && t.buyerGstin !== 'N/A (B2C)' ? `<span style="font-size:0.75rem; color: var(--primary-text); font-family:monospace;">GSTIN: ${this.esc(t.buyerGstin)}</span>` : '<span style="font-size:0.72rem; color:var(--text-muted);">B2C Consumer</span>'}
                                                    </td>
                                                    <td style="padding:12px;">
                                                        <span>${this.esc(t.buyerState || 'Kerala')}</span>
                                                        <span style="font-size:0.72rem; display:block; color:${isIntraState ? 'var(--info)' : 'var(--primary-text)'}; font-weight:700;">
                                                            ${isIntraState ? 'INTRA-STATE (CGST+SGST)' : 'INTER-STATE (IGST)'}
                                                        </span>
                                                    </td>
                                                    <td style="padding:12px; font-weight:700; ${isRefunded ? 'color: var(--danger);' : ''}">₹${t.gross}</td>
                                                    <td style="padding:12px;">₹${t.base}</td>
                                                    <td style="padding:12px; font-size:0.8rem;">
                                                        ${isIntraState ? `
                                                            <div style="color: var(--success);">CGST: ₹${t.cgst}</div>
                                                            <div style="color: var(--warning);">SGST: ₹${t.sgst}</div>
                                                        ` : `
                                                            <div style="color: #be185d;">IGST: ₹${t.igst}</div>
                                                        `}
                                                    </td>
                                                    <td style="padding:12px;">
                                                        ${isRefunded ? `
                                                            <span class="badge" style="background:#ef4444;">REFUNDED</span>
                                                        ` : `
                                                            <span class="badge" style="background:#10b981;">PAID</span>
                                                        `}
                                                    </td>
                                                    <td style="padding:12px; white-space:nowrap;">
                                                        <button type="button" class="btn btn-secondary btn-sm" style="margin-right:6px;" onclick="GstReportModule.viewInvoice('${this.esc(t.txnid)}')">
                                                            📄 Invoice
                                                        </button>
                                                        ${!isRefunded ? `
                                                            <button class="btn btn-sm btn-danger" style="background:#dc2626; color:#fff;" onclick="GstReportModule.promptRefund('${this.esc(t.id)}', ${Number(t.gross) || 0}, '${this.esc(t.invoiceNo)}')">
                                                                ↩ Refund
                                                            </button>
                                                        ` : ''}
                                                    </td>
                                                </tr>
                                            `;
                                        }).join('')}
                                    </tbody>
                                </table>
                            </div>
                            ${this.buildPaginationControls(pagination)}
                        `}
                    </div>
                </div>
                <div id="gst-invoice-modal-root"></div>
            `;
        } catch (err) {
            console.error('Error rendering GST Report module:', err);
            return `<div class="stat-card"><h3 style="color:var(--danger);">Failed to load GST Tax Report</h3><p>${this.esc(err.message)}</p></div>`;
        }
    },

    async viewInvoice(txnid) {
        const token = this.getToken();
        try {
            const res = await fetch(`/api/payment/invoice/${encodeURIComponent(txnid)}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const inv = await res.json();
            if (!res.ok) {
                alert(inv.message || 'Could not load invoice details');
                return;
            }
            const root = document.getElementById('gst-invoice-modal-root');
            if (!root) return;
            const g = inv.gstDetails || {};
            const b = inv.billingDetails || {};
            const sel = inv.seller || {};
            root.innerHTML = `
                <div style="position:fixed; inset:0; background:rgba(0,0,0,0.7); z-index:9999; display:flex; align-items:center; justify-content:center; padding:16px;" onclick="if(event.target===this)this.remove()">
                    <div style="background:var(--bg-card, #0f172a); color:var(--text-main, #f8fafc); border:1px solid var(--border); border-radius:14px; max-width:620px; width:100%; padding:24px; max-height:90vh; overflow-y:auto;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
                            <h3 style="margin:0;">Tax Invoice ${this.esc(inv.invoiceNo)}</h3>
                            <button class="btn btn-secondary btn-sm" onclick="this.closest('[style*=fixed]').remove()">✕ Close</button>
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; font-size:0.86rem; margin-bottom:16px;">
                            <div>
                                <div class="text-muted">Seller</div>
                                <strong>${this.esc(sel.legalName || 'WIDE VENTURES')}</strong><br>
                                GSTIN: <code>${this.esc(sel.gstin || '32FBEPK9712B1Z0')}</code><br>
                                ${this.esc(sel.registeredAddress || 'Thettamala, Wayanad, Kerala - 670731')}
                            </div>
                            <div>
                                <div class="text-muted">Buyer</div>
                                <strong>${this.esc(b.buyerName || '-')}</strong><br>
                                ${this.esc(b.buyerEmail || '')}<br>
                                State: ${this.esc(b.buyerState || 'Kerala')}
                                ${b.buyerGstin ? `<br>GSTIN: <code>${this.esc(b.buyerGstin)}</code>` : ''}
                            </div>
                        </div>
                        <table style="width:100%; border-collapse:collapse; font-size:0.86rem; margin-bottom:16px;">
                            <tr style="border-bottom:1px solid var(--border);"><th style="padding:8px; text-align:left;">Item</th><th style="padding:8px; text-align:left;">SAC</th><th style="padding:8px; text-align:right;">Amount</th></tr>
                            <tr style="border-bottom:1px solid var(--border);"><td style="padding:8px;">${this.esc(inv.itemTitle)}</td><td style="padding:8px;">${this.esc(g.hsnSacCode || '999249')}</td><td style="padding:8px; text-align:right;">₹${Number(g.baseAmount || 0).toFixed(2)}</td></tr>
                            ${g.isIntraState ? `
                                <tr><td colspan="2" style="padding:6px 8px;">CGST (${(g.rate || 18) / 2}%)</td><td style="padding:6px 8px; text-align:right;">₹${Number(g.cgstAmount || 0).toFixed(2)}</td></tr>
                                <tr><td colspan="2" style="padding:6px 8px;">SGST (${(g.rate || 18) / 2}%)</td><td style="padding:6px 8px; text-align:right;">₹${Number(g.sgstAmount || 0).toFixed(2)}</td></tr>
                            ` : `
                                <tr><td colspan="2" style="padding:6px 8px;">IGST (${g.rate || 18}%)</td><td style="padding:6px 8px; text-align:right;">₹${Number(g.igstAmount || 0).toFixed(2)}</td></tr>
                            `}
                            <tr style="border-top:2px solid var(--border); font-weight:700;"><td colspan="2" style="padding:8px;">Total</td><td style="padding:8px; text-align:right;">₹${Number(inv.amount || 0).toFixed(2)}</td></tr>
                        </table>
                        <div style="font-size:0.8rem; color:var(--text-muted);">
                            Date: ${new Date(inv.date).toLocaleString('en-IN')} · Txn: ${this.esc(inv.txnid)}
                            ${inv.isRefunded ? `<br><strong style="color:var(--danger);">Refunded — Credit Note: ${this.esc(inv.creditNoteNo)}</strong>` : ''}
                        </div>
                    </div>
                </div>
            `;
        } catch (err) {
            alert('Failed to load invoice: ' + err.message);
        }
    },

    async promptRefund(txnId, amount, invoiceNo) {
        const reason = prompt(`Issue Refund and GST Credit Note for Invoice ${invoiceNo} (₹${amount})?\nEnter reason for refund:`, 'Student course cancellation');
        if (reason === null) return; // User cancelled

        const token = this.getToken();
        try {
            const res = await fetch(`/api/admin/transactions/${txnId}/refund`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ reason })
            });

            const data = await res.json();
            if (res.ok && data.success) {
                alert(`✓ ${data.message}`);
                await this.reload();
            } else {
                alert(`Error: ${data.message || 'Refund failed'}`);
            }
        } catch (err) {
            alert('Refund failed: ' + err.message);
        }
    },

    exportCsv() {
        const token = this.getToken();
        const qs = this.buildQueryParams(false);
        fetch(`/api/admin/gst/report/export${qs ? `?${qs}` : ''}`, {
            headers: { Authorization: `Bearer ${token}` }
        })
        .then(res => res.blob())
        .then(blob => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `GSTR1_Tax_Report_${Date.now()}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
        })
        .catch(err => alert('CSV Export failed: ' + err.message));
    },

    exportJson() {
        const token = this.getToken();
        const qs = this.buildQueryParams(false);
        fetch(`/api/admin/gst/report/export-json${qs ? `?${qs}` : ''}`, {
            headers: { Authorization: `Bearer ${token}` }
        })
        .then(res => res.blob())
        .then(blob => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `GSTR1_Offline_${Date.now()}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
        })
        .catch(err => alert('JSON Export failed: ' + err.message));
    }
};

window.GstReportModule = GstReportModule;
