// Financial Analytics & Chart Rendering Module
const Analytics = {
    revenueChartInstance: null,
    categoryChartInstance: null,

    initCharts(summaryData, transactionsData) {
        if (typeof Chart === 'undefined') {
            console.warn("Chart.js library not loaded yet.");
            return;
        }

        this.renderRevenueVsExpenseChart(summaryData, transactionsData);
        this.renderCategoryChart(summaryData);
    },

    renderRevenueVsExpenseChart(summary, transactions) {
        const ctx = document.getElementById('revenueChart');
        if (!ctx) return;

        if (this.revenueChartInstance) {
            this.revenueChartInstance.destroy();
        }

        // Group transactions by date for time-series visualization
        const dateMap = {};
        const sortedTx = [...(transactions || [])].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

        sortedTx.forEach(tx => {
            const dateStr = new Date(tx.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            if (!dateMap[dateStr]) {
                dateMap[dateStr] = { revenue: 0, expense: 0, profit: 0 };
            }
            if (tx.type === 'STOCK_OUT') {
                dateMap[dateStr].revenue += (tx.total_amount || 0);
                dateMap[dateStr].profit += (tx.profit || 0);
            } else if (tx.type === 'STOCK_IN') {
                dateMap[dateStr].expense += (tx.total_amount || 0);
            }
        });

        const labels = Object.keys(dateMap).length > 0 ? Object.keys(dateMap) : ['Today'];
        const revenueValues = Object.keys(dateMap).length > 0 ? Object.values(dateMap).map(d => d.revenue) : [summary?.financial_summary?.total_revenue || 0];
        const expenseValues = Object.keys(dateMap).length > 0 ? Object.values(dateMap).map(d => d.expense) : [summary?.financial_summary?.total_expenses || 0];
        const profitValues = Object.keys(dateMap).length > 0 ? Object.values(dateMap).map(d => d.profit) : [summary?.financial_summary?.net_profit || 0];

        this.revenueChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Revenue (₹)',
                        data: revenueValues,
                        backgroundColor: '#10b981',
                        borderRadius: 6
                    },
                    {
                        label: 'Expenses (₹)',
                        data: expenseValues,
                        backgroundColor: '#f43f5e',
                        borderRadius: 6
                    },
                    {
                        label: 'Net Profit (₹)',
                        data: profitValues,
                        backgroundColor: '#3b82f6',
                        borderRadius: 6
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: { color: '#94a3b8', font: { family: 'Plus Jakarta Sans', size: 12 } }
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return `${context.dataset.label}: ₹${context.raw.toFixed(2)}`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: { color: '#94a3b8' },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' }
                    },
                    y: {
                        ticks: { color: '#94a3b8' },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' }
                    }
                }
            }
        });
    },

    renderCategoryChart(summary) {
        const ctx = document.getElementById('categoryChart');
        if (!ctx) return;

        if (this.categoryChartInstance) {
            this.categoryChartInstance.destroy();
        }

        const catData = summary?.categories_breakdown || {};
        const labels = Object.keys(catData);
        const values = labels.map(k => catData[k].value);

        const colors = [
            '#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', 
            '#ec4899', '#06b6d4', '#f97316', '#64748b'
        ];

        this.categoryChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels.length > 0 ? labels : ['No Data'],
                datasets: [{
                    data: values.length > 0 ? values : [1],
                    backgroundColor: colors.slice(0, Math.max(1, labels.length)),
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#94a3b8', font: { family: 'Plus Jakarta Sans', size: 11 } }
                    }
                },
                cutout: '70%'
            }
        });
    }
};
