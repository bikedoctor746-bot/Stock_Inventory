// Configuration helper for API endpoint switching
const CONFIG = {
    // Default fallback to local backend or saved URL in localStorage
    DEFAULT_API_URL: 'https://stock-inventory-shlb.onrender.com/',
    STORAGE_KEY: 'inventory_app_api_url',

    getApiUrl() {
        const saved = localStorage.getItem(this.STORAGE_KEY);
        if (saved && saved.trim() !== '') {
            return saved.trim().replace(/\/$/, '');
        }
        return this.DEFAULT_API_URL;
    },

    setApiUrl(url) {
        if (!url) {
            localStorage.removeItem(this.STORAGE_KEY);
        } else {
            const cleanUrl = url.trim().replace(/\/$/, '');
            localStorage.setItem(this.STORAGE_KEY, cleanUrl);
        }
    }
};
