// Main Application Logic
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});

const App = {
    state: {
        isAuthenticated: false,
        currentUser: null,
        items: [],
        transactions: [],
        summary: null,
        currentTab: 'inventory',
        searchQuery: '',
        categoryFilter: 'All',
        editingItemId: null,
        activeStockModalItemId: null,
        activeStockType: 'STOCK_IN' // or 'STOCK_OUT'
    },

    init() {
        this.bindEvents();
        this.loadApiUrlConfig();
        // Ask for login every time on front page load
        this.updateAuthView();
    },

    updateAuthView() {
        const loginView = document.getElementById('loginView');
        const mainDashboard = document.getElementById('mainDashboard');
        const userNav = document.getElementById('userNavProfile');

        if (this.state.isAuthenticated) {
            if (loginView) loginView.style.display = 'none';
            if (mainDashboard) mainDashboard.style.display = 'block';
            if (userNav) userNav.style.display = 'flex';
            const userLabel = document.getElementById('currentUserLabel');
            if (userLabel) userLabel.textContent = `👤 ${this.state.currentUser || 'Admin'}`;
            this.refreshData();
        } else {
            if (loginView) loginView.style.display = 'flex';
            if (mainDashboard) mainDashboard.style.display = 'none';
            if (userNav) userNav.style.display = 'none';
            this.checkBackendStatusSilent();
        }
    },

    async checkBackendStatusSilent() {
        try {
            const health = await API.checkHealth();
            this.updateApiBadge(true, 'Connected');
        } catch (e) {
            this.updateApiBadge(false, 'Offline');
        }
    },

    loadApiUrlConfig() {
        const input = document.getElementById('apiUrlInput');
        if (input) {
            input.value = CONFIG.getApiUrl();
        }
    },

    bindEvents() {
        // Tab switching
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const targetTab = e.currentTarget.dataset.tab;
                this.switchTab(targetTab);
            });
        });

        // Search & Filters
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.state.searchQuery = e.target.value;
                this.renderInventoryTable();
            });
        }

        const categoryFilter = document.getElementById('categoryFilter');
        if (categoryFilter) {
            categoryFilter.addEventListener('change', (e) => {
                this.state.categoryFilter = e.target.value;
                this.renderInventoryTable();
            });
        }

        // Login Form
        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }

        // Quick Demo Login Button
        const demoBtn = document.getElementById('demoLoginBtn');
        if (demoBtn) {
            demoBtn.addEventListener('click', () => this.handleDemoLogin());
        }

        // Logout Button
        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => this.handleLogout());
        }

        // Add Item Form
        const itemForm = document.getElementById('itemForm');
        if (itemForm) {
            itemForm.addEventListener('submit', (e) => this.handleSaveItem(e));
        }

        // Movement / Stock Form
        const movementForm = document.getElementById('stockMovementForm');
        if (movementForm) {
            movementForm.addEventListener('submit', (e) => this.handleStockMovement(e));
        }
    },

    async handleLogin(e) {
        if (e) e.preventDefault();
        const userInput = document.getElementById('loginUsername');
        const passInput = document.getElementById('loginPassword');
        const username = userInput ? userInput.value.trim() : '';
        const password = passInput ? passInput.value : '';

        if (!username || !password) {
            this.showNotification('Please enter both username and password', 'error');
            return;
        }

        const submitBtn = document.querySelector('#loginForm button[type="submit"]');
        const originalLabel = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<span class="spinner" style="width:16px;height:16px;border-width:2px;"></span> Signing in...`;
        }

        try {
            const res = await API.login(username, password);
            this.state.isAuthenticated = true;
            this.state.currentUser = res.user?.username || username;
            this.showNotification(`Welcome back, ${this.state.currentUser}!`, 'success');
            this.updateAuthView();
        } catch (err) {
            this.showNotification(err.message || 'Login failed', 'error');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalLabel;
            }
        }
    },

    async handleDemoLogin() {
        const userInput = document.getElementById('loginUsername');
        const passInput = document.getElementById('loginPassword');
        if (userInput) userInput.value = 'admin';
        if (passInput) passInput.value = 'admin123';

        try {
            const res = await API.login('admin', 'admin123');
            this.state.isAuthenticated = true;
            this.state.currentUser = 'admin';
            this.showNotification('Logged in with Demo Admin credentials!', 'success');
            this.updateAuthView();
        } catch (err) {
            // Fallback for offline demo mode
            this.state.isAuthenticated = true;
            this.state.currentUser = 'admin (Demo)';
            this.showNotification('Logged in (Demo Mode)', 'success');
            this.updateAuthView();
        }
    },

    handleLogout() {
        this.state.isAuthenticated = false;
        this.state.currentUser = null;
        this.showNotification('Logged out successfully', 'info');
        this.updateAuthView();
    },

    switchTab(tabName) {
        this.state.currentTab = tabName;

        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabName);
        });

        document.querySelectorAll('.tab-content').forEach(content => {
            content.style.display = content.id === `${tabName}-tab` ? 'block' : 'none';
        });

        if (tabName === 'analytics') {
            Analytics.initCharts(this.state.summary, this.state.transactions);
        }
    },

    async refreshData() {
        this.updateApiBadge(false, 'Connecting...');
        this.showLoading('Loading your data...');
        this.showTableSkeletons();
        try {
            // Check health
            const health = await API.checkHealth();
            this.updateApiBadge(true, 'Connected');

            // Load data
            const [itemsRes, txRes, summaryRes] = await Promise.all([
                API.getItems(),
                API.getTransactions(),
                API.getSummary()
            ]);

            this.state.items = itemsRes.data || [];
            this.state.transactions = txRes.data || [];
            this.state.summary = summaryRes.data || null;

            this.populateCategoriesDropdown();
            this.renderKPIs();
            this.renderInventoryTable();
            this.renderTransactionsTable();
            
            if (this.state.currentTab === 'analytics') {
                Analytics.initCharts(this.state.summary, this.state.transactions);
            }
        } catch (err) {
            console.error("Refresh data error:", err);
            this.updateApiBadge(false, 'Offline');
            this.showNotification("Couldn't reach your server. Please check your connection and try again.", 'error');
        } finally {
            this.hideLoading();
        }
    },

    showLoading(label) {
        const overlay = document.getElementById('appLoadingOverlay');
        const labelEl = document.getElementById('appLoadingLabel');
        if (labelEl && label) labelEl.textContent = label;
        if (overlay) overlay.classList.add('active');
    },

    hideLoading() {
        const overlay = document.getElementById('appLoadingOverlay');
        if (overlay) overlay.classList.remove('active');
    },

    showTableSkeletons() {
        const skeletonRow = (cols) => `
            <tr class="skeleton-row">
                ${Array.from({ length: cols }).map(() => `<td><div class="skeleton-bar"></div></td>`).join('')}
            </tr>
        `;
        const inventoryBody = document.getElementById('inventoryTableBody');
        if (inventoryBody) {
            inventoryBody.innerHTML = skeletonRow(8) + skeletonRow(8) + skeletonRow(8);
        }
        const txBody = document.getElementById('transactionsTableBody');
        if (txBody) {
            txBody.innerHTML = skeletonRow(7) + skeletonRow(7) + skeletonRow(7);
        }
    },

    updateApiBadge(isOnline, text) {
        const badge = document.getElementById('apiStatusBadge');
        if (!badge) return;
        const dot = badge.querySelector('.status-dot');
        const label = badge.querySelector('.status-text');
        
        if (dot) dot.className = `status-dot ${isOnline ? 'active' : ''}`;
        if (label) label.textContent = text;
    },

    populateCategoriesDropdown() {
        const dropdown = document.getElementById('categoryFilter');
        if (!dropdown) return;
        
        const categories = new Set(['All']);
        this.state.items.forEach(item => {
            if (item.category) categories.add(item.category);
        });

        const currentVal = this.state.categoryFilter;
        dropdown.innerHTML = '';
        categories.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = cat;
            if (cat === currentVal) opt.selected = true;
            dropdown.appendChild(opt);
        });
    },

    renderKPIs() {
        const s = this.state.summary;
        if (!s) return;

        const fin = s.financial_summary || {};
        const inv = s.inventory_summary || {};

        document.getElementById('kpiRevenue').textContent = this.formatCurrency(fin.total_revenue || 0);
        document.getElementById('kpiExpenses').textContent = this.formatCurrency(fin.total_expenses || 0);
        document.getElementById('kpiProfit').textContent = this.formatCurrency(fin.net_profit || 0);
        document.getElementById('kpiProfitMargin').textContent = `${fin.profit_margin_percent || 0}% Margin`;
        
        document.getElementById('kpiStockValuation').textContent = this.formatCurrency(inv.valuation_at_cost || 0);
        document.getElementById('kpiValuationSell').textContent = `Selling value: ${this.formatCurrency(inv.valuation_at_selling || 0)}`;

        document.getElementById('kpiLowStock').textContent = inv.low_stock_alerts || 0;
        document.getElementById('kpiOutOfStock').textContent = `${inv.out_of_stock || 0} out of stock`;
    },

    renderInventoryTable() {
        const tbody = document.getElementById('inventoryTableBody');
        if (!tbody) return;

        let filtered = this.state.items.filter(item => {
            const matchesSearch = !this.state.searchQuery || 
                item.name.toLowerCase().includes(this.state.searchQuery.toLowerCase()) ||
                item.sku.toLowerCase().includes(this.state.searchQuery.toLowerCase()) ||
                (item.category && item.category.toLowerCase().includes(this.state.searchQuery.toLowerCase()));

            const matchesCategory = this.state.categoryFilter === 'All' || item.category === this.state.categoryFilter;

            return matchesSearch && matchesCategory;
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center; padding: 2rem; color: var(--text-muted);">
                        No items found matching your filter criteria.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = filtered.map(item => {
            const isLowStock = item.quantity <= (item.min_stock || 5);
            const isOutOfStock = item.quantity === 0;

            let badgeHtml = `<span class="badge badge-success">In Stock</span>`;
            if (isOutOfStock) {
                badgeHtml = `<span class="badge badge-danger">Out of Stock</span>`;
            } else if (isLowStock) {
                badgeHtml = `<span class="badge badge-warning">Low Stock (${item.quantity})</span>`;
            }

            return `
                <tr>
                    <td>
                        <strong>${this.escapeHtml(item.name)}</strong>
                        <div style="font-size: 0.75rem; color: var(--text-muted);">${this.escapeHtml(item.description || '')}</div>
                    </td>
                    <td><code>${this.escapeHtml(item.sku)}</code></td>
                    <td><span class="badge badge-info">${this.escapeHtml(item.category || 'General')}</span></td>
                    <td><strong>${item.quantity}</strong></td>
                    <td>${this.formatCurrency(item.cost_price)}</td>
                    <td><strong>${this.formatCurrency(item.selling_price)}</strong></td>
                    <td>${badgeHtml}</td>
                    <td>
                        <div style="display: flex; gap: 0.4rem; justify-content: flex-end;">
                            <button class="btn btn-sm btn-success" onclick="App.openStockModal('${item.id}', 'STOCK_IN')">+ Stock</button>
                            <button class="btn btn-sm btn-secondary" onclick="App.openStockModal('${item.id}', 'STOCK_OUT')" ${isOutOfStock ? 'disabled' : ''}>- Sell</button>
                            <button class="btn btn-sm btn-secondary" onclick="App.openEditItemModal('${item.id}')">Edit</button>
                            <button class="btn btn-sm btn-danger" onclick="App.handleDeleteItem('${item.id}', '${this.escapeHtml(item.name)}')">Del</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    },

    renderTransactionsTable() {
        const tbody = document.getElementById('transactionsTableBody');
        if (!tbody) return;

        if (!this.state.transactions || this.state.transactions.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center; padding: 2rem; color: var(--text-muted);">
                        No transaction history logged yet.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = this.state.transactions.map(tx => {
            const isStockIn = tx.type === 'STOCK_IN';
            const typeBadge = isStockIn
                ? `<span class="badge badge-warning">STOCK IN (Purchase)</span>`
                : `<span class="badge badge-success">STOCK OUT (Sale)</span>`;
            
            const formattedDate = new Date(tx.created_at).toLocaleString();

            return `
                <tr>
                    <td>${formattedDate}</td>
                    <td>${typeBadge}</td>
                    <td><strong>${this.escapeHtml(tx.item_name || 'N/A')}</strong> (<code>${tx.sku || ''}</code>)</td>
                    <td><strong>${tx.quantity}</strong></td>
                    <td>${this.formatCurrency(tx.unit_price)}</td>
                    <td><strong>${this.formatCurrency(tx.total_amount)}</strong></td>
                    <td style="color: ${tx.profit > 0 ? 'var(--accent-emerald)' : 'var(--text-muted)'}; font-weight: 600;">
                        ${isStockIn ? '-' : this.formatCurrency(tx.profit)}
                    </td>
                </tr>
            `;
        }).join('');
    },

    openAddItemModal() {
        this.state.editingItemId = null;
        document.getElementById('modalTitle').textContent = 'Add New Item';
        document.getElementById('itemForm').reset();
        document.getElementById('itemModal').classList.add('active');
    },

    openEditItemModal(itemId) {
        const item = this.state.items.find(i => String(i.id) === String(itemId));
        if (!item) return;

        this.state.editingItemId = itemId;
        document.getElementById('modalTitle').textContent = 'Edit Item';

        document.getElementById('itemName').value = item.name || '';
        document.getElementById('itemSku').value = item.sku || '';
        document.getElementById('itemCategory').value = item.category || '';
        document.getElementById('itemQuantity').value = item.quantity || 0;
        document.getElementById('itemCostPrice').value = item.cost_price || 0;
        document.getElementById('itemSellingPrice').value = item.selling_price || 0;
        document.getElementById('itemMinStock').value = item.min_stock || 5;
        document.getElementById('itemDescription').value = item.description || '';

        document.getElementById('itemModal').classList.add('active');
    },

    closeItemModal() {
        document.getElementById('itemModal').classList.remove('active');
    },

    async handleSaveItem(e) {
        e.preventDefault();
        const data = {
            name: document.getElementById('itemName').value,
            sku: document.getElementById('itemSku').value,
            category: document.getElementById('itemCategory').value,
            quantity: parseInt(document.getElementById('itemQuantity').value, 10),
            cost_price: parseFloat(document.getElementById('itemCostPrice').value),
            selling_price: parseFloat(document.getElementById('itemSellingPrice').value),
            min_stock: parseInt(document.getElementById('itemMinStock').value, 10),
            description: document.getElementById('itemDescription').value
        };

        try {
            if (this.state.editingItemId) {
                await API.updateItem(this.state.editingItemId, data);
                this.showNotification('Item updated successfully', 'success');
            } else {
                await API.createItem(data);
                this.showNotification('Item created successfully', 'success');
            }
            this.closeItemModal();
            this.refreshData();
        } catch (err) {
            this.showNotification(err.message || 'Failed to save item', 'error');
        }
    },

    async handleDeleteItem(id, name) {
        if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
        try {
            await API.deleteItem(id);
            this.showNotification('Item deleted', 'success');
            this.refreshData();
        } catch (err) {
            this.showNotification(err.message || 'Failed to delete item', 'error');
        }
    },

    openStockModal(itemId, type) {
        const item = this.state.items.find(i => String(i.id) === String(itemId));
        if (!item) return;

        this.state.activeStockModalItemId = itemId;
        this.state.activeStockType = type;

        const isStockIn = type === 'STOCK_IN';
        document.getElementById('stockModalTitle').textContent = isStockIn ? `Add Stock - ${item.name}` : `Record Sale (- Stock) - ${item.name}`;
        document.getElementById('stockUnitPrice').value = isStockIn ? item.cost_price : item.selling_price;
        document.getElementById('stockQuantity').value = 1;
        document.getElementById('stockNotes').value = '';

        document.getElementById('stockModal').classList.add('active');
    },

    closeStockModal() {
        document.getElementById('stockModal').classList.remove('active');
    },

    async handleStockMovement(e) {
        e.preventDefault();
        const itemId = this.state.activeStockModalItemId;
        const type = this.state.activeStockType;
        const qty = parseInt(document.getElementById('stockQuantity').value, 10);
        const unitPrice = parseFloat(document.getElementById('stockUnitPrice').value);
        const notes = document.getElementById('stockNotes').value;

        try {
            if (type === 'STOCK_IN') {
                await API.stockIn(itemId, qty, unitPrice, notes);
                this.showNotification(`Added ${qty} items to stock!`, 'success');
            } else {
                await API.stockOut(itemId, qty, unitPrice, notes);
                this.showNotification(`Recorded sale of ${qty} items!`, 'success');
            }
            this.closeStockModal();
            this.refreshData();
        } catch (err) {
            this.showNotification(err.message || 'Stock transaction failed', 'error');
        }
    },

    formatCurrency(val) {
        const num = Number(val) || 0;
        return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(num);
    },

    escapeHtml(str) {
        if (!str) return '';
        return str.replace(/[&<>"']/g, function(m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
        });
    },

    showNotification(msg, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.style.cssText = `
            position: fixed; bottom: 20px; right: 20px; z-index: 9999;
            padding: 1rem 1.5rem; background: ${type === 'error' ? 'var(--accent-rose)' : 'var(--accent-emerald)'};
            color: white; font-weight: 600; border-radius: var(--radius-md);
            box-shadow: var(--shadow-lg); transition: all 0.3s ease;
        `;
        toast.textContent = msg;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
};
