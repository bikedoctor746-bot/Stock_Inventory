// API Client Module
const API = {
    async request(endpoint, options = {}) {
        const baseUrl = CONFIG.getApiUrl();
        const url = `${baseUrl}${endpoint}`;
        
        const defaultHeaders = {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        };

        const config = {
            ...options,
            headers: {
                ...defaultHeaders,
                ...options.headers
            }
        };

        try {
            const response = await fetch(url, config);
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || `HTTP Error ${response.status}`);
            }
            return data;
        } catch (error) {
            console.error(`API Error on ${endpoint}:`, error);
            throw error;
        }
    },

    // Health & Auth
    async checkHealth() {
        return this.request('/api/health');
    },

    async login(username, password) {
        return this.request('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ username, password })
        });
    },

    async register(username, password) {
        return this.request('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({ username, password })
        });
    },

    // Items
    async getItems(search = '', category = 'All', lowStockOnly = false) {
        let params = new URLSearchParams();
        if (search) params.append('search', search);
        if (category && category !== 'All') params.append('category', category);
        if (lowStockOnly) params.append('low_stock', 'true');

        const queryString = params.toString() ? `?${params.toString()}` : '';
        return this.request(`/api/items${queryString}`);
    },

    async getItem(id) {
        return this.request(`/api/items/${id}`);
    },

    async createItem(itemData) {
        return this.request('/api/items', {
            method: 'POST',
            body: JSON.stringify(itemData)
        });
    },

    async updateItem(id, itemData) {
        return this.request(`/api/items/${id}`, {
            method: 'PUT',
            body: JSON.stringify(itemData)
        });
    },

    async deleteItem(id) {
        return this.request(`/api/items/${id}`, {
            method: 'DELETE'
        });
    },

    // Transactions / Stock movement
    async stockIn(itemId, quantity, unitPrice = null, notes = '') {
        return this.request('/api/transactions/stock-in', {
            method: 'POST',
            body: JSON.stringify({
                item_id: itemId,
                quantity: parseInt(quantity, 10),
                unit_price: unitPrice ? parseFloat(unitPrice) : null,
                notes: notes
            })
        });
    },

    async stockOut(itemId, quantity, unitPrice = null, notes = '') {
        return this.request('/api/transactions/stock-out', {
            method: 'POST',
            body: JSON.stringify({
                item_id: itemId,
                quantity: parseInt(quantity, 10),
                unit_price: unitPrice ? parseFloat(unitPrice) : null,
                notes: notes
            })
        });
    },

    async getTransactions() {
        return this.request('/api/transactions');
    },

    // Analytics / Reports
    async getSummary() {
        return this.request('/api/analytics/summary');
    }
};
