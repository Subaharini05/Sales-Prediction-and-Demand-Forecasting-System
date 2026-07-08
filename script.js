// Unified Client Script for the Coconut Coir BI System

// ---- Global State ----
let currentUser = null;
let currentCurrency = localStorage.getItem('currency') || 'INR';
let productsMap = {};

// ---- Chart Instance References (for destroying before re-rendering) ----
let monthlySalesChartInstance = null;
let revenueTrendChartInstance = null;
let actualVsPredictedChartInstance = null;
let analysisTrendChartInstance = null;
let productPerfChartInstance = null;
let categoryPerfChartInstance = null;
let predictionChartInstance = null;
let predictionAnalyticsChartInstance = null;
let demandRankChartInstance = null;
let demandDistributionChartInstance = null;
let metricsBarChartInstance = null;
let accuracyGaugeInstance = null;

// ---- DOM Initialization ----
document.addEventListener('DOMContentLoaded', () => {
    // Set today's date in header
    const dateDisplay = document.getElementById('current-date');
    if (dateDisplay) {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        dateDisplay.innerText = new Date().toLocaleDateString('en-US', options);
    }

    // Currency Dropdown Init
    const currencySelect = document.getElementById('currency-select');
    if (currencySelect) {
        currencySelect.value = currentCurrency;
        currencySelect.addEventListener('change', function() {
            currentCurrency = this.value;
            localStorage.setItem('currency', currentCurrency);
            // Refresh current view data with new currency conversion
            const path = window.location.pathname.replace('/', '') || 'dashboard';
            if (path !== 'login') {
                navigateTo(path, false);
            }
        });
    }

    // Intercept Sidebar Menu Link clicks for SPA router
    document.querySelectorAll('.sidebar-menu a.nav-link').forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const route = this.getAttribute('data-route');
            navigateTo(route);
        });
    });

    // Mobile Hamburger Menu Toggle
    const menuToggleBtn = document.getElementById('menu-toggle-btn');
    const sidebar = document.querySelector('.sidebar');
    const overlay = document.getElementById('sidebar-overlay');

    function openSidebar() {
        if (sidebar) sidebar.classList.add('show');
        if (overlay) overlay.classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    function closeSidebar() {
        if (sidebar) sidebar.classList.remove('show');
        if (overlay) overlay.classList.remove('show');
        document.body.style.overflow = '';
    }

    if (menuToggleBtn) {
        menuToggleBtn.addEventListener('click', function() {
            if (sidebar && sidebar.classList.contains('show')) {
                closeSidebar();
            } else {
                openSidebar();
            }
        });
    }

    if (overlay) {
        overlay.addEventListener('click', closeSidebar);
    }

    if (sidebar) {
        sidebar.querySelectorAll('.sidebar-menu a').forEach(link => {
            link.addEventListener('click', () => {
                if (window.innerWidth <= 768) {
                    closeSidebar();
                }
            });
        });
    }

    // Initialize Sessions and Route
    initSession();
});

// ---- Session & Authentication Handler ----
async function initSession() {
    try {
        const response = await fetch('/api/user-session');
        if (response.ok) {
            const data = await response.json();
            if (data.logged_in) {
                currentUser = data.user;
                document.body.className = 'logged-in';
                updateSidebarUser(currentUser);
                await checkRole();
                
                let startRoute = window.location.pathname.replace('/', '') || 'dashboard';
                if (startRoute === 'login') startRoute = 'dashboard';
                navigateTo(startRoute, true);
                return;
            }
        }
    } catch (e) {
        console.error("Failed to fetch user session", e);
    }
    // Set to login view if not authenticated
    document.body.className = 'not-logged-in';
    history.replaceState({ route: 'login' }, '', '/login');
}

// Update sidebar profile card
function updateSidebarUser(user) {
    const usernameEl = document.getElementById('session-username');
    const roleEl = document.getElementById('session-role');
    const avatarEl = document.getElementById('avatar-letter');
    
    if (usernameEl) usernameEl.innerText = user.username;
    if (roleEl) roleEl.innerText = user.role;
    if (avatarEl) avatarEl.innerText = user.username.charAt(0).toUpperCase();
}

// Check role and update view elements for Admins
async function checkRole() {
    const user = currentUser;
    if (user && user.role === 'Admin') {
        document.querySelectorAll('.admin-only').forEach(el => {
            el.style.display = 'block';
            if (el.tagName === 'TH' || el.tagName === 'TD') {
                el.style.display = 'table-cell';
            }
        });
    } else {
        document.querySelectorAll('.admin-only').forEach(el => {
            el.style.display = 'none';
        });
    }
}

// Login form submit handler
const loginForm = document.getElementById('login-form');
if (loginForm) {
    loginForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        const errorDiv = document.getElementById('login-error');
        errorDiv.style.display = 'none';
        
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        const role = document.getElementById('role').value;
        
        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password, role })
            });
            
            const result = await response.json();
            if (result.success) {
                currentUser = result.user;
                document.body.className = 'logged-in';
                updateSidebarUser(currentUser);
                await checkRole();
                navigateTo('dashboard', true);
            } else {
                errorDiv.innerText = result.message || 'Login failed. Please check credentials.';
                errorDiv.style.display = 'block';
            }
        } catch (err) {
            console.error(err);
            errorDiv.innerText = 'Unable to connect to the backend server.';
            errorDiv.style.display = 'block';
        }
    });
}

// Logout button handler
const logoutBtn = document.getElementById('logout-btn');
if (logoutBtn) {
    logoutBtn.addEventListener('click', async function() {
        if (confirm("Are you sure you want to log out?")) {
            try {
                const response = await fetch('/api/logout', { method: 'POST' });
                if (response.ok) {
                    currentUser = null;
                    document.body.className = 'not-logged-in';
                    history.pushState({ route: 'login' }, '', '/login');
                }
            } catch (e) {
                console.error("Error logging out", e);
            }
        }
    });
}

// ---- Client SPA Router ----
function navigateTo(route, pushState = true) {
    if (!currentUser && route !== 'login') {
        document.body.className = 'not-logged-in';
        history.replaceState({ route: 'login' }, '', '/login');
        return;
    }

    // Hide all sections, show active
    document.querySelectorAll('.page-section').forEach(s => {
        s.classList.remove('active');
    });
    
    const targetSection = document.getElementById('section-' + route);
    if (targetSection) {
        targetSection.classList.add('active');
    }
    
    // Highlight sidebar active item
    document.querySelectorAll('.sidebar-menu li').forEach(item => {
        item.classList.remove('active');
    });
    const activeItem = document.getElementById('menu-' + route);
    if (activeItem) {
        activeItem.classList.add('active');
    }
    
    // Update header page title
    const heading = document.getElementById('page-heading');
    if (heading) {
        const routeTitles = {
            'dashboard': 'Business Intelligence Dashboard',
            'products': 'Product Catalog & Inventory',
            'sales': 'Sales Ledger & Transactions',
            'analysis': 'Sales Performance Analysis',
            'prediction': 'Linear Regression Sales Prediction',
            'demand': 'Product Demand Forecasting',
            'model-analytics': 'Model Performance Analytics',
            'reports': 'Report Export Center'
        };
        heading.innerText = routeTitles[route] || 'System';
    }
    
    if (pushState) {
        history.pushState({ route: route }, '', '/' + route);
    }
    
    // Load route data dynamically
    if (route === 'dashboard') {
        loadDashboardData();
    } else if (route === 'products') {
        loadProducts();
    } else if (route === 'sales') {
        loadSales();
    } else if (route === 'analysis') {
        loadAnalysisData();
    } else if (route === 'prediction') {
        loadCurrentPredictions();
    } else if (route === 'demand') {
        loadDemandForecastData();
    } else if (route === 'model-analytics') {
        loadModelAnalytics();
    } else if (route === 'reports') {
        updateReportLinks();
    }
}

// Router PopState back/forward synchronization
window.addEventListener('popstate', function(e) {
    if (e.state && e.state.route) {
        if (e.state.route === 'login') {
            document.body.className = 'not-logged-in';
        } else {
            document.body.className = 'logged-in';
            navigateTo(e.state.route, false);
        }
    } else {
        const path = window.location.pathname.replace('/', '') || 'dashboard';
        if (path === 'login') {
            document.body.className = 'not-logged-in';
        } else {
            navigateTo(path, false);
        }
    }
});

// ---- Utility Helpers ----
function formatCurrency(amount) {
    const numericAmount = parseFloat(amount) || 0.0;
    if (currentCurrency === 'INR') {
        const inrAmount = numericAmount * 83.50; // Exchange rate of 83.5
        return '₹' + inrAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return '$' + numericAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function showAlert(elementId, message, type = 'success') {
    const alertDiv = document.getElementById(elementId);
    if (alertDiv) {
        alertDiv.innerText = message;
        alertDiv.className = `alert alert-${type}`;
        alertDiv.style.display = 'block';
        setTimeout(() => { alertDiv.style.display = 'none'; }, 4000);
    }
}

function escapeHtml(string) {
    return String(string).replace(/[&<>"']/g, function(s) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s];
    });
}

// =========================================================================
// A. DASHBOARD VIEW CONTROLLER
// =========================================================================
async function loadDashboardData() {
    const productVal = document.getElementById('filter-product').value;
    const monthVal = document.getElementById('filter-month').value;
    const yearVal = document.getElementById('filter-year').value;
    
    try {
        const kpiResponse = await fetch('/api/analytics/kpi');
        const kpis = await kpiResponse.json();
        
        document.getElementById('kpi-total-sales').innerText = kpis.total_sales_qty.toLocaleString();
        document.getElementById('kpi-total-revenue').innerText = formatCurrency(kpis.total_revenue);
        document.getElementById('kpi-predicted-sales').innerText = kpis.predicted_sales.toLocaleString(undefined, {maximumFractionDigits: 0});
        document.getElementById('kpi-high-demand').innerText = kpis.high_demand_count.toLocaleString();
    } catch (e) {
        console.error("Error loading KPIs", e);
    }

    try {
        const metricsResponse = await fetch('/api/analytics/ml-metrics');
        const metrics = await metricsResponse.json();
        
        if (metrics.has_data) {
            document.getElementById('kpi-ml-accuracy').innerText = metrics.accuracy.toFixed(1) + '%';
            document.getElementById('kpi-ml-r2').innerText = metrics.r2.toFixed(3);
            document.getElementById('kpi-ml-mae').innerText = metrics.mae.toFixed(1);
            document.getElementById('kpi-ml-rmse').innerText = metrics.rmse.toFixed(1);
            document.getElementById('kpi-ml-mape').innerText = metrics.mape.toFixed(1) + '%';
            
            document.getElementById('txt-ml-accuracy').innerText = metrics.accuracy.toFixed(1) + '%';
            document.getElementById('txt-ml-r2').innerText = metrics.r2.toFixed(3);
            document.getElementById('txt-ml-mae').innerText = metrics.mae.toFixed(1);
            document.getElementById('txt-ml-rmse').innerText = metrics.rmse.toFixed(1);
            document.getElementById('txt-ml-mape').innerText = metrics.mape.toFixed(1) + '%';
            
            renderMetricsBar('predictionMetricsChart', metrics);
        }
    } catch (e) {
        console.error("Error loading ML metrics on dashboard", e);
    }

    try {
        const chartResponse = await fetch('/api/analytics/charts');
        const data = await chartResponse.json();
        
        let trends = data.monthly_trends;
        if (monthVal || yearVal) {
            trends = trends.filter(t => {
                const [y, m] = t.MonthLabel.split('-');
                let match = true;
                if (yearVal && y !== yearVal) match = false;
                if (monthVal && m !== monthVal) match = false;
                return match;
            });
        }
        
        const monthLabels = trends.map(t => t.MonthLabel);
        const qtyData = trends.map(t => t.total_qty);
        const revData = trends.map(t => t.total_rev);

        const predResponse = await fetch('/api/predict/status');
        const predData = await predResponse.json();

        let productsList = predData.predictions.map(p => p.ProductName);
        let predictedSalesList = predData.predictions.map(p => p.PredictedSales);
        let actualSalesList = productsList.map(name => {
            const hist = predData.historical_comparison.find(h => h.ProductName === name);
            return hist ? hist.hist_qty : 0;
        });

        if (productVal) {
            const idx = productsList.indexOf(productVal);
            if (idx !== -1) {
                productsList = [productsList[idx]];
                predictedSalesList = [predictedSalesList[idx]];
                actualSalesList = [actualSalesList[idx]];
            } else {
                productsList = [];
                predictedSalesList = [];
                actualSalesList = [];
            }
        }

        renderMonthlySalesLine(monthLabels, qtyData);
        renderMonthlyRevenueBar(monthLabels, revData);
        renderCompareBar(productsList, actualSalesList, predictedSalesList);

    } catch (e) {
        console.error("Error loading dashboard charts", e);
    }
}

// Product dropdown populator
async function loadProductsDropdown() {
    const response = await fetch('/api/products');
    const products = await response.json();
    const dropdown = document.getElementById('filter-product');
    dropdown.innerHTML = '<option value="">All Products</option>';
    products.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.ProductName;
        opt.innerText = p.ProductName;
        dropdown.appendChild(opt);
    });
}

const applyFiltersBtn = document.getElementById('btn-apply-filters');
if (applyFiltersBtn) {
    applyFiltersBtn.addEventListener('click', loadDashboardData);
    loadProductsDropdown();
}

// =========================================================================
// B. PRODUCTS CRUD VIEW CONTROLLER
// =========================================================================
let isEditing = false;

async function loadProducts() {
    const searchVal = document.getElementById('search-product').value;
    const catVal = document.getElementById('filter-category').value;
    
    try {
        const response = await fetch(`/api/products?search=${encodeURIComponent(searchVal)}&category=${encodeURIComponent(catVal)}`);
        const products = await response.json();
        
        const tbody = document.getElementById('product-table-body');
        tbody.innerHTML = '';
        
        const user = currentUser;
        const isAdmin = user && user.role === 'Admin';
        
        if (products.length === 0) {
            tbody.innerHTML = `<tr><td colspan="${isAdmin ? 5 : 4}" style="text-align: center; color: var(--text-light);">No products found in database.</td></tr>`;
            return;
        }
        
        products.forEach(p => {
            const tr = document.createElement('tr');
            let actionsHtml = '';
            if (isAdmin) {
                actionsHtml = `
                    <td style="text-align: right;">
                        <button class="btn btn-secondary" onclick="openEditModal(${p.ProductID}, '${escapeHtml(p.ProductName)}', '${p.Category}', ${p.Price})" style="padding: 6px 12px; font-size: 0.8rem;">
                            <i class="fa-solid fa-pen"></i> Edit
                        </button>
                        <button class="btn btn-danger" onclick="deleteProduct(${p.ProductID})" style="padding: 6px 12px; font-size: 0.8rem; margin-left: 5px;">
                            <i class="fa-solid fa-trash"></i> Delete
                        </button>
                    </td>
                `;
            }
            
            tr.innerHTML = `
                <td><b>PROD-${p.ProductID}</b></td>
                <td>${p.ProductName}</td>
                <td><span class="badge ${getCategoryBadgeClass(p.Category)}">${p.Category}</span></td>
                <td>${formatCurrency(p.Price)}</td>
                ${actionsHtml}
            `;
            tbody.appendChild(tr);
        });
    } catch (e) {
        console.error(e);
    }
}

function getCategoryBadgeClass(cat) {
    if (cat.includes('Mats')) return 'badge-high';
    if (cat.includes('Agri')) return 'badge-medium';
    return 'badge-low';
}

const prodModal = document.getElementById('product-modal');
const prodCloseBtn = document.getElementById('product-modal-close-btn');
const prodCancelBtn = document.getElementById('btn-cancel-prod');

function showProductModal() { prodModal.classList.add('show'); }
function hideProductModal() {
    prodModal.classList.remove('show');
    document.getElementById('product-form').reset();
    document.getElementById('product-id').value = '';
}

const addProdBtn = document.getElementById('btn-add-product');
if (addProdBtn) {
    addProdBtn.addEventListener('click', () => {
        isEditing = false;
        document.getElementById('modal-title').innerText = "Add New Product";
        showProductModal();
    });
}

if (prodCloseBtn) prodCloseBtn.addEventListener('click', hideProductModal);
if (prodCancelBtn) prodCancelBtn.addEventListener('click', hideProductModal);

window.openEditModal = function(id, name, category, price) {
    isEditing = true;
    document.getElementById('modal-title').innerText = "Edit Product Details";
    document.getElementById('product-id').value = id;
    document.getElementById('prod-name').value = name;
    document.getElementById('prod-category').value = category;
    document.getElementById('prod-price').value = price;
    showProductModal();
};

const prodForm = document.getElementById('product-form');
if (prodForm) {
    prodForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        const id = document.getElementById('product-id').value;
        const name = document.getElementById('prod-name').value;
        const category = document.getElementById('prod-category').value;
        const price = document.getElementById('prod-price').value;
        
        const url = isEditing ? `/api/products/${id}` : '/api/products';
        const method = isEditing ? 'PUT' : 'POST';
        
        try {
            const response = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ProductName: name, Category: category, Price: price })
            });
            const result = await response.json();
            if (result.success) {
                showAlert('alert-product', result.message, 'success');
                hideProductModal();
                loadProducts();
            } else {
                showAlert('alert-product', result.message, 'danger');
            }
        } catch (err) {
            console.error(err);
            showAlert('alert-product', 'Network error saving product.', 'danger');
        }
    });
}

window.deleteProduct = async function(id) {
    if (!confirm("Delete product? All related historical sales records will also be deleted.")) return;
    try {
        const response = await fetch(`/api/products/${id}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            showAlert('alert-product', result.message, 'success');
            loadProducts();
        } else {
            showAlert('alert-product', result.message, 'danger');
        }
    } catch (err) {
        console.error(err);
        showAlert('alert-product', 'Network error deleting product.', 'danger');
    }
};

const btnSearchProd = document.getElementById('btn-search-prod');
if (btnSearchProd) btnSearchProd.addEventListener('click', loadProducts);

// =========================================================================
// C. SALES LEDGER CRUD VIEW CONTROLLER
// =========================================================================
let isEditingSale = false;

async function loadProductsSalesData() {
    try {
        const response = await fetch('/api/products');
        const products = await response.json();
        
        const filterDropdown = document.getElementById('filter-sales-product');
        const modalDropdown = document.getElementById('sale-product-select');
        
        filterDropdown.innerHTML = '<option value="">All Products</option>';
        modalDropdown.innerHTML = '<option value="" disabled selected>Choose product</option>';
        
        products.forEach(p => {
            productsMap[p.ProductID] = {
                name: p.ProductName,
                price: parseFloat(p.Price)
            };
            
            const opt1 = document.createElement('option');
            opt1.value = p.ProductID;
            opt1.innerText = p.ProductName;
            filterDropdown.appendChild(opt1);
            
            const opt2 = document.createElement('option');
            opt2.value = p.ProductID;
            opt2.innerText = p.ProductName;
            modalDropdown.appendChild(opt2);
        });
    } catch (e) {
        console.error(e);
    }
}

function updateCalculatedRevenue() {
    const pid = document.getElementById('sale-product-select').value;
    const qty = parseInt(document.getElementById('sale-qty').value) || 0;
    
    const symbol = currentCurrency === 'INR' ? '₹' : '$';
    document.querySelector('label[for="sale-unit-price"]').innerText = `Unit Price (${symbol})`;
    document.querySelector('label[for="sale-revenue"]').innerText = `Calculated Revenue (${symbol})`;
    
    if (pid && productsMap[pid]) {
        let price = productsMap[pid].price;
        if (currentCurrency === 'INR') {
            price = price * 83.50;
        }
        document.getElementById('sale-unit-price').value = price.toFixed(2);
        const revenue = price * qty;
        document.getElementById('sale-revenue').value = revenue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2});
    } else {
        document.getElementById('sale-unit-price').value = "0.00";
        document.getElementById('sale-revenue').value = "0.00";
    }
}

const saleProdSelect = document.getElementById('sale-product-select');
const saleQtyInput = document.getElementById('sale-qty');
if (saleProdSelect) saleProdSelect.addEventListener('change', updateCalculatedRevenue);
if (saleQtyInput) saleQtyInput.addEventListener('input', updateCalculatedRevenue);

async function loadSales() {
    const pid = document.getElementById('filter-sales-product').value;
    const start = document.getElementById('filter-sales-start').value;
    const end = document.getElementById('filter-sales-end').value;
    
    try {
        const response = await fetch(`/api/sales?product_id=${pid}&start_date=${start}&end_date=${end}`);
        const sales = await response.json();
        
        const tbody = document.getElementById('sales-table-body');
        tbody.innerHTML = '';
        
        if (sales.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-light);">No sales transactions logged.</td></tr>';
            return;
        }
        
        sales.forEach(s => {
            const tr = document.createElement('tr');
            const dateFormatted = new Date(s.Date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
            
            tr.innerHTML = `
                <td><b>TXN-${s.SaleID}</b></td>
                <td>${dateFormatted}</td>
                <td>${s.ProductName}</td>
                <td>${s.Quantity.toLocaleString()}</td>
                <td>${formatCurrency(s.Price)}</td>
                <td><b>${formatCurrency(s.Revenue)}</b></td>
                <td style="text-align: right;">
                    <button class="btn btn-secondary" onclick="openEditSaleModal(${s.SaleID}, '${s.Date.substring(0,10)}', ${s.ProductID}, ${s.Quantity})" style="padding: 6px 12px; font-size: 0.8rem;">
                        <i class="fa-solid fa-pen"></i> Edit
                    </button>
                    <button class="btn btn-danger" onclick="deleteSale(${s.SaleID})" style="padding: 6px 12px; font-size: 0.8rem; margin-left: 5px;">
                        <i class="fa-solid fa-trash"></i> Delete
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (e) {
        console.error(e);
    }
}

const salesModal = document.getElementById('sales-modal');
const salesCloseBtn = document.getElementById('sales-modal-close-btn');
const salesCancelBtn = document.getElementById('btn-cancel-sale');

function showSalesModal() { salesModal.classList.add('show'); }
function hideSalesModal() {
    salesModal.classList.remove('show');
    document.getElementById('sales-form').reset();
    document.getElementById('sale-id').value = '';
    document.getElementById('sale-unit-price').value = '0.00';
    document.getElementById('sale-revenue').value = '0.00';
}

const addSaleBtn = document.getElementById('btn-add-sale');
if (addSaleBtn) {
    addSaleBtn.addEventListener('click', () => {
        isEditingSale = false;
        document.getElementById('sales-modal-title').innerText = "Record New Sale";
        document.getElementById('sale-date').value = new Date().toISOString().substring(0, 10);
        showSalesModal();
    });
}

if (salesCloseBtn) salesCloseBtn.addEventListener('click', hideSalesModal);
if (salesCancelBtn) salesCancelBtn.addEventListener('click', hideSalesModal);

window.openEditSaleModal = function(id, date, pid, qty) {
    isEditingSale = true;
    document.getElementById('sales-modal-title').innerText = "Edit Sales Entry";
    document.getElementById('sale-id').value = id;
    document.getElementById('sale-date').value = date;
    document.getElementById('sale-product-select').value = pid;
    document.getElementById('sale-qty').value = qty;
    
    updateCalculatedRevenue();
    showSalesModal();
};

const salesForm = document.getElementById('sales-form');
if (salesForm) {
    salesForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        const id = document.getElementById('sale-id').value;
        const pid = document.getElementById('sale-product-select').value;
        const date = document.getElementById('sale-date').value;
        const qty = document.getElementById('sale-qty').value;
        
        const url = isEditingSale ? `/api/sales/${id}` : '/api/sales';
        const method = isEditingSale ? 'PUT' : 'POST';
        
        try {
            const response = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ProductID: pid, Date: date, Quantity: qty })
            });
            const result = await response.json();
            if (result.success) {
                showAlert('alert-sales', result.message, 'success');
                hideSalesModal();
                loadSales();
            } else {
                showAlert('alert-sales', result.message, 'danger');
            }
        } catch (err) {
            console.error(err);
            showAlert('alert-sales', 'Network error recording transaction.', 'danger');
        }
    });
}

window.deleteSale = async function(id) {
    if (!confirm("Are you sure?")) return;
    try {
        const response = await fetch(`/api/sales/${id}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            showAlert('alert-sales', result.message, 'success');
            loadSales();
        } else {
            showAlert('alert-sales', result.message, 'danger');
        }
    } catch (err) {
        console.error(err);
        showAlert('alert-sales', 'Network error deleting transaction.', 'danger');
    }
};

const btnFilterSales = document.getElementById('btn-filter-sales');
if (btnFilterSales) {
    btnFilterSales.addEventListener('click', loadSales);
    loadProductsSalesData();
}

// =========================================================================
// D. SALES ANALYSIS VIEW CONTROLLER
// =========================================================================
async function loadAnalysisData() {
    try {
        const response = await fetch('/api/analytics/charts');
        const data = await response.json();
        
        const trends = data.monthly_trends;
        const trendLabels = trends.map(t => t.MonthLabel);
        const trendQty = trends.map(t => t.total_qty);
        const trendRev = trends.map(t => t.total_rev);
        
        const products = data.product_sales;
        const prodLabels = products.map(p => p.ProductName);
        const prodRev = products.map(p => p.total_rev);
        
        const categories = data.category_sales;
        const catLabels = categories.map(c => c.Category);
        const catQty = categories.map(c => c.total_qty);
        
        renderAnalysisTrend(trendLabels, trendQty, trendRev);
        renderProductPerf(prodLabels, prodRev);
        renderCategoryPerf(catLabels, catQty);
        renderAnalysisTable(products);
        
    } catch (e) {
        console.error("Error loading analysis data", e);
    }
}

function renderAnalysisTable(products) {
    const tbody = document.getElementById('analysis-table-body');
    tbody.innerHTML = '';
    
    products.forEach(p => {
        const tr = document.createElement('tr');
        const avgPrice = p.total_qty > 0 ? p.total_rev / p.total_qty : 0.0;
        
        tr.innerHTML = `
            <td><b>${p.ProductName}</b></td>
            <td>${p.total_qty.toLocaleString()}</td>
            <td>${formatCurrency(avgPrice)}</td>
            <td><b>${formatCurrency(p.total_rev)}</b></td>
        `;
        tbody.appendChild(tr);
    });
}

// =========================================================================
// E. ML PREDICTIONS VIEW CONTROLLER
// =========================================================================
async function loadCurrentPredictions() {
    try {
        const response = await fetch('/api/predict/status');
        const data = await response.json();
        
        if (data.predictions.length > 0) {
            displayPredictions(data);
        }
    } catch (e) {
        console.error("Error loading predictions status", e);
    }
}

function displayPredictions(data) {
    document.getElementById('prediction-output-section').style.display = 'block';
    
    const tbody = document.getElementById('prediction-table-body');
    tbody.innerHTML = '';
    
    data.predictions.forEach(p => {
        const tr = document.createElement('tr');
        const dateObj = new Date(p.PredictionDate);
        const monthName = dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
        
        tr.innerHTML = `
            <td><b>${p.ProductName}</b></td>
            <td>${monthName}</td>
            <td><b>${p.PredictedSales.toLocaleString(undefined, {maximumFractionDigits: 0})} units</b></td>
        `;
        tbody.appendChild(tr);
    });
    
    const productsList = data.predictions.map(p => p.ProductName);
    const predictedSales = data.predictions.map(p => p.PredictedSales);
    const actualSales = productsList.map(name => {
        const hist = data.historical_comparison.find(h => h.ProductName === name);
        return hist ? hist.hist_qty : 0;
    });
    
    renderPredictionCompare('predictionComparisonChart', productsList, actualSales, predictedSales);
}

const runPredictionBtn = document.getElementById('btn-run-prediction');
if (runPredictionBtn) {
    runPredictionBtn.addEventListener('click', async function() {
        const btn = this;
        const loader = document.getElementById('loader-card');
        const outputSection = document.getElementById('prediction-output-section');
        
        btn.disabled = true;
        loader.style.display = 'block';
        outputSection.style.display = 'none';
        
        try {
            const response = await fetch('/api/predict', { method: 'POST' });
            const result = await response.json();
            
            if (result.success) {
                showAlert('alert-prediction', result.message, 'success');
                await loadCurrentPredictions();
            } else {
                showAlert('alert-prediction', result.message, 'danger');
            }
        } catch (e) {
            console.error(e);
            showAlert('alert-prediction', 'Network error running predictions.', 'danger');
        } finally {
            btn.disabled = false;
            loader.style.display = 'none';
        }
    });
}

// =========================================================================
// F. DEMAND FORECAST VIEW CONTROLLER
// =========================================================================
async function loadDemandForecastData() {
    try {
        const response = await fetch('/api/forecast');
        const forecasts = await response.json();
        
        const tbody = document.getElementById('demand-table-body');
        if (forecasts.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--text-light);">No forecasting data available. Please run predictions first.</td></tr>';
            return;
        }
        
        populateDemandTable(forecasts, tbody);
        renderDemandForecastCharts(forecasts);
        
    } catch (e) {
        console.error("Error loading demand forecasts", e);
    }
}

function populateDemandTable(forecasts, tbody) {
    tbody.innerHTML = '';
    
    forecasts.forEach(f => {
        const tr = document.createElement('tr');
        
        let recommendation = "";
        let badgeClass = "";
        if (f.DemandLevel === "High") {
            badgeClass = "badge-high";
            recommendation = "⚡ Boost raw material procurement; prepare double-shift manufacturing.";
        } else if (f.DemandLevel === "Medium") {
            badgeClass = "badge-medium";
            recommendation = "✓ Standard production runs; maintain standard safety stock.";
        } else {
            badgeClass = "badge-low";
            recommendation = "💤 Suppress production volume; check for excess warehouse inventory.";
        }
        
        tr.innerHTML = `
            <td><b>${f.ProductName}</b></td>
            <td>${f.ForecastQuantity.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} units</td>
            <td><span class="badge ${badgeClass}">${f.DemandLevel} Demand</span></td>
            <td><span style="font-size: 0.85rem;">${recommendation}</span></td>
        `;
        tbody.appendChild(tr);
    });
}

// =========================================================================
// G. MODEL PERFORMANCE ANALYTICS VIEW CONTROLLER
// =========================================================================
async function loadModelAnalytics() {
    try {
        // aggregate metrics
        const metricsResponse = await fetch('/api/analytics/ml-metrics');
        const metrics = await metricsResponse.json();
        
        if (metrics.has_data) {
            document.getElementById('kpi-ml-accuracy-details').innerText = metrics.accuracy.toFixed(1) + '%';
            document.getElementById('kpi-ml-r2-details').innerText = metrics.r2.toFixed(3);
            document.getElementById('kpi-ml-mae-details').innerText = metrics.mae.toFixed(1);
            document.getElementById('kpi-ml-rmse-details').innerText = metrics.rmse.toFixed(1);
            document.getElementById('kpi-ml-mape-details').innerText = metrics.mape.toFixed(1) + '%';
            
            document.getElementById('gauge-percent-label').innerText = metrics.accuracy.toFixed(1) + '%';
            
            renderAccuracyGauge('accuracyGaugeChart', metrics.accuracy);
        } else {
            document.getElementById('metrics-table-body').innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--text-light);">No trained predictions available. Please run predictive training first.</td></tr>';
            return;
        }
        
        // Detailed metrics per product
        const predResponse = await fetch('/api/predict/status');
        const predData = await predResponse.json();
        
        const tbody = document.getElementById('metrics-table-body');
        tbody.innerHTML = '';
        
        predData.predictions.forEach(p => {
            const tr = document.createElement('tr');
            const dateObj = new Date(p.PredictionDate);
            const monthName = dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
            
            const r2Val = p.R2Score !== null ? p.R2Score.toFixed(3) : '0.000';
            const accVal = p.AccuracyPercentage !== null ? p.AccuracyPercentage.toFixed(1) + '%' : '0.0%';
            const maeVal = p.MAE !== null ? p.MAE.toFixed(1) : '0.0';
            const rmseVal = p.RMSE !== null ? p.RMSE.toFixed(1) : '0.0';
            const mapeVal = p.MAPE !== null ? p.MAPE.toFixed(1) + '%' : '0.0%';
            
            tr.innerHTML = `
                <td><b>${p.ProductName}</b></td>
                <td>${monthName}</td>
                <td><b>${p.PredictedSales.toLocaleString(undefined, {maximumFractionDigits: 0})} units</b></td>
                <td><span class="badge ${p.AccuracyPercentage >= 80 ? 'badge-high' : p.AccuracyPercentage >= 50 ? 'badge-medium' : 'badge-low'}">${accVal}</span></td>
                <td>${r2Val}</td>
                <td>${maeVal}</td>
                <td>${rmseVal}</td>
                <td>${mapeVal}</td>
            `;
            tbody.appendChild(tr);
        });
        
        // Render actual vs predicted comparison chart on the model analytics page
        const productsList = predData.predictions.map(p => p.ProductName);
        const predictedSales = predData.predictions.map(p => p.PredictedSales);
        const actualSales = productsList.map(name => {
            const hist = predData.historical_comparison.find(h => h.ProductName === name);
            return hist ? hist.hist_qty : 0;
        });
        
        renderPredictionCompare('analyticsComparisonChart', productsList, actualSales, predictedSales);
        
    } catch (e) {
        console.error("Error loading model analytics data", e);
        document.getElementById('metrics-table-body').innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--danger-color);">Error loading performance analytics data.</td></tr>';
    }
}

// =========================================================================
// H. REPORT EXPORT CENTER VIEW CONTROLLER
// =========================================================================
function updateReportLinks() {
    const pdfBtn = document.getElementById('pdf-report-btn');
    const excelBtn = document.getElementById('excel-report-btn');
    if (pdfBtn) pdfBtn.setAttribute('href', `/api/report/pdf?currency=${currentCurrency}`);
    if (excelBtn) excelBtn.setAttribute('href', `/api/report/excel?currency=${currentCurrency}`);
}

// =========================================================================
// CHART RENDERING ENGINE WRAPPERS (merged from charts.js)
// =========================================================================

// ---- Dashboard Charts ----
function renderMonthlySalesLine(labels, data) {
    if (monthlySalesChartInstance) monthlySalesChartInstance.destroy();
    const canvas = document.getElementById('monthlySalesChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    monthlySalesChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Quantity Sold',
                data: data,
                borderColor: '#328CC1',
                backgroundColor: 'rgba(50,140,193,0.1)',
                borderWidth: 3,
                fill: true,
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { grid: { color: '#E2E8F0' } },
                x: { grid: { display: false } }
            }
        }
    });
}

function renderMonthlyRevenueBar(labels, data) {
    if (revenueTrendChartInstance) revenueTrendChartInstance.destroy();
    const canvas = document.getElementById('revenueTrendChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    revenueTrendChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Revenue',
                data: data,
                backgroundColor: '#8B5A2B',
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { grid: { color: '#E2E8F0' } },
                x: { grid: { display: false } }
            }
        }
    });
}

function renderCompareBar(labels, actual, predicted) {
    if (actualVsPredictedChartInstance) actualVsPredictedChartInstance.destroy();
    const canvas = document.getElementById('actualVsPredictedChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    actualVsPredictedChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Actual Sales (Last 30 Days)',
                    data: actual,
                    backgroundColor: '#0B3C5D',
                    borderRadius: 4
                },
                {
                    label: 'Predicted Sales (Next Month)',
                    data: predicted,
                    backgroundColor: '#8B5A2B',
                    borderRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top', labels: { font: { family: 'Outfit' } } }
            },
            scales: {
                y: { grid: { color: '#E2E8F0' } },
                x: { grid: { display: false } }
            }
        }
    });
}

// ---- Analysis Charts ----
function renderAnalysisTrend(labels, qty, rev) {
    if (analysisTrendChartInstance) analysisTrendChartInstance.destroy();
    const canvas = document.getElementById('analysisTrendChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    analysisTrendChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Quantity Sold',
                    data: qty,
                    borderColor: '#328CC1',
                    backgroundColor: 'rgba(50,140,193,0.1)',
                    borderWidth: 2,
                    yAxisID: 'y-qty',
                    tension: 0.3,
                    fill: true
                },
                {
                    label: 'Revenue',
                    data: rev,
                    borderColor: '#8B5A2B',
                    backgroundColor: 'rgba(139,90,43,0.1)',
                    borderWidth: 2,
                    yAxisID: 'y-rev',
                    tension: 0.3,
                    fill: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                'y-qty': { type: 'linear', position: 'left', grid: { color: '#E2E8F0' } },
                'y-rev': { type: 'linear', position: 'right', grid: { display: false } },
                x: { grid: { display: false } }
            }
        }
    });
}

function renderProductPerf(labels, data) {
    if (productPerfChartInstance) productPerfChartInstance.destroy();
    const canvas = document.getElementById('productPerfChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    productPerfChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Total Revenue',
                data: data,
                backgroundColor: '#0B3C5D',
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { color: '#E2E8F0' } },
                y: { grid: { display: false } }
            }
        }
    });
}

function renderCategoryPerf(labels, data) {
    if (categoryPerfChartInstance) categoryPerfChartInstance.destroy();
    const canvas = document.getElementById('categoryPerfChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    categoryPerfChartInstance = new Chart(ctx, {
        type: 'pie',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: ['#0B3C5D', '#8B5A2B', '#328CC1']
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });
}

// ---- Prediction Chart ----
function renderPredictionCompare(canvasId, labels, actual, predicted) {
    let instanceRef = canvasId === 'predictionComparisonChart' ? predictionChartInstance : predictionAnalyticsChartInstance;
    if (instanceRef) instanceRef.destroy();
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const newInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Actual (Recent 30 Days)',
                    data: actual,
                    backgroundColor: '#0B3C5D',
                    borderRadius: 4
                },
                {
                    label: 'Predicted (Next Month)',
                    data: predicted,
                    backgroundColor: '#8B5A2B',
                    borderRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } },
            scales: {
                y: { grid: { color: '#E2E8F0' } },
                x: { grid: { display: false } }
            }
        }
    });
    if (canvasId === 'predictionComparisonChart') {
        predictionChartInstance = newInstance;
    } else {
        predictionAnalyticsChartInstance = newInstance;
    }
}

// ---- Demand Charts ----
function renderDemandForecastCharts(forecasts) {
    const sorted = [...forecasts].sort((a, b) => b.ForecastQuantity - a.ForecastQuantity);
    const prodNames = sorted.map(f => f.ProductName);
    const prodQtys = sorted.map(f => f.ForecastQuantity);

    let highCount = 0, medCount = 0, lowCount = 0;
    forecasts.forEach(f => {
        if (f.DemandLevel === "High") highCount++;
        else if (f.DemandLevel === "Medium") medCount++;
        else lowCount++;
    });

    // Rank chart
    if (demandRankChartInstance) demandRankChartInstance.destroy();
    const rankCanvas = document.getElementById('demandRankChart');
    if (rankCanvas) {
        const ctxRank = rankCanvas.getContext('2d');
        demandRankChartInstance = new Chart(ctxRank, {
            type: 'bar',
            data: {
                labels: prodNames,
                datasets: [{
                    label: 'Forecast Quantity',
                    data: prodQtys,
                    backgroundColor: sorted.map(f =>
                        f.DemandLevel === 'High' ? '#8B5A2B' :
                        f.DemandLevel === 'Medium' ? '#328CC1' : '#A0AEC0'
                    ),
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { color: '#E2E8F0' } },
                    y: { grid: { display: false } }
                }
            }
        });
    }

    // Segment doughnut
    if (demandDistributionChartInstance) demandDistributionChartInstance.destroy();
    const distCanvas = document.getElementById('demandDistributionChart');
    if (distCanvas) {
        const ctxDist = distCanvas.getContext('2d');
        demandDistributionChartInstance = new Chart(ctxDist, {
            type: 'doughnut',
            data: {
                labels: ['High Demand (>2000)', 'Medium Demand (1000-2000)', 'Low Demand (<1000)'],
                datasets: [{
                    data: [highCount, medCount, lowCount],
                    backgroundColor: ['#8B5A2B', '#328CC1', '#CBD5E1']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom' }
                }
            }
        });
    }
}

// ---- ML Metrics Charts ----
function renderMetricsBar(canvasId, metrics) {
    if (metricsBarChartInstance) metricsBarChartInstance.destroy();
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    metricsBarChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Accuracy (%)', 'R² Score (×100)', 'MAE (units)', 'RMSE (units)', 'MAPE (%)'],
            datasets: [{
                label: 'Metric Value',
                data: [
                    parseFloat(metrics.accuracy.toFixed(2)),
                    parseFloat((metrics.r2 * 100).toFixed(2)),
                    parseFloat(metrics.mae.toFixed(2)),
                    parseFloat(metrics.rmse.toFixed(2)),
                    parseFloat(metrics.mape.toFixed(2))
                ],
                backgroundColor: [
                    'rgba(46, 204, 113, 0.85)',
                    'rgba(50, 140, 193, 0.85)',
                    'rgba(139, 90, 43, 0.85)',
                    'rgba(241, 196, 15, 0.85)',
                    'rgba(139, 92, 246, 0.85)'
                ],
                borderRadius: 6,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: ctx => ` ${ctx.parsed.y.toFixed(2)}`
                    }
                }
            },
            scales: {
                y: { grid: { color: '#E2E8F0' }, beginAtZero: true },
                x: { grid: { display: false } }
            }
        }
    });
}

function renderAccuracyGauge(canvasId, accuracy) {
    if (accuracyGaugeInstance) accuracyGaugeInstance.destroy();
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const clamped = Math.min(100, Math.max(0, accuracy));
    const remaining = 100 - clamped;
    accuracyGaugeInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            datasets: [{
                data: [clamped, remaining],
                backgroundColor: [
                    clamped >= 80 ? '#2ECC71' : clamped >= 60 ? '#F1C40F' : '#E74C3C',
                    '#EDF2F7'
                ],
                borderWidth: 0,
                circumference: 270,
                rotation: 225
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: { display: false },
                tooltip: { enabled: false }
            }
        }
    });
}
