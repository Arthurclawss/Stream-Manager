/**
 * StreamManager - Streaming Account Reseller Controller
 * Pure Javascript, localStorage persistence, inline confirmation popovers.
 */

document.addEventListener('DOMContentLoaded', () => {
    // --- Authentication Guard ---
    const token = localStorage.getItem('financadia_token');
    const username = localStorage.getItem('financadia_username');
    if (!token) {
        window.location.href = '/login.html?redirect=' + encodeURIComponent(window.location.pathname);
        return;
    }
    const userStorageSuffix = (username || 'default').trim().toLowerCase();
    const LS_ACCOUNTS_KEY = `streaming_accounts_${userStorageSuffix}`;
    const LS_CUSTOMERS_KEY = `streaming_customers_${userStorageSuffix}`;
    const LS_FINANCE_KEY = `financadia_transactions_${userStorageSuffix}`;

    // --- Application State ---
    let accounts = [];
    let customers = [];
    let activeTab = 'tab-dashboard';

    // --- DOM Elements ---
    const btnLogout = document.getElementById('btn-logout');
    const btnExport = document.getElementById('btn-export');
    const btnImportTrigger = document.getElementById('btn-import-trigger');
    const inputImport = document.getElementById('input-import');
    
    // Notifications DOM Elements
    const btnNotifications = document.getElementById('btn-notifications');
    const notificationsDropdown = document.getElementById('notifications-dropdown');
    const notificationBadge = document.getElementById('notification-badge');
    const btnNewMessage = document.getElementById('btn-new-message');
    const notificationsList = document.getElementById('notifications-list');
    const modalMessage = document.getElementById('modal-message');
    const btnCloseMessageModal = document.getElementById('btn-close-message-modal');
    const formSendMessage = document.getElementById('form-send-message');
    const msgRecipient = document.getElementById('msg-recipient');
    const msgText = document.getElementById('msg-text');
    const btnCancelMessage = document.getElementById('btn-cancel-message');
    const navLinks = document.querySelectorAll('.nav-link');
    const tabPanels = document.querySelectorAll('.tab-panel');
    const pageTitle = document.getElementById('page-title');
    const headerDate = document.getElementById('header-date');
    const themeToggle = document.getElementById('theme-toggle');

    // Modals
    const modalAccount = document.getElementById('modal-account');
    const modalCustomer = document.getElementById('modal-customer');
    const btnOpenModalAccount = document.getElementById('btn-open-modal-account');
    const btnOpenModalCustomer = document.getElementById('btn-open-modal-customer');
    const btnCloseModals = document.querySelectorAll('.btn-close-modal');

    // Forms
    const formAccount = document.getElementById('form-account');
    const formCustomer = document.getElementById('form-customer');

    // Account Form Fields
    const accId = document.getElementById('account-id');
    const accPlatform = document.getElementById('account-platform');
    const accCustomPlatformGroup = document.getElementById('group-custom-platform');
    const accCustomPlatformInput = document.getElementById('account-custom-platform');
    const accEmail = document.getElementById('account-email');
    const accPassword = document.getElementById('account-password');
    const accPlan = document.getElementById('account-plan');
    const accActivation = document.getElementById('account-activation');
    const accExpiry = document.getElementById('account-expiry');
    const accStatus = document.getElementById('account-status');
    const btnTogglePassword = document.querySelector('.btn-toggle-password');

    // Customer Form Fields
    const custId = document.getElementById('customer-id');
    const custName = document.getElementById('customer-name');
    const custPhone = document.getElementById('customer-phone');
    const custSubscriptionsList = document.getElementById('customer-subscriptions-list');
    const btnAddSubscription = document.getElementById('btn-add-subscription');

    // WhatsApp Sync DOM Elements
    const waStatusText = document.getElementById('wa-status-text');
    const waNewLabel = document.getElementById('wa-new-label');
    const waNewRole = document.getElementById('wa-new-role');
    const btnWaConnect = document.getElementById('btn-wa-connect');
    const waInstancesList = document.getElementById('wa-instances-list');
    const waLabelFilter = document.getElementById('wa-label-filter');
    const btnWaResetOffset = document.getElementById('btn-wa-reset-offset');
    const btnWaApproveAll = document.getElementById('btn-wa-approve-all');
    const btnWaRejectAll = document.getElementById('btn-wa-reject-all');
    const waSuggestionsTableList = document.getElementById('wa-suggestions-table-list');
    const waSuggestionsEmpty = document.getElementById('wa-suggestions-empty');
    const waSuggestionsCount = document.getElementById('wa-suggestions-count');
    const btnWaRecentChats = document.getElementById('btn-wa-recent-chats');
    const modalWaRecentChats = document.getElementById('modal-wa-recent-chats');
    const waRecentDefaultPlan = document.getElementById('wa-recent-default-plan');
    const btnWaRecentApplyPlan = document.getElementById('btn-wa-recent-apply-plan');
    const waRecentSelectAll = document.getElementById('wa-recent-select-all');
    const waRecentChatsList = document.getElementById('wa-recent-chats-list');
    const btnWaRecentImport = document.getElementById('btn-wa-recent-import');
    let waInstances = [];
    let waPollTimer = null;
    let waSyncOffset = 0;
    let waSyncRunning = false;
    let waSyncStopRequested = false;

    // Bulk Import Accounts Modal DOM Elements
    const modalImportAccounts = document.getElementById('modal-import-accounts');
    const btnOpenModalImportAccounts = document.getElementById('btn-open-modal-import-accounts');
    const formImportAccounts = document.getElementById('form-import-accounts');
    const importAccountsPlan = document.getElementById('import-accounts-plan');
    const importAccountsActivation = document.getElementById('import-accounts-activation');
    const importAccountsExpiry = document.getElementById('import-accounts-expiry');
    const importAccountsText = document.getElementById('import-accounts-text');
    const importAccountsPreview = document.getElementById('import-accounts-preview');

    // Renewal Modal DOM Elements
    const modalSendRenewal = document.getElementById('modal-send-renewal');
    const renewalCustomerInfo = document.getElementById('renewal-customer-info');
    const renewalInstanceSelect = document.getElementById('renewal-instance-select');
    const renewalTemplateSelect = document.getElementById('renewal-template-select');
    const renewalPixPreview = document.getElementById('renewal-pix-preview');
    const renewalMessageText = document.getElementById('renewal-message-text');
    const btnConfirmSendRenewal = document.getElementById('btn-confirm-send-renewal');
    const btnRenewalWaFallback = document.getElementById('btn-renewal-wa-fallback');
    let activeRenewalTarget = null;

    // Dashboard Stats
    const statActiveCount = document.getElementById('stat-active-count');
    const statWarningCount = document.getElementById('stat-warning-count');
    const statExpiredCount = document.getElementById('stat-expired-count');
    const statCustomersCount = document.getElementById('stat-customers-count');
    const upcomingExpirationsList = document.getElementById('upcoming-expirations-list');
    const dashboardEmptyAlerts = document.getElementById('dashboard-empty-alerts');
    const tableUpcomingExpirations = document.getElementById('table-upcoming-expirations');

    // Filters
    const searchAccounts = document.getElementById('search-accounts');
    const filterPlatform = document.getElementById('filter-platform');
    const filterStatus = document.getElementById('filter-status');
    const accountsTableList = document.getElementById('accounts-table-list');
    const accountsEmptyState = document.getElementById('accounts-empty-state');

    const searchCustomers = document.getElementById('search-customers');
    const filterCustomerStatus = document.getElementById('filter-customer-status');
    const btnMatchAccountsWhatsapp = document.getElementById('btn-match-accounts-whatsapp');
    const btnDeleteAllCustomers = document.getElementById('btn-delete-all-customers');
    const customersTableList = document.getElementById('customers-table-list');
    const customersEmptyState = document.getElementById('customers-empty-state');

    // Renew Customer Contract Modal
    const modalRenewContract = document.getElementById('modal-renew-contract');
    const renewContractCustomerName = document.getElementById('renew-contract-customer-name');
    const renewContractSubSelect = document.getElementById('renew-contract-sub-select');
    const renewContractDays = document.getElementById('renew-contract-days');
    const renewContractValue = document.getElementById('renew-contract-value');
    const renewContractFinance = document.getElementById('renew-contract-finance');
    const btnConfirmRenewContract = document.getElementById('btn-confirm-renew-contract');
    let activeRenewContractCust = null;

    // Integrated Finance Tab
    const finForm = document.getElementById('fin-form');
    const finSale = document.getElementById('fin-sale');
    const finExpense = document.getElementById('fin-expense');
    const finDesc = document.getElementById('fin-desc');
    const finDate = document.getElementById('fin-date');
    const finSearch = document.getElementById('fin-search');
    const finTotalSales = document.getElementById('fin-total-sales');
    const finTotalExpenses = document.getElementById('fin-total-expenses');
    const finNetProfit = document.getElementById('fin-net-profit');
    const finTableList = document.getElementById('fin-table-list');
    const finEmptyState = document.getElementById('fin-empty-state');
    const finChartCanvas = document.getElementById('fin-chart');
    const settingsPixKey = document.getElementById('settings-pix-key');
    const btnSavePixKey = document.getElementById('btn-save-pix-key');
    let financeTransactions = [];
    let finChartInstance = null;
    let defaultPixKey = localStorage.getItem(`sm_pix_key_${username || 'default'}`) || '';

    const PLAN_CATALOG = [
        { name: 'Netflix Premium 4K (Tela)', price: 8.00, days: 30 },
        { name: 'Apple TV (Tela)', price: 2.00, days: 30 },
        { name: 'Apple TV + MLS (Tela)', price: 3.00, days: 30 },
        { name: 'Canva Premium (No seu e-mail)', price: 2.00, days: 30 },
        { name: 'Crunchyroll Mega Fan (Tela)', price: 3.00, days: 30 },
        { name: 'ChatGPT Go (1 Acesso)', price: 8.00, days: 30 },
        { name: 'ChatGPT Go (No seu e-mail)', price: 12.00, days: 30 },
        { name: 'CapCut Mensal (1 Acesso)', price: 9.00, days: 30 },
        { name: 'Disney Premium (Tela)', price: 5.00, days: 30 },
        { name: 'Duolingo Plano Max (1 Acesso)', price: 5.00, days: 30 },
        { name: 'Spotify Premium 3 Meses (1 Acesso)', price: 8.00, days: 90 },
        { name: 'Deezer Individual', price: 3.00, days: 30 },
        { name: 'YouTube Premium 1 Mês (No meu e-mail)', price: 7.00, days: 30 },
        { name: 'YouTube Premium 1 Mês (No seu e-mail)', price: 5.00, days: 30 },
        { name: 'HBO Max c/ Anúncio (Tela)', price: 2.00, days: 30 },
        { name: 'HBO Max (Tela)', price: 4.00, days: 30 },
        { name: 'HBO Max Platinum (Tela)', price: 5.00, days: 30 },
        { name: 'Paramount Plus + UFC Pass (Tela)', price: 3.00, days: 30 },
        { name: 'Sky+ Completa (Tela)', price: 9.00, days: 30 },
        { name: 'Prime Video (Tela)', price: 3.00, days: 30 },
        { name: 'Prime + Premiere + NBA + Paramount + NFL', price: 10.00, days: 30 },
        { name: 'Prime Video s/ Anúncio (Tela)', price: 5.00, days: 30 },
        { name: 'Prime Video + Paramount (Tela)', price: 7.00, days: 30 },
        { name: 'Prime + HBO Max (Tela)', price: 7.00, days: 30 },
        { name: 'Prime Video + HBO Max + Paramount (Tela)', price: 8.00, days: 30 },
        { name: 'Prime Video + Max + Paramount + Premiere (Tela)', price: 12.00, days: 30 },
        { name: 'Prime Video + Premiere (Tela)', price: 6.00, days: 30 },
        { name: 'Prime Video + 10 Adicionais (Tela)', price: 15.00, days: 30 },
        { name: 'Prime Video + NBA + NFL (Tela)', price: 5.00, days: 30 },
        { name: 'Premiere (Tela)', price: 4.00, days: 30 },
        { name: 'Telecine (Tela)', price: 3.00, days: 30 },
        { name: 'Globoplay + Canais (Tela)', price: 3.00, days: 30 },
        { name: 'Globoplay + Canais + Telecine (Tela)', price: 5.00, days: 30 },
        { name: 'Globoplay + Canais + Premiere (Tela)', price: 6.00, days: 30 },
        { name: 'Globoplay + Cns + Telecine + Premiere (Tela)', price: 8.00, days: 30 },
        { name: 'Globoplay Completa (Tela)', price: 10.00, days: 30 },
        { name: 'Claro TV (Tela)', price: 2.00, days: 30 },
        { name: 'Claro TV + HBO Max (Tela)', price: 3.00, days: 30 },
        { name: 'Claro TV + Paramount (Tela)', price: 6.00, days: 30 },
        { name: 'Claro TV + Premiere (Tela)', price: 5.00, days: 30 },
        { name: 'Claro TV + HBO Max + Premiere (Tela)', price: 6.00, days: 30 },
        { name: 'Claro TV + Telecine + Premiere (Tela)', price: 6.00, days: 30 },
        { name: 'Claro TV + Completa (Tela)', price: 10.00, days: 30 },
        { name: 'IPTV 1 Mês (2 Acessos)', price: 8.00, days: 30 },
        { name: 'IPTV 3 Meses (2 Acessos)', price: 15.00, days: 90 },
        { name: 'IPTV 6 Meses (2 Acessos)', price: 25.00, days: 180 },
        { name: 'IPTV Anual (2 Acessos)', price: 30.00, days: 365 },
        { name: 'UniTV Mensal (Código)', price: 15.00, days: 30 },
        { name: 'UniTV Mensal (Usuário e Senha)', price: 15.00, days: 30 },
        { name: 'Viki Rakuten Plus (Tela)', price: 4.00, days: 30 },
        { name: 'TV Express Mensal (Código)', price: 15.00, days: 30 },
        { name: 'Looke Filmes (Tela)', price: 5.00, days: 30 },
        { name: 'Mubi (Tela)', price: 5.00, days: 30 },
        { name: 'ReelShort (1 Acesso)', price: 15.00, days: 30 },
        { name: 'YouCine (Tela)', price: 15.00, days: 30 },
        { name: 'Kocowa Doramas (Tela)', price: 7.00, days: 30 },
        { name: 'Vivo Play (Tela)', price: 5.00, days: 30 },
        { name: 'Vivo Play Completa (Tela)', price: 7.00, days: 30 },
        { name: 'Zapping Completa (Tela)', price: 10.00, days: 30 },
        { name: 'Tufos (1 Acesso)', price: 5.00, days: 30 },
        { name: 'Grupos de OnlyFans e Privacy (1 Acesso)', price: 5.00, days: 30 },
        { name: 'Brasil Paralelo (Tela)', price: 5.00, days: 30 },
        { name: 'Picsart (1 Acesso)', price: 5.00, days: 30 },
        { name: 'RecordPlus (Tela)', price: 5.00, days: 30 },
        { name: 'Combate (Tela)', price: 3.00, days: 30 }
    ];

    function populatePlanCatalogDatalist() {
        const dl = document.getElementById('plan-catalog-datalist');
        if (!dl) return;
        dl.innerHTML = PLAN_CATALOG.map(p => `<option value="${p.name}">`).join('');
    }

    function addDaysToDateIso(dateIso, days) {
        const base = dateIso || getLocalTodayDate();
        const d = new Date(`${base}T12:00:00Z`);
        d.setUTCDate(d.getUTCDate() + days);
        return d.toISOString().slice(0, 10);
    }

    function parseDaysFromCategoryText(catText) {
        const lower = String(catText || '').toLowerCase();
        if (lower.includes('365') || lower.includes('anual') || lower.includes('1 ano')) return 365;
        if (lower.includes('180') || lower.includes('semestral') || lower.includes('6 mes')) return 180;
        if (lower.includes('90') || lower.includes('trimestral') || lower.includes('3 mes')) return 90;
        if (lower.includes('30') || lower.includes('mensal') || lower.includes('1 mes') || lower.includes('1 mês')) return 30;
        return null;
    }

    function attachCatalogAutoFill(serviceInput, categoryInput, valueInput, purchaseInput, dueInput) {
        if (serviceInput) {
            serviceInput.setAttribute('list', 'plan-catalog-datalist');
            serviceInput.addEventListener('change', () => {
                const match = PLAN_CATALOG.find(p => p.name.toLowerCase() === serviceInput.value.trim().toLowerCase());
                if (match) {
                    if (valueInput && match.price > 0) valueInput.value = match.price;
                    if (categoryInput) {
                        categoryInput.value = match.days === 365 ? 'Anual (365d)' : match.days === 180 ? 'Semestral (180d)' : match.days === 90 ? 'Trimestral (90d)' : 'Mensal (30d)';
                    }
                    if (dueInput) {
                        dueInput.value = addDaysToDateIso(purchaseInput?.value, match.days);
                    }
                }
            });
        }
        if (categoryInput) {
            categoryInput.setAttribute('list', 'plan-period-datalist');
            categoryInput.addEventListener('change', () => {
                const days = parseDaysFromCategoryText(categoryInput.value);
                if (days && dueInput) {
                    dueInput.value = addDaysToDateIso(purchaseInput?.value, days);
                }
            });
        }
    }

    // --- Initialization ---
    initApp();

    function initApp() {
        // Set welcome message
        const welcomeEl = document.getElementById('user-welcome');
        if (welcomeEl && username) {
            welcomeEl.textContent = `Olá, ${username}`;
        }

        // Set current date in header
        updateHeaderDate();

        // Setup theme
        initTheme();

        // Setup navigation tabs
        setupNavigation();

        // Setup modals triggers
        setupModals();

        // Populate forms date fields defaults
        accActivation.value = getLocalTodayDate();
        accExpiry.value = getExpiryDefaultDate();

        // Platform dropdown listener to show "other" input
        accPlatform.addEventListener('change', handlePlatformChange);

        // Password visibility toggler
        btnTogglePassword.addEventListener('click', togglePasswordVisibility);

        // Filters listeners
        searchAccounts.addEventListener('input', updateAccountsTab);
        filterPlatform.addEventListener('change', updateAccountsTab);
        filterStatus.addEventListener('change', updateAccountsTab);
        searchCustomers.addEventListener('input', updateCustomersTab);
        if (filterCustomerStatus) {
            filterCustomerStatus.addEventListener('change', updateCustomersTab);
        }

        // Core UI Update (Loads from local database with localStorage fallback)
        loadAllData();
        loadFinanceTransactions();
        populatePlanCatalogDatalist();
        loadWhatsappStatus();
        setupWhatsappTab();
        setupRenewalModal();
        setupRenewContractModal();
        setupFinanceTab();

        // Lucide
        if (window.lucide) {
            lucide.createIcons();
        }

        if (btnLogout) {
            btnLogout.addEventListener('click', handleLogout);
        }
        if (btnExport) {
            btnExport.addEventListener('click', exportBackup);
        }
        if (btnImportTrigger) {
            btnImportTrigger.addEventListener('click', () => inputImport.click());
        }
        if (inputImport) {
            inputImport.addEventListener('change', importBackup);
        }

        // Set up Notifications toggle and handlers
        if (btnNotifications) {
            btnNotifications.addEventListener('click', toggleNotificationsDropdown);
        }
        if (btnNewMessage) {
            btnNewMessage.addEventListener('click', openMessageModal);
        }
        if (btnCloseMessageModal) {
            btnCloseMessageModal.addEventListener('click', closeMessageModal);
        }
        if (btnCancelMessage) {
            btnCancelMessage.addEventListener('click', closeMessageModal);
        }
        if (formSendMessage) {
            formSendMessage.addEventListener('submit', handleSendMessageSubmit);
        }
        
        loadNotifications();
        setInterval(loadNotifications, 30000); // Poll every 30 seconds
        
        document.addEventListener('click', (e) => {
            if (notificationsDropdown && btnNotifications && 
                !notificationsDropdown.contains(e.target) && 
                !btnNotifications.contains(e.target)) {
                notificationsDropdown.style.display = 'none';
            }
        });
    }

    function handleLogout() {
        localStorage.removeItem('financadia_token');
        localStorage.removeItem('financadia_username');
        window.location.href = '/login.html';
    }

    function exportBackup() {
        const backupData = { accounts, customers };
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", dataStr);
        downloadAnchor.setAttribute("download", `streaming_backup_${new Date().toISOString().split('T')[0]}.json`);
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
    }

    function importBackup(e) {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async function(event) {
            try {
                const importedData = JSON.parse(event.target.result);
                if (importedData && Array.isArray(importedData.accounts) && Array.isArray(importedData.customers)) {
                    if (confirm(`Tem certeza que deseja importar ${importedData.accounts.length} contas e ${importedData.customers.length} clientes? Isso substituirá seus registros atuais.`)) {
                        accounts = importedData.accounts;
                        customers = importedData.customers;
                        await saveAccounts();
                        await saveCustomers();
                        updateUI();
                        alert("Backup importado e sincronizado com sucesso!");
                    }
                } else {
                    alert("Formato de backup inválido. O arquivo deve conter contas e clientes.");
                }
            } catch (err) {
                alert("Erro ao ler o arquivo de backup: " + err.message);
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    }

    // --- Notifications and Messaging Logic ---
    let notifications = [];

    function toggleNotificationsDropdown() {
        if (!notificationsDropdown) return;
        const isHidden = notificationsDropdown.style.display === 'none' || notificationsDropdown.style.display === '';
        notificationsDropdown.style.display = isHidden ? 'flex' : 'none';
        
        // Mark all loaded notifications as read when opening dropdown
        if (isHidden) {
            notifications.forEach(n => {
                if (!n.isRead) {
                    markNotificationAsRead(n.id);
                }
            });
        }
    }

    function openMessageModal() {
        if (notificationsDropdown) notificationsDropdown.style.display = 'none';
        if (modalMessage) {
            modalMessage.style.display = 'flex';
            setTimeout(() => modalMessage.classList.add('active'), 10);
        }
        loadUsers();
    }

    function closeMessageModal() {
        if (modalMessage) {
            modalMessage.classList.remove('active');
            setTimeout(() => modalMessage.style.display = 'none', 200);
        }
        if (formSendMessage) formSendMessage.reset();
    }

    async function loadUsers() {
        try {
            const res = await fetch('/api/users', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error(await res.text());
            const usersList = await res.json();
            
            if (msgRecipient) {
                msgRecipient.innerHTML = '<option value="" disabled selected>Selecione um usuário...</option>';
                usersList.forEach(u => {
                    const opt = document.createElement('option');
                    opt.value = u.id;
                    opt.textContent = u.username;
                    msgRecipient.appendChild(opt);
                });
            }
        } catch (err) {
            console.error("Erro ao carregar usuários:", err);
        }
    }

    function getCustomerSubscriptions(cust) {
        if (Array.isArray(cust.subscriptions) && cust.subscriptions.length > 0) {
            return cust.subscriptions;
        }
        return [{
            id: `${cust.id}_default`,
            accountId: cust.accountId || '',
            streamingService: cust.streamingService || '',
            category: cust.category || '',
            planValue: cust.planValue || 0,
            purchaseDate: cust.purchaseDate || cust.startDate || '',
            dueDate: cust.dueDate || ''
        }];
    }

    function getExpiringClientAlerts() {
        const alerts = [];
        customers.forEach(cust => {
            const subs = getCustomerSubscriptions(cust);
            subs.forEach(sub => {
                const acc = accounts.find(a => a.id == sub.accountId);
                const dueDate = sub.dueDate || (acc ? acc.expiryDate : '');
                if (!dueDate) return;
                const daysLeft = getDaysDifference(dueDate);
                if (daysLeft <= 3 && daysLeft >= -14) {
                    const service = sub.streamingService || (acc ? acc.platform : 'Streaming');
                    alerts.push({ cust, sub, service, dueDate, daysLeft });
                }
            });
        });
        alerts.sort((a, b) => a.daysLeft - b.daysLeft);
        return alerts;
    }

    function renderNotificationsUI() {
        const expAlerts = getExpiringClientAlerts();
        const unreadCount = notifications.filter(n => !n.isRead).length + expAlerts.length;
        if (notificationBadge) {
            notificationBadge.style.display = unreadCount > 0 ? 'block' : 'none';
        }

        if (!notificationsList) return;
        if (notifications.length === 0 && expAlerts.length === 0) {
            notificationsList.innerHTML = `
                <div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 0.8rem;">
                    Nenhuma notificação ou vencimento próximo.
                </div>
            `;
            return;
        }

        notificationsList.innerHTML = '';

        expAlerts.forEach(alert => {
            const label = alert.daysLeft < 0
                ? `Venceu há ${Math.abs(alert.daysLeft)}d`
                : (alert.daysLeft === 0 ? 'Vence HOJE' : `Vence em ${alert.daysLeft}d`);
            const badgeColor = alert.daysLeft <= 0 ? '#ef4444' : '#f59e0b';

            const item = document.createElement('div');
            item.className = 'notification-item';
            item.style.cssText = 'padding: 12px 16px; border-bottom: 1px solid var(--border-color); background-color: rgba(245, 158, 11, 0.06); display: flex; flex-direction: column; gap: 6px;';
            item.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                    <span style="font-size: 0.8rem; font-weight: 700; color: var(--text-primary);">${alert.cust.name} — ${alert.service}</span>
                    <span style="font-size: 0.72rem; font-weight: 700; color: ${badgeColor};">${label}</span>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                    <span style="font-size: 0.75rem; color: var(--text-secondary);">Vencimento: ${formatDateBR(alert.dueDate)}</span>
                    ${alert.cust.phone ? `<button type="button" class="btn-notif-renew" style="font-size: 0.72rem; padding: 3px 8px; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-primary); color: var(--text-primary); cursor: pointer;">Enviar Renovação</button>` : ''}
                </div>
            `;
            const btnRenew = item.querySelector('.btn-notif-renew');
            if (btnRenew) {
                btnRenew.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (notificationsDropdown) notificationsDropdown.style.display = 'none';
                    openRenewalModal(alert.cust, alert.sub);
                });
            }
            notificationsList.appendChild(item);
        });

        notifications.forEach(n => {
            const dateStr = new Date(n.createdAt).toLocaleDateString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit'
            });
            const unreadBg = n.isRead ? 'transparent' : 'rgba(59, 130, 246, 0.05)';
            const unreadDot = n.isRead ? '' : '<span style="width: 8px; height: 8px; background-color: var(--accent-primary); border-radius: 50%; display: inline-block;"></span>';
            const div = document.createElement('div');
            div.className = 'notification-item';
            div.style.cssText = `padding: 12px 16px; border-bottom: 1px solid var(--border-color); background-color: ${unreadBg}; display: flex; flex-direction: column; gap: 4px;`;
            div.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                    <span style="font-size: 0.8rem; font-weight: 700; color: var(--text-primary); display: flex; align-items: center; gap: 6px;">
                        ${unreadDot} ${n.senderUsername}
                    </span>
                    <span style="font-size: 0.7rem; color: var(--text-muted);">${dateStr}</span>
                </div>
                <p style="margin: 0; font-size: 0.8rem; color: var(--text-secondary); line-height: 1.4; word-break: break-word;">
                    ${n.message}
                </p>
            `;
            notificationsList.appendChild(div);
        });
    }

    async function loadNotifications() {
        try {
            const res = await fetch('/api/notifications', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error(await res.text());
            notifications = await res.json();
            renderNotificationsUI();
        } catch (err) {
            console.error("Erro ao carregar notificações:", err);
            renderNotificationsUI();
        }
    }

    async function handleSendMessageSubmit(e) {
        e.preventDefault();
        const receiverId = msgRecipient.value;
        const messageText = msgText.value.trim();

        if (!receiverId || !messageText) return;

        try {
            const res = await fetch('/api/notifications', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ receiverId, message: messageText })
            });

            if (!res.ok) throw new Error(await res.text());
            
            alert("Mensagem enviada com sucesso!");
            closeMessageModal();
        } catch (err) {
            alert("Erro ao enviar mensagem: " + err.message);
        }
    }

    async function markNotificationAsRead(id) {
        try {
            await fetch(`/api/notifications/${id}/read`, {
                method: 'PATCH',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const n = notifications.find(notif => notif.id === id);
            if (n) n.isRead = true;
            
            const unreadCount = notifications.filter(notif => !notif.isRead).length;
            if (notificationBadge && unreadCount === 0) {
                notificationBadge.style.display = 'none';
            }
        } catch (err) {
            console.error("Erro ao marcar como lida:", err);
        }
    }

    // --- Date Helpers ---
    function getLocalTodayDate() {
        const localDate = new Date();
        const year = localDate.getFullYear();
        const month = String(localDate.getMonth() + 1).padStart(2, '0');
        const day = String(localDate.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function getExpiryDefaultDate() {
        const localDate = new Date();
        localDate.setDate(localDate.getDate() + 30); // 30 days from now
        const year = localDate.getFullYear();
        const month = String(localDate.getMonth() + 1).padStart(2, '0');
        const day = String(localDate.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function updateHeaderDate() {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        headerDate.textContent = new Date().toLocaleDateString('pt-BR', options);
    }

    function formatDateBR(dateStr) {
        if (!dateStr) return '';
        const [year, month, day] = dateStr.split('-');
        return `${day}/${month}/${year}`;
    }

    function getDaysDifference(dateStr) {
        if (!dateStr) return 0;
        const today = new Date(getLocalTodayDate());
        const target = new Date(dateStr);
        // Reset time parts to check purely calendar days
        today.setHours(0, 0, 0, 0);
        target.setHours(0, 0, 0, 0);
        
        const diffTime = target - today;
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    }

    // --- Dynamic Status Calculator ---
    function getAccountStatus(acc) {
        if (typeof acc === 'string') {
            const diff = getDaysDifference(acc);
            if (diff < 0) return 'expired';
            if (diff <= 3) return 'warning';
            return 'active';
        }
        if (!acc) return 'active';
        if (acc.status) return acc.status;
        const diff = getDaysDifference(acc.expiryDate);
        if (diff < 0) return 'expired';
        if (diff <= 3) return 'warning';
        return 'active';
    }

    function getStatusLabel(status) {
        if (status === 'active') return 'Ativa';
        if (status === 'warning') return 'Vence em breve';
        return 'Vencida / Suspensa';
    }

    // --- Theme Manager ---
    function initTheme() {
        const savedTheme = localStorage.getItem('streammanager_theme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
    }

    themeToggle.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('streammanager_theme', newTheme);
    });

    // --- Navigation Tabs ---
    function setupNavigation() {
        navLinks.forEach(link => {
            link.addEventListener('click', () => {
                const targetTab = link.getAttribute('data-tab');
                
                // Toggle links
                navLinks.forEach(nl => nl.classList.remove('active'));
                link.classList.add('active');

                // Toggle panels
                tabPanels.forEach(panel => panel.classList.remove('active'));
                document.getElementById(targetTab).classList.add('active');

                activeTab = targetTab;
                
                // Update title
                if (targetTab === 'tab-dashboard') pageTitle.textContent = 'Painel Principal';
                else if (targetTab === 'tab-accounts') pageTitle.textContent = 'Contas e Telas';
                else if (targetTab === 'tab-customers') pageTitle.textContent = 'Clientes';
                else if (targetTab === 'tab-whatsapp') {
                    pageTitle.textContent = 'WhatsApp Sync';
                    loadWhatsappStatus();
                    loadWhatsappSuggestions();
                } else if (targetTab === 'tab-finance') {
                    pageTitle.textContent = 'Controle Financeiro';
                    renderFinanceTab();
                }

                // Refresh tab content
                updateUI();
            });
        });
    }

    // --- Modals Manager ---
    function setupModals() {
        // Open Modal Account (Add mode)
        btnOpenModalAccount.addEventListener('click', () => {
            formAccount.reset();
            accId.value = '';
            accCustomPlatformGroup.classList.add('hidden');
            document.getElementById('modal-account-title').textContent = 'Cadastrar Nova Conta';
            accActivation.value = getLocalTodayDate();
            accExpiry.value = getExpiryDefaultDate();
            if (accStatus) accStatus.value = 'active';
            modalAccount.classList.add('active');
        });

        // Open Modal Customer (Add mode)
        btnOpenModalCustomer.addEventListener('click', () => {
            formCustomer.reset();
            custId.value = '';
            document.getElementById('modal-customer-title').textContent = 'Cadastrar Novo Cliente';
            renderCustomerSubscriptionsEditor([{
                id: `sub_${Date.now()}`,
                accountId: '',
                streamingService: '',
                category: '',
                planValue: '',
                purchaseDate: getLocalTodayDate(),
                dueDate: getExpiryDefaultDate()
            }]);
            modalCustomer.classList.add('active');
        });

        if (btnAddSubscription) {
            btnAddSubscription.addEventListener('click', () => {
                appendSubscriptionRow({
                    id: `sub_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                    accountId: '',
                    streamingService: '',
                    category: '',
                    planValue: '',
                    purchaseDate: getLocalTodayDate(),
                    dueDate: getExpiryDefaultDate()
                });
            });
        }

        // Open Modal Bulk Import Accounts
        if (btnOpenModalImportAccounts && modalImportAccounts) {
            btnOpenModalImportAccounts.addEventListener('click', () => {
                if (formImportAccounts) formImportAccounts.reset();
                if (importAccountsPlan) importAccountsPlan.value = 'Mensal';
                if (importAccountsActivation) importAccountsActivation.value = getLocalTodayDate();
                if (importAccountsExpiry) importAccountsExpiry.value = getExpiryDefaultDate();
                if (importAccountsPreview) importAccountsPreview.textContent = '0 conta(s) detectada(s).';
                modalImportAccounts.classList.add('active');
            });
        }

        if (importAccountsText) {
            importAccountsText.addEventListener('input', () => {
                const parsed = parseBulkAccountsText(importAccountsText.value);
                const categories = new Set(parsed.map(p => p.platform));
                if (importAccountsPreview) {
                    importAccountsPreview.textContent = `${parsed.length} conta(s) detectada(s) em ${categories.size} categoria(s).`;
                }
            });
        }

        if (formImportAccounts) {
            formImportAccounts.addEventListener('submit', handleBulkImportAccountsSubmit);
        }

        // Close Modals
        btnCloseModals.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                modalAccount.classList.remove('active');
                modalCustomer.classList.remove('active');
                if (modalImportAccounts) modalImportAccounts.classList.remove('active');
                if (modalSendRenewal) modalSendRenewal.classList.remove('active');
                if (modalRenewContract) modalRenewContract.classList.remove('active');
            });
        });

        // Close on overlay click
        [modalAccount, modalCustomer, modalImportAccounts, modalSendRenewal, modalRenewContract].filter(Boolean).forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    modal.classList.remove('active');
                }
            });
        });

        // Form Account submit
        formAccount.addEventListener('submit', handleAccountSubmit);

        // Form Customer submit
        formCustomer.addEventListener('submit', handleCustomerSubmit);
    }

    function handlePlatformChange() {
        if (accPlatform.value === 'Outra') {
            accCustomPlatformGroup.classList.remove('hidden');
            accCustomPlatformInput.setAttribute('required', 'true');
        } else {
            accCustomPlatformGroup.classList.add('hidden');
            accCustomPlatformInput.removeAttribute('required');
        }
    }

    function togglePasswordVisibility() {
        const type = accPassword.getAttribute('type') === 'password' ? 'text' : 'password';
        accPassword.setAttribute('type', type);
        
        const icon = btnTogglePassword.querySelector('i');
        if (type === 'text') {
            icon.setAttribute('data-lucide', 'eye-off');
        } else {
            icon.setAttribute('data-lucide', 'eye');
        }
        if (window.lucide) {
            lucide.createIcons();
        }
    }

    // Build options HTML for accounts dropdown (1 account can be linked to multiple customers)
    function buildAccountOptionsHTML(selectedAccId = '') {
        let html = '<option value="">-- Nenhuma conta vinculada --</option>';
        accounts.forEach(acc => {
            const status = getAccountStatus(acc);
            if (status !== 'expired' || acc.id == selectedAccId) {
                const daysLeft = getDaysDifference(acc.expiryDate);
                const statusStr = daysLeft < 0 ? 'VENCIDA' : `${daysLeft}d restantes`;
                const selected = acc.id == selectedAccId ? 'selected' : '';
                html += `<option value="${acc.id}" ${selected}>${acc.platform} - ${acc.email} (${acc.plan} | ${statusStr})</option>`;
            }
        });
        return html;
    }

    function appendSubscriptionRow(sub) {
        if (!custSubscriptionsList) return;
        const row = document.createElement('div');
        row.className = 'subscription-editor-row';
        row.dataset.subId = sub.id || `sub_${Date.now()}`;
        row.style.cssText = 'padding: 0.75rem; border: 1px solid var(--border-color); border-radius: 8px; background: var(--bg-primary); display: flex; flex-direction: column; gap: 0.5rem;';
        row.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;">
                <select class="sub-account-select" style="flex: 1;">
                    ${buildAccountOptionsHTML(sub.accountId)}
                </select>
                <button type="button" class="btn-remove-sub btn-table-action" title="Remover conta" style="color: #ef4444;">
                    <i data-lucide="trash-2"></i>
                </button>
            </div>
            <div class="form-row" style="gap: 0.5rem;">
                <input type="text" class="sub-streaming-input" placeholder="Streaming (Ex: Netflix)" value="${(sub.streamingService || '').replace(/"/g, '&quot;')}" style="flex: 1;">
                <input type="text" class="sub-category-input" placeholder="Categoria (Ex: Mensal)" value="${(sub.category || '').replace(/"/g, '&quot;')}" style="flex: 1;">
                <input type="number" step="0.01" min="0" class="sub-value-input" placeholder="Valor (R$)" value="${sub.planValue || ''}" style="width: 95px;">
            </div>
            <div class="form-row" style="gap: 0.5rem;">
                <div style="flex: 1;">
                    <small style="color: var(--text-muted); font-size: 0.72rem;">Compra</small>
                    <input type="date" class="sub-purchase-input" value="${sub.purchaseDate || ''}" style="width: 100%;">
                </div>
                <div style="flex: 1;">
                    <small style="color: var(--text-muted); font-size: 0.72rem;">Vencimento Contrato</small>
                    <input type="date" class="sub-due-input" value="${sub.dueDate || ''}" style="width: 100%;">
                </div>
            </div>
        `;
        row.querySelector('.btn-remove-sub').addEventListener('click', () => {
            if (custSubscriptionsList.querySelectorAll('.subscription-editor-row').length > 1) {
                row.remove();
            } else {
                alert('O cliente precisa ter pelo menos 1 linha de conta/assinatura.');
            }
        });
        attachCatalogAutoFill(
            row.querySelector('.sub-streaming-input'),
            row.querySelector('.sub-category-input'),
            row.querySelector('.sub-value-input'),
            row.querySelector('.sub-purchase-input'),
            row.querySelector('.sub-due-input')
        );
        custSubscriptionsList.appendChild(row);
        if (window.lucide) lucide.createIcons();
    }

    function renderCustomerSubscriptionsEditor(subs) {
        if (!custSubscriptionsList) return;
        custSubscriptionsList.innerHTML = '';
        subs.forEach(s => appendSubscriptionRow(s));
    }

    function parseBulkAccountsText(rawText) {
        const lines = String(rawText || '').split(/\r?\n/);
        const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
        let currentCategory = 'Outra';
        const results = [];

        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;

            const emails = line.match(emailRegex);
            if (!emails || emails.length === 0) {
                // Header / Category line (clean punctuation like ":", "-", "*")
                const cleanedCat = line.replace(/^[-*•#\s]+|[:\s-]+$/g, '').trim();
                if (cleanedCat) {
                    currentCategory = cleanedCat;
                }
                continue;
            }

            // Check if the line starts with "Category: email..."
            const firstEmailIdx = line.indexOf(emails[0]);
            if (firstEmailIdx > 0) {
                const prefix = line.slice(0, firstEmailIdx).replace(/[:|\-–—,\s]+$/g, '').trim();
                if (prefix && !prefix.includes('@')) {
                    currentCategory = prefix;
                }
            }

            emails.forEach(email => {
                // Optional password after ":" or "|" on single-email lines
                let password = '';
                if (emails.length === 1) {
                    const afterEmail = line.slice(line.indexOf(email) + email.length).trim();
                    const passMatch = afterEmail.match(/^[:|;\s]+([^\s,;]+)/);
                    if (passMatch) password = passMatch[1].trim();
                }
                results.push({
                    platform: currentCategory,
                    email: email.trim(),
                    password
                });
            });
        }
        return results;
    }

    async function handleBulkImportAccountsSubmit(e) {
        e.preventDefault();
        const parsed = parseBulkAccountsText(importAccountsText ? importAccountsText.value : '');
        if (parsed.length === 0) {
            alert('Nenhum e-mail válido encontrado no texto.');
            return;
        }

        const planVal = importAccountsPlan ? importAccountsPlan.value.trim() : 'Mensal';
        const activationVal = importAccountsActivation ? importAccountsActivation.value : getLocalTodayDate();
        const expiryVal = importAccountsExpiry ? importAccountsExpiry.value : getExpiryDefaultDate();

        let added = 0;
        let skipped = 0;
        const baseId = Date.now();

        parsed.forEach((item, idx) => {
            const exists = accounts.some(a =>
                a.email.toLowerCase() === item.email.toLowerCase()
                && a.platform.toLowerCase() === item.platform.toLowerCase()
            );
            if (exists) {
                skipped++;
                return;
            }
            accounts.push({
                id: baseId + idx,
                platform: item.platform,
                email: item.email,
                password: item.password || '',
                plan: planVal,
                activationDate: activationVal,
                expiryDate: expiryVal,
                status: 'active'
            });
            added++;
        });

        await saveAccounts();
        if (modalImportAccounts) modalImportAccounts.classList.remove('active');
        updateUI();
        alert(`Importação concluída: ${added} conta(s) adicionada(s)${skipped > 0 ? `, ${skipped} duplicada(s) ignorada(s)` : ''}.`);
    }

    // --- Submit Handlers ---
    function handleAccountSubmit(e) {
        e.preventDefault();

        let platformVal = accPlatform.value;
        if (platformVal === 'Outra') {
            platformVal = accCustomPlatformInput.value.trim() || 'Outra';
        }

        const emailVal = accEmail.value.trim();
        const passwordVal = accPassword.value.trim();
        const planVal = accPlan.value.trim();
        const activationVal = accActivation.value;
        const expiryVal = accExpiry.value;
        const statusVal = accStatus ? accStatus.value : 'active';
        const idVal = accId.value;

        if (idVal) {
            // Edit mode
            const index = accounts.findIndex(a => a.id == idVal);
            if (index !== -1) {
                accounts[index] = {
                    ...accounts[index],
                    platform: platformVal,
                    email: emailVal,
                    password: passwordVal,
                    plan: planVal,
                    activationDate: activationVal,
                    expiryDate: expiryVal,
                    status: statusVal
                };
            }
        } else {
            // Add mode
            const newAcc = {
                id: Date.now(),
                platform: platformVal,
                email: emailVal,
                password: passwordVal,
                plan: planVal,
                activationDate: activationVal,
                expiryDate: expiryVal,
                status: statusVal
            };
            accounts.push(newAcc);
        }

        saveAccounts();
        modalAccount.classList.remove('active');
        updateUI();
        renderNotificationsUI();
    }

    function normalizePhoneForMatch(phone) {
        let digits = String(phone || '').replace(/\D/g, '');
        if (digits.startsWith('55') && digits.length >= 12) {
            digits = digits.slice(2);
        }
        return digits;
    }

    function findCustomerByPhone(phone, excludeId = null) {
        const target = normalizePhoneForMatch(phone);
        if (!target) return null;
        return customers.find(c => {
            if (excludeId && c.id == excludeId) return false;
            const cNorm = normalizePhoneForMatch(c.phone);
            if (!cNorm) return false;
            if (cNorm === target) return true;
            return target.length >= 8 && cNorm.length >= 8 && cNorm.slice(-8) === target.slice(-8);
        }) || null;
    }

    function handleCustomerSubmit(e) {
        e.preventDefault();

        const nameVal = custName.value.trim();
        const phoneVal = custPhone.value.trim().replace(/\D/g, ''); // Keep only numbers
        const idVal = custId.value;

        if (phoneVal) {
            const duplicate = findCustomerByPhone(phoneVal, idVal || null);
            if (duplicate) {
                alert(`Já existe um cliente cadastrado com esse número (${duplicate.name}). Edite esse cliente para adicionar mais contas a ele.`);
                return;
            }
        }

        const rows = custSubscriptionsList
            ? Array.from(custSubscriptionsList.querySelectorAll('.subscription-editor-row'))
            : [];
        const subscriptions = rows.map(row => {
            const accountIdRaw = row.querySelector('.sub-account-select').value;
            return {
                id: row.dataset.subId || `sub_${Date.now()}`,
                accountId: accountIdRaw ? parseInt(accountIdRaw) : '',
                streamingService: row.querySelector('.sub-streaming-input').value.trim(),
                category: row.querySelector('.sub-category-input').value.trim(),
                planValue: parseFloat(row.querySelector('.sub-value-input').value) || 0,
                purchaseDate: row.querySelector('.sub-purchase-input').value,
                dueDate: row.querySelector('.sub-due-input').value
            };
        });

        const firstSub = subscriptions[0] || {};

        if (idVal) {
            const index = customers.findIndex(c => c.id == idVal);
            if (index !== -1) {
                customers[index] = {
                    ...customers[index],
                    name: nameVal,
                    phone: phoneVal,
                    accountId: firstSub.accountId || '',
                    streamingService: firstSub.streamingService || '',
                    category: firstSub.category || '',
                    planValue: firstSub.planValue || 0,
                    purchaseDate: firstSub.purchaseDate || '',
                    startDate: firstSub.purchaseDate || '',
                    dueDate: firstSub.dueDate || '',
                    subscriptions
                };
            }
        } else {
            const newCust = {
                id: Date.now(),
                name: nameVal,
                phone: phoneVal,
                accountId: firstSub.accountId || '',
                streamingService: firstSub.streamingService || '',
                category: firstSub.category || '',
                planValue: firstSub.planValue || 0,
                purchaseDate: firstSub.purchaseDate || '',
                startDate: firstSub.purchaseDate || '',
                dueDate: firstSub.dueDate || '',
                subscriptions
            };
            customers.push(newCust);
        }

        saveCustomers();
        modalCustomer.classList.remove('active');
        updateUI();
        renderNotificationsUI();
    }

    // --- Edit Mode Activators ---
    function startEditAccount(acc) {
        accId.value = acc.id;
        
        // Handle platform dropdown and custom text input
        const presetPlatforms = ['Netflix', 'Prime Video', 'Disney+', 'Max', 'Paramount+', 'Spotify', 'Youtube', 'Claro TV', 'Vivo Play', 'Globoplay', 'Sky+', 'IPTV'];
        if (presetPlatforms.includes(acc.platform)) {
            accPlatform.value = acc.platform;
            accCustomPlatformGroup.classList.add('hidden');
        } else {
            accPlatform.value = 'Outra';
            accCustomPlatformGroup.classList.remove('hidden');
            accCustomPlatformInput.value = acc.platform;
        }

        accEmail.value = acc.email;
        accPassword.value = acc.password;
        accPlan.value = acc.plan;
        accActivation.value = acc.activationDate;
        accExpiry.value = acc.expiryDate;
        if (accStatus) {
            accStatus.value = acc.status || getAccountStatus(acc);
        }

        document.getElementById('modal-account-title').textContent = 'Editar Conta';
        modalAccount.classList.add('active');
    }

    function startEditCustomer(cust) {
        custId.value = cust.id;
        custName.value = cust.name;
        custPhone.value = cust.phone;
        renderCustomerSubscriptionsEditor(getCustomerSubscriptions(cust));

        document.getElementById('modal-customer-title').textContent = 'Editar Cliente';
        modalCustomer.classList.add('active');
    }

    // --- Expiry Renewal (+30 days) ---
    function handleRenewAccount(accIdVal) {
        const index = accounts.findIndex(a => a.id == accIdVal);
        if (index !== -1) {
            const currentExpiry = accounts[index].expiryDate;
            const diffDays = getDaysDifference(currentExpiry);
            
            let baseDate = new Date();
            if (diffDays >= 0) {
                baseDate = new Date(currentExpiry);
            }
            
            baseDate.setDate(baseDate.getDate() + 30);
            
            const year = baseDate.getFullYear();
            const month = String(baseDate.getMonth() + 1).padStart(2, '0');
            const day = String(baseDate.getDate()).padStart(2, '0');
            
            accounts[index].expiryDate = `${year}-${month}-${day}`;
            accounts[index].status = 'active'; // Reset to active on renewal
            
            saveAccounts();
            updateUI();
        }
    }

    // --- Deletions ---
    function executeDeleteAccount(id) {
        // Unlink customers associated with this account
        customers.forEach((cust, index) => {
            if (cust.accountId == id) {
                customers[index].accountId = '';
            }
        });
        saveCustomers();

        accounts = accounts.filter(a => a.id != id);
        saveAccounts();
        updateUI();
        renderNotificationsUI();
    }

    function executeDeleteCustomer(id) {
        customers = customers.filter(c => c.id != id);
        saveCustomers();
        updateUI();
        renderNotificationsUI();
    }

    // --- Local Server and LocalStorage persistence ---
    // --- Local Server and LocalStorage persistence ---
    async function saveAccounts() {
        localStorage.setItem(LS_ACCOUNTS_KEY, JSON.stringify(accounts));
        try {
            const response = await fetch('/api/streaming/accounts', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(accounts)
            });
            if (response.status === 401) {
                handleLogout();
            }
        } catch (e) {
            console.warn("Could not save accounts to local database server:", e);
        }
    }

    async function saveCustomers() {
        localStorage.setItem(LS_CUSTOMERS_KEY, JSON.stringify(customers));
        try {
            const response = await fetch('/api/streaming/customers', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(customers)
            });
            if (response.status === 401) {
                handleLogout();
            }
        } catch (e) {
            console.warn("Could not save customers to local database server:", e);
        }
    }

    async function loadAllData() {
        try {
            // Fetch accounts
            const accRes = await fetch('/api/streaming/accounts', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            
            if (accRes.status === 401) {
                handleLogout();
                return;
            }

            let dbAccounts = [];
            if (accRes.ok) {
                dbAccounts = await accRes.json();
            } else {
                throw new Error("Accounts API failed");
            }

            // Fetch customers
            const custRes = await fetch('/api/streaming/customers', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (custRes.status === 401) {
                handleLogout();
                return;
            }

            let dbCustomers = [];
            if (custRes.ok) {
                dbCustomers = await custRes.json();
            } else {
                throw new Error("Customers API failed");
            }

            const localAccounts = JSON.parse(localStorage.getItem(LS_ACCOUNTS_KEY)) || [];
            const localCustomers = JSON.parse(localStorage.getItem(LS_CUSTOMERS_KEY)) || [];

            // Auto-migration only from this user's own scoped localStorage cache
            if (dbAccounts.length === 0 && dbCustomers.length === 0 && (localAccounts.length > 0 || localCustomers.length > 0)) {
                console.log("Migrating streaming accounts and customers from user localStorage to server...");
                accounts = localAccounts;
                customers = localCustomers;
                await saveAccounts();
                await saveCustomers();
            } else {
                accounts = dbAccounts;
                customers = dbCustomers;
                localStorage.setItem(LS_ACCOUNTS_KEY, JSON.stringify(accounts));
                localStorage.setItem(LS_CUSTOMERS_KEY, JSON.stringify(customers));
            }
        } catch (e) {
            console.warn("Server offline or error. Falling back to localStorage:", e);
            accounts = JSON.parse(localStorage.getItem(LS_ACCOUNTS_KEY)) || [];
            customers = JSON.parse(localStorage.getItem(LS_CUSTOMERS_KEY)) || [];
        }
        updateUI();
        renderNotificationsUI();
    }

    // --- UI Update Coordination ---
    function updateUI() {
        // Recalculate metrics
        let activeCount = 0;
        let warningCount = 0;
        let expiredCount = 0;

        accounts.forEach(acc => {
            const status = getAccountStatus(acc);
            if (status === 'active') activeCount++;
            else if (status === 'warning') warningCount++;
            else expiredCount++;
        });

        // Set metrics
        statActiveCount.textContent = activeCount;
        statWarningCount.textContent = warningCount;
        statExpiredCount.textContent = expiredCount;
        statCustomersCount.textContent = customers.length;

        // Render based on active tab
        if (activeTab === 'tab-dashboard') {
            updateDashboardTab();
        } else if (activeTab === 'tab-accounts') {
            updateAccountsTab();
        } else if (activeTab === 'tab-customers') {
            updateCustomersTab();
        }

        if (window.lucide) {
            lucide.createIcons();
        }
    }

    // --- Render Tab: Dashboard ---
    function updateDashboardTab() {
        upcomingExpirationsList.innerHTML = '';

        // Accounts that are either expired or warning (vencendo em breve)
        const alerts = accounts.filter(acc => {
            const status = getAccountStatus(acc);
            return status === 'expired' || status === 'warning';
        });

        // Sort by expiration days (ascending: oldest/soonest first)
        alerts.sort((a, b) => getDaysDifference(a.expiryDate) - getDaysDifference(b.expiryDate));

        if (alerts.length === 0) {
            tableUpcomingExpirations.classList.add('hidden');
            dashboardEmptyAlerts.classList.remove('hidden');
            return;
        }

        tableUpcomingExpirations.classList.remove('hidden');
        dashboardEmptyAlerts.classList.add('hidden');

        alerts.forEach(acc => {
            const status = getAccountStatus(acc);
            const daysLeft = getDaysDifference(acc.expiryDate);
            const client = customers.find(c => c.accountId == acc.id);
            const clientName = client ? client.name : '<span style="color: var(--status-active); font-weight: 600;">Disponível</span>';

            let daysText = '';
            if (daysLeft < 0) {
                daysText = `Vencido há ${Math.abs(daysLeft)}d`;
            } else if (daysLeft === 0) {
                daysText = 'Vence hoje';
            } else {
                daysText = `Vence em ${daysLeft}d`;
            }

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    <div class="platform-badge">
                        <span class="platform-icon ${getPlatformBgClass(acc.platform)}">${acc.platform[0]}</span>
                        ${acc.platform}
                    </div>
                </td>
                <td>${acc.email}</td>
                <td>${clientName}</td>
                <td>${acc.plan}</td>
                <td>${formatDateBR(acc.expiryDate)}</td>
                <td>
                    <span class="status-badge status-${status}">${daysText}</span>
                </td>
                <td>
                    <div class="table-actions">
                        <button class="btn-table-action btn-table-action-renew" title="Renovar (+30 dias)">
                            <i data-lucide="refresh-cw"></i>
                        </button>
                    </div>
                </td>
            `;

            // Action
            tr.querySelector('.btn-table-action-renew').addEventListener('click', () => handleRenewAccount(acc.id));

            upcomingExpirationsList.appendChild(tr);
        });
    }

    // --- Render Tab: Accounts ---
    function updateAccountsTab() {
        accountsTableList.innerHTML = '';
        const searchVal = searchAccounts.value.toLowerCase().trim();
        const platFilter = filterPlatform.value;
        const statusFilter = filterStatus.value;

        let filtered = accounts.filter(acc => {
            const status = getAccountStatus(acc);
            const client = customers.find(c => c.accountId == acc.id);
            const clientName = client ? client.name.toLowerCase() : '';

            // Search Filter
            const matchesSearch = 
                acc.email.toLowerCase().includes(searchVal) ||
                acc.platform.toLowerCase().includes(searchVal) ||
                acc.plan.toLowerCase().includes(searchVal) ||
                clientName.includes(searchVal);

            // Platform Filter
            const matchesPlatform = platFilter === 'all' || acc.platform === platFilter;

            // Status Filter
            let matchesStatus = true;
            if (statusFilter === 'active') matchesStatus = status === 'active';
            else if (statusFilter === 'warning') matchesStatus = status === 'warning';
            else if (statusFilter === 'expired') matchesStatus = status === 'expired';

            return matchesSearch && matchesPlatform && matchesStatus;
        });

        // Sort chronologically by expiry date
        filtered.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

        if (filtered.length === 0) {
            accountsEmptyState.classList.remove('hidden');
            return;
        }
        accountsEmptyState.classList.add('hidden');

        filtered.forEach(acc => {
            const status = getAccountStatus(acc);
            const linkedClients = customers.filter(c =>
                getCustomerSubscriptions(c).some(s => s.accountId == acc.id)
            );
            const clientName = linkedClients.length > 0
                ? linkedClients.map(c => c.name).join(', ')
                : '<span style="color: var(--status-active); font-weight: 600;">Disponível</span>';

            const tr = document.createElement('tr');
            tr.setAttribute('data-id', acc.id);
            
            tr.innerHTML = `
                <td>
                    <div class="platform-badge">
                        <span class="platform-icon ${getPlatformBgClass(acc.platform)}">${acc.platform[0]}</span>
                        ${acc.platform}
                    </div>
                </td>
                <td>
                    <div style="font-weight: 500;">${acc.email}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">
                        ${acc.password ? `Senha: <span class="pass-hidden" title="Passe o mouse para revelar">${acc.password}</span>` : 'Sem senha cadastrada'}
                    </div>
                </td>
                <td>${acc.plan}</td>
                <td>${clientName}</td>
                <td>${formatDateBR(acc.expiryDate)}</td>
                <td>
                    <span class="status-badge status-${status}">${getStatusLabel(status)}</span>
                </td>
                <td class="cell-actions-target">
                    <div class="table-actions">
                        <button class="btn-table-action btn-table-action-renew" title="Renovar (+30 dias)">
                            <i data-lucide="refresh-cw"></i>
                        </button>
                        <button class="btn-table-action btn-table-action-edit" title="Editar conta">
                            <i data-lucide="edit-2"></i>
                        </button>
                        <button class="btn-table-action btn-table-action-delete" title="Excluir conta">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </div>
                </td>
            `;

            // Actions setup
            tr.querySelector('.btn-table-action-renew').addEventListener('click', () => handleRenewAccount(acc.id));
            tr.querySelector('.btn-table-action-edit').addEventListener('click', () => startEditAccount(acc));
            
            // Delete with inline confirmation
            const btnDelete = tr.querySelector('.btn-table-action-delete');
            const btnEdit = tr.querySelector('.btn-table-action-edit');
            const btnRenew = tr.querySelector('.btn-table-action-renew');
            const actionsCell = tr.querySelector('.cell-actions-target');
            const actionsContainer = tr.querySelector('.table-actions');

            btnDelete.addEventListener('click', (e) => {
                e.stopPropagation();
                
                const confirmContainer = document.createElement('div');
                confirmContainer.className = 'confirm-actions-wrapper';
                confirmContainer.innerHTML = `
                    <span class="confirm-label">Excluir?</span>
                    <button type="button" class="btn-table-action btn-table-action-confirm-yes" title="Confirmar exclusão">
                        <i data-lucide="check"></i>
                    </button>
                    <button type="button" class="btn-table-action btn-table-action-confirm-no" title="Cancelar">
                        <i data-lucide="x"></i>
                    </button>
                `;
                
                actionsContainer.classList.add('hidden');
                actionsCell.appendChild(confirmContainer);
                
                if (window.lucide) {
                    lucide.createIcons();
                }
                
                confirmContainer.querySelector('.btn-table-action-confirm-yes').addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    executeDeleteAccount(acc.id);
                });
                
                confirmContainer.querySelector('.btn-table-action-confirm-no').addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    confirmContainer.remove();
                    actionsContainer.classList.remove('hidden');
                });
            });

            accountsTableList.appendChild(tr);
        });
    }

    // --- Render Tab: Customers ---
    function updateCustomersTab() {
        customersTableList.innerHTML = '';
        const searchVal = searchCustomers.value.toLowerCase().trim();
        const statusFilter = filterCustomerStatus ? filterCustomerStatus.value : 'all';

        const getCustomerContractStatus = (cust) => {
            const subs = getCustomerSubscriptions(cust);
            let worstDays = null;
            subs.forEach(sub => {
                const acc = accounts.find(a => a.id == sub.accountId);
                const d = sub.dueDate || (acc ? acc.expiryDate : '');
                if (!d) return;
                const diff = getDaysDifference(d);
                if (worstDays === null || diff < worstDays) worstDays = diff;
            });
            if (worstDays === null) return 'active';
            if (worstDays < 0) return 'expired';
            if (worstDays <= 3) return 'warning';
            return 'active';
        };

        const filtered = customers.filter(cust => {
            const phoneStr = cust.phone || '';
            const matchesSearch = cust.name.toLowerCase().includes(searchVal) || phoneStr.includes(searchVal);
            if (!matchesSearch) return false;
            if (statusFilter !== 'all') {
                return getCustomerContractStatus(cust) === statusFilter;
            }
            return true;
        });

        filtered.sort((a, b) => a.name.localeCompare(b.name));

        if (filtered.length === 0) {
            customersEmptyState.classList.remove('hidden');
            return;
        }
        customersEmptyState.classList.add('hidden');

        filtered.forEach(cust => {
            const subs = getCustomerSubscriptions(cust);

            const accInfoParts = [];
            const catParts = [];
            const dateParts = [];
            const renewButtons = [];

            subs.forEach((sub, idx) => {
                const acc = accounts.find(a => a.id == sub.accountId);
                const serviceLabel = sub.streamingService || (acc ? acc.platform : '');
                const contractDueDate = sub.dueDate || (acc ? acc.expiryDate : '');
                const purchaseDate = sub.purchaseDate || cust.purchaseDate || cust.startDate || '';

                if (acc) {
                    const status = getAccountStatus(acc);
                    const daysLeft = getDaysDifference(acc.expiryDate);
                    const statusStr = status === 'expired' ? 'CONTA VENCIDA' : `Conta: ${daysLeft}d`;
                    accInfoParts.push(`
                        <div style="margin-bottom: ${idx < subs.length - 1 ? '6px' : '0'};">
                            <div style="font-weight: 500;">
                                <span class="platform-icon ${getPlatformBgClass(acc.platform)}" style="display:inline-flex; width:1.1rem; height:1.1rem; font-size:0.6rem; vertical-align:middle; margin-right:0.25rem;">${acc.platform[0]}</span>
                                ${serviceLabel || acc.platform}
                            </div>
                            <div style="font-size: 0.75rem; color: var(--text-secondary);">${acc.email} (${statusStr})</div>
                        </div>
                    `);
                } else if (serviceLabel) {
                    accInfoParts.push(`
                        <div style="margin-bottom: ${idx < subs.length - 1 ? '6px' : '0'};">
                            <div style="font-weight: 500;">
                                <span class="platform-icon ${getPlatformBgClass(serviceLabel)}" style="display:inline-flex; width:1.1rem; height:1.1rem; font-size:0.6rem; vertical-align:middle; margin-right:0.25rem;">${serviceLabel[0]}</span>
                                ${serviceLabel}
                            </div>
                            <div style="font-size: 0.75rem; color: var(--text-muted);">Sem conta-mãe vinculada</div>
                        </div>
                    `);
                } else {
                    accInfoParts.push('<span style="color: var(--text-muted);">Nenhuma conta vinculada</span>');
                }

                const categoryText = sub.category ? sub.category : '—';
                const valueText = sub.planValue ? `R$ ${Number(sub.planValue).toFixed(2).replace('.', ',')}` : '';
                catParts.push(`
                    <div style="margin-bottom: ${idx < subs.length - 1 ? '6px' : '0'};">
                        <div>${categoryText}</div>
                        ${valueText ? `<div style="font-size: 0.78rem; color: var(--text-secondary);">${valueText}</div>` : ''}
                    </div>
                `);

                const contractDaysLeft = contractDueDate ? getDaysDifference(contractDueDate) : null;
                const dueBadgeColor = contractDaysLeft !== null && contractDaysLeft < 0
                    ? 'var(--danger, #ef4444)'
                    : (contractDaysLeft !== null && contractDaysLeft <= 3 ? '#f59e0b' : 'var(--text-primary)');
                dateParts.push(`
                    <div style="margin-bottom: ${idx < subs.length - 1 ? '6px' : '0'};">
                        <div style="font-size: 0.78rem; color: var(--text-secondary);">Compra: ${purchaseDate ? formatDateBR(purchaseDate) : '—'}</div>
                        <div style="font-weight: 600; color: ${dueBadgeColor};">Vence: ${contractDueDate ? formatDateBR(contractDueDate) : '—'}</div>
                    </div>
                `);

                if (cust.phone) {
                    renewButtons.push({ sub, label: serviceLabel || (acc ? acc.platform : 'Assinatura') });
                }
            });

            const waButtonHTML = cust.phone
                ? `<button type="button" class="btn-table-action btn-table-action-whatsapp btn-open-renewal" title="Enviar mensagem pronta de renovação" style="width: auto; padding: 0 8px; gap: 4px; font-size: 0.75rem; font-weight: 600;">
                        <i data-lucide="message-circle"></i> Msg
                   </button>`
                : '';

            const tr = document.createElement('tr');
            tr.setAttribute('data-id', cust.id);

            const phoneFormatted = cust.phone ? `(${cust.phone.substring(0,2)}) ${cust.phone.substring(2,7)}-${cust.phone.substring(7)}` : '<span style="color: var(--text-muted);">Não informado</span>';

            tr.innerHTML = `
                <td><span style="font-weight:600;">${cust.name}</span></td>
                <td>${phoneFormatted}</td>
                <td>${accInfoParts.join('')}</td>
                <td>${catParts.join('')}</td>
                <td>${dateParts.join('')}</td>
                <td class="cell-actions-target">
                    <div class="table-actions">
                        <button type="button" class="btn-table-action btn-table-action-renew btn-renew-contract" title="Renovar assinatura (+30/90/180/365 dias) e lançar no financeiro">
                            <i data-lucide="refresh-cw"></i>
                        </button>
                        ${waButtonHTML}
                        <button class="btn-table-action btn-table-action-edit" title="Editar cliente">
                            <i data-lucide="edit-2"></i>
                        </button>
                        <button class="btn-table-action btn-table-action-delete" title="Excluir cliente">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </div>
                </td>
            `;

            const btnRenewContract = tr.querySelector('.btn-renew-contract');
            if (btnRenewContract) {
                btnRenewContract.addEventListener('click', () => openRenewContractModal(cust));
            }
            const btnRenewal = tr.querySelector('.btn-open-renewal');
            if (btnRenewal) {
                btnRenewal.addEventListener('click', () => openRenewalModal(cust, subs[0] || {}));
            }

            // Actions setup
            tr.querySelector('.btn-table-action-edit').addEventListener('click', () => startEditCustomer(cust));

            // Delete with inline confirmation
            const btnDelete = tr.querySelector('.btn-table-action-delete');
            const btnEdit = tr.querySelector('.btn-table-action-edit');
            const actionsCell = tr.querySelector('.cell-actions-target');
            const actionsContainer = tr.querySelector('.table-actions');

            btnDelete.addEventListener('click', (e) => {
                e.stopPropagation();
                
                const confirmContainer = document.createElement('div');
                confirmContainer.className = 'confirm-actions-wrapper';
                confirmContainer.innerHTML = `
                    <span class="confirm-label">Excluir?</span>
                    <button type="button" class="btn-table-action btn-table-action-confirm-yes" title="Confirmar exclusão">
                        <i data-lucide="check"></i>
                    </button>
                    <button type="button" class="btn-table-action btn-table-action-confirm-no" title="Cancelar">
                        <i data-lucide="x"></i>
                    </button>
                `;
                
                actionsContainer.classList.add('hidden');
                actionsCell.appendChild(confirmContainer);
                
                if (window.lucide) {
                    lucide.createIcons();
                }
                
                confirmContainer.querySelector('.btn-table-action-confirm-yes').addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    executeDeleteCustomer(cust.id);
                });
                
                confirmContainer.querySelector('.btn-table-action-confirm-no').addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    confirmContainer.remove();
                    actionsContainer.classList.remove('hidden');
                });
            });

            customersTableList.appendChild(tr);
        });
    }

    // --- Integrated Finance Tab & Auto-Recording ---
    async function loadUserSettings() {
        if (settingsPixKey) settingsPixKey.value = defaultPixKey;
        try {
            const res = await fetch('/api/settings', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                if (data.pixKey !== undefined) {
                    defaultPixKey = data.pixKey || '';
                    localStorage.setItem(`sm_pix_key_${username || 'default'}`, defaultPixKey);
                    if (settingsPixKey) settingsPixKey.value = defaultPixKey;
                }
            }
        } catch {
            // Keep localStorage fallback
        }
    }

    function setupFinanceTab() {
        loadUserSettings();
        if (btnSavePixKey && settingsPixKey) {
            btnSavePixKey.addEventListener('click', async () => {
                const newPix = settingsPixKey.value.trim();
                defaultPixKey = newPix;
                localStorage.setItem(`sm_pix_key_${username || 'default'}`, defaultPixKey);
                try {
                    btnSavePixKey.disabled = true;
                    btnSavePixKey.textContent = 'Salvando...';
                    await fetch('/api/settings', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({ pixKey: newPix })
                    });
                    alert(newPix ? 'Chave Pix padrão salva!' : 'Chave Pix removida.');
                } catch {
                    alert('Chave Pix salva localmente.');
                } finally {
                    btnSavePixKey.disabled = false;
                    btnSavePixKey.textContent = 'Salvar Chave Pix';
                }
            });
        }
        if (finDate) finDate.value = getLocalTodayDate();
        if (finSearch) finSearch.addEventListener('input', renderFinanceTab);
        if (finForm) {
            finForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const saleVal = parseFloat(finSale.value) || 0;
                const expenseVal = parseFloat(finExpense.value) || 0;
                const descVal = finDesc.value.trim();
                const dateVal = finDate.value || getLocalTodayDate();
                if (!descVal || (saleVal <= 0 && expenseVal <= 0)) {
                    alert('Informe uma descrição e um valor de venda ou despesa.');
                    return;
                }
                financeTransactions.push({
                    id: Date.now(),
                    sale: saleVal,
                    expense: expenseVal,
                    description: descVal,
                    date: dateVal
                });
                await saveFinanceTransactions();
                finForm.reset();
                finDate.value = getLocalTodayDate();
                renderFinanceTab();
            });
        }
    }

    async function loadFinanceTransactions() {
        try {
            const res = await fetch('/api/finance/transactions', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                financeTransactions = await res.json();
                localStorage.setItem(LS_FINANCE_KEY, JSON.stringify(financeTransactions));
            } else {
                throw new Error('Finance API error');
            }
        } catch {
            financeTransactions = JSON.parse(localStorage.getItem(LS_FINANCE_KEY)) || [];
        }
        renderFinanceTab();
    }

    async function saveFinanceTransactions() {
        localStorage.setItem(LS_FINANCE_KEY, JSON.stringify(financeTransactions));
        try {
            await fetch('/api/finance/transactions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(financeTransactions)
            });
        } catch (e) {
            console.warn('Erro ao salvar financeiro:', e);
        }
    }

    async function recordFinanceSale(amount, description, dateIso) {
        const val = Number(amount) || 0;
        if (val <= 0) return;
        financeTransactions.push({
            id: Date.now() + Math.floor(Math.random() * 10000),
            sale: val,
            expense: 0,
            description,
            date: dateIso || getLocalTodayDate()
        });
        await saveFinanceTransactions();
        renderFinanceTab();
    }

    function renderFinanceTab() {
        if (!finTableList) return;
        const formatBRL = (v) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;
        const totalSales = financeTransactions.reduce((acc, t) => acc + (Number(t.sale) || 0), 0);
        const totalExpenses = financeTransactions.reduce((acc, t) => acc + (Number(t.expense) || 0), 0);
        const net = totalSales - totalExpenses;

        if (finTotalSales) finTotalSales.textContent = formatBRL(totalSales);
        if (finTotalExpenses) finTotalExpenses.textContent = formatBRL(totalExpenses);
        if (finNetProfit) finNetProfit.textContent = formatBRL(net);

        const q = (finSearch ? finSearch.value : '').toLowerCase().trim();
        const filtered = [...financeTransactions]
            .filter(t => !q || String(t.description || '').toLowerCase().includes(q) || String(t.date || '').includes(q))
            .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

        finTableList.innerHTML = '';
        if (filtered.length === 0) {
            if (finEmptyState) finEmptyState.classList.remove('hidden');
        } else {
            if (finEmptyState) finEmptyState.classList.add('hidden');
            filtered.forEach(tx => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${formatDateBR(tx.date)}</td>
                    <td style="font-weight: 500;">${tx.description || '—'}</td>
                    <td style="color: #10b981; font-weight: 600;">${tx.sale > 0 ? formatBRL(tx.sale) : '—'}</td>
                    <td style="color: #ef4444; font-weight: 600;">${tx.expense > 0 ? formatBRL(tx.expense) : '—'}</td>
                    <td>
                        <button type="button" class="btn-table-action btn-table-action-delete" title="Excluir lançamento">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </td>
                `;
                tr.querySelector('.btn-table-action-delete').addEventListener('click', async () => {
                    financeTransactions = financeTransactions.filter(t => t.id !== tx.id);
                    await saveFinanceTransactions();
                    renderFinanceTab();
                });
                finTableList.appendChild(tr);
            });
        }
        renderFinanceChart();
        if (window.lucide) lucide.createIcons();
    }

    function renderFinanceChart() {
        if (!finChartCanvas || typeof Chart === 'undefined') return;
        if (finChartInstance) {
            finChartInstance.destroy();
            finChartInstance = null;
        }
        const byDate = {};
        financeTransactions.forEach(t => {
            const d = t.date || getLocalTodayDate();
            if (!byDate[d]) byDate[d] = { sale: 0, expense: 0 };
            byDate[d].sale += Number(t.sale) || 0;
            byDate[d].expense += Number(t.expense) || 0;
        });
        const labels = Object.keys(byDate).sort().slice(-10);
        finChartInstance = new Chart(finChartCanvas.getContext('2d'), {
            type: 'bar',
            data: {
                labels: labels.map(d => formatDateBR(d)),
                datasets: [
                    { label: 'Vendas (R$)', data: labels.map(d => byDate[d].sale), backgroundColor: '#1a73e8', borderRadius: 6 },
                    { label: 'Despesas (R$)', data: labels.map(d => byDate[d].expense), backgroundColor: '#ea4335', borderRadius: 6 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
                scales: { y: { beginAtZero: true } }
            }
        });
    }

    // --- Quick Renew Customer Contract (+30/90/180/365d + Auto Finance) ---
    function setupRenewContractModal() {
        if (!btnConfirmRenewContract) return;
        if (renewContractSubSelect) {
            renewContractSubSelect.addEventListener('change', () => {
                if (!activeRenewContractCust) return;
                const subs = getCustomerSubscriptions(activeRenewContractCust);
                const sub = subs[parseInt(renewContractSubSelect.value, 10)] || subs[0];
                if (sub) {
                    const days = parseDaysFromCategoryText(sub.category) || 30;
                    renewContractDays.value = String(days);
                    renewContractValue.value = sub.planValue || 0;
                }
            });
        }
        btnConfirmRenewContract.addEventListener('click', async () => {
            if (!activeRenewContractCust) return;
            const subs = getCustomerSubscriptions(activeRenewContractCust);
            const idx = parseInt(renewContractSubSelect.value, 10) || 0;
            const sub = subs[idx];
            if (!sub) return;

            const days = parseInt(renewContractDays.value, 10) || 30;
            const val = parseFloat(renewContractValue.value) || 0;
            const todayIso = getLocalTodayDate();
            const baseDate = sub.dueDate && getDaysDifference(sub.dueDate) > 0 ? sub.dueDate : todayIso;
            const newDue = addDaysToDateIso(baseDate, days);

            sub.dueDate = newDue;
            if (val > 0) sub.planValue = val;
            sub.category = days === 365 ? 'Anual (365d)' : days === 180 ? 'Semestral (180d)' : days === 90 ? 'Trimestral (90d)' : 'Mensal (30d)';
            activeRenewContractCust.subscriptions = subs;
            if (idx === 0) {
                activeRenewContractCust.dueDate = newDue;
                activeRenewContractCust.category = sub.category;
                if (val > 0) activeRenewContractCust.planValue = val;
            }

            await saveCustomers();

            if (renewContractFinance && renewContractFinance.checked && val > 0) {
                const acc = accounts.find(a => a.id == sub.accountId);
                const svc = sub.streamingService || (acc ? acc.platform : 'Assinatura');
                await recordFinanceSale(val, `Renovação ${svc} - ${activeRenewContractCust.name}`, todayIso);
            }

            modalRenewContract.classList.remove('active');
            updateUI();
            renderNotificationsUI();
        });
    }

    function openRenewContractModal(cust) {
        if (!modalRenewContract) return;
        activeRenewContractCust = cust;
        renewContractCustomerName.textContent = `Cliente: ${cust.name}`;
        const subs = getCustomerSubscriptions(cust);
        renewContractSubSelect.innerHTML = subs.map((s, idx) => {
            const acc = accounts.find(a => a.id == s.accountId);
            const label = s.streamingService || (acc ? acc.platform : `Assinatura ${idx + 1}`);
            return `<option value="${idx}">${label} (Vence: ${s.dueDate ? formatDateBR(s.dueDate) : '—'})</option>`;
        }).join('');

        const first = subs[0] || {};
        const days = parseDaysFromCategoryText(first.category) || 30;
        renewContractDays.value = String(days);
        renewContractValue.value = first.planValue || 0;
        modalRenewContract.classList.add('active');
    }

    // --- Renewal Message Modal (Manual Button Send + Pix + Templates) ---
    function buildRenewalTemplateMessage(templateType, target, pixKey) {
        const { name, serviceLabel, planLabel, dueDate, planValue } = target;
        const dueStr = dueDate ? formatDateBR(dueDate) : 'breve';
        const valStr = planValue > 0 ? `R$ ${Number(planValue).toFixed(2).replace('.', ',')}` : '';
        const pixLine = pixKey ? `\nChave Pix: ${pixKey}` : '';

        const rawName = String(name || '').trim();
        const invalidNames = ['cliente', 'desconhecido', 'não informado', 'nao informado', 'usuário', 'usuario', 'contato', 'você', 'voce', 'you'];
        const hasValidName = Boolean(
            rawName
            && !/^\d+$/.test(rawName)
            && !/[∙•·]/.test(rawName)
            && !/^\+?\d[\d\s().-]*$/.test(rawName)
            && !invalidNames.includes(rawName.toLowerCase())
        );
        const greeting = hasValidName ? `Olá, ${rawName}!` : 'Olá!';

        if (templateType === 'expired') {
            return `${greeting} Sua assinatura de ${serviceLabel} (${planLabel}) venceu em ${dueStr}.${valStr ? ` Valor: ${valStr}.` : ''}${pixLine}\nGostaria de renovar para reativar seu acesso?`;
        }
        if (templateType === 'access') {
            return `${greeting} Segue a confirmação da sua assinatura de ${serviceLabel} (${planLabel}), válida até ${dueStr}.${valStr ? ` Valor: ${valStr}.` : ''}\nQualquer dúvida estou à disposição!`;
        }
        return `${greeting} Passando para lembrar que sua assinatura de ${serviceLabel} (${planLabel}) vence em ${dueStr}.${valStr ? ` Valor: ${valStr}.` : ''}${pixLine}\nDeseja renovar para continuar assistindo?`;
    }

    function setupRenewalModal() {
        if (!btnConfirmSendRenewal) return;

        if (renewalTemplateSelect) {
            renewalTemplateSelect.addEventListener('change', () => {
                if (!activeRenewalTarget) return;
                const msg = buildRenewalTemplateMessage(renewalTemplateSelect.value, activeRenewalTarget, defaultPixKey);
                renewalMessageText.value = msg;
            });
        }

        btnConfirmSendRenewal.addEventListener('click', async () => {
            if (!activeRenewalTarget) return;
            const message = renewalMessageText.value.trim();
            const instanceId = renewalInstanceSelect.value;
            if (!message) {
                alert('Digite a mensagem antes de enviar.');
                return;
            }
            if (!instanceId) {
                alert('Nenhum WhatsApp conectado no servidor. Use "Abrir no WhatsApp Web" ou conecte um número na aba WhatsApp Sync.');
                return;
            }

            try {
                btnConfirmSendRenewal.disabled = true;
                btnConfirmSendRenewal.textContent = 'Enviando...';
                const res = await fetch('/api/whatsapp/send-renewal', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        phone: activeRenewalTarget.phone,
                        message,
                        instanceId
                    })
                });
                const data = await res.json();
                if (!res.ok) {
                    alert(data.error || 'Erro ao enviar mensagem.');
                    return;
                }
                alert(`Mensagem enviada via "${data.sentVia}" (${data.dailySentCount}/${data.dailyLimit} hoje).`);
                modalSendRenewal.classList.remove('active');
                loadWhatsappStatus();
            } catch (e) {
                alert('Erro de rede ao enviar mensagem.');
            } finally {
                btnConfirmSendRenewal.disabled = false;
                btnConfirmSendRenewal.innerHTML = '<i data-lucide="send"></i> Enviar Mensagem';
                if (window.lucide) lucide.createIcons();
            }
        });
    }

    function openRenewalModal(cust, sub) {
        if (!modalSendRenewal) return;
        const acc = accounts.find(a => a.id == sub.accountId);
        const serviceLabel = sub.streamingService || (acc ? acc.platform : 'Streaming');
        const planLabel = sub.category || (acc ? acc.plan : 'assinatura');
        const dueDate = sub.dueDate || (acc ? acc.expiryDate : '');
        const planValue = Number(sub.planValue || 0);
        const daysLeft = dueDate ? getDaysDifference(dueDate) : null;

        const defaultTemplate = (daysLeft !== null && daysLeft < 0) ? 'expired' : 'reminder';
        if (renewalTemplateSelect) renewalTemplateSelect.value = defaultTemplate;

        activeRenewalTarget = { phone: cust.phone, name: cust.name, serviceLabel, planLabel, dueDate, planValue };
        const defaultMsg = buildRenewalTemplateMessage(defaultTemplate, activeRenewalTarget, defaultPixKey);

        if (renewalPixPreview) {
            renewalPixPreview.textContent = defaultPixKey
                ? `Chave Pix padrão ativa: ${defaultPixKey}`
                : 'Dica: você pode salvar sua Chave Pix padrão na aba Controle Financeiro.';
        }

        renewalCustomerInfo.textContent = `Para: ${cust.name} (+55 ${cust.phone})`;
        renewalMessageText.value = defaultMsg;

        const cleanPhone = String(cust.phone || '').replace(/\D/g, '');
        const waNum = cleanPhone.length <= 11 ? `55${cleanPhone}` : cleanPhone;
        btnRenewalWaFallback.href = `https://wa.me/${waNum}?text=${encodeURIComponent(defaultMsg)}`;

        const connected = waInstances.filter(i => i.status === 'connected');
        if (connected.length > 1) {
            renewalInstanceSelect.innerHTML =
                `<option value="auto">Automático (Intercalado — ${connected.length} números)</option>` +
                connected.map(i => `<option value="${i.id}">${i.label} (${i.dailySentCount || 0} envios hoje)</option>`).join('');
        } else {
            renewalInstanceSelect.innerHTML = connected.length === 1
                ? `<option value="${connected[0].id}">${connected[0].label} (${connected[0].dailySentCount || 0} envios hoje)</option>`
                : '<option value="">-- Nenhum WhatsApp conectado no servidor --</option>';
        }

        modalSendRenewal.classList.add('active');
    }

    // --- WhatsApp Sync Integration (Multi-Instance per User) ---
    function setupWhatsappTab() {
        if (!btnWaConnect) return;
        btnWaConnect.addEventListener('click', () => connectWhatsapp());
        if (waLabelFilter) {
            waLabelFilter.addEventListener('input', () => { waSyncOffset = 0; });
        }
        if (btnWaApproveAll) {
            btnWaApproveAll.addEventListener('click', approveAllSuggestions);
        }
        if (btnWaRejectAll) {
            btnWaRejectAll.addEventListener('click', rejectAllSuggestions);
        }
        if (btnMatchAccountsWhatsapp) {
            btnMatchAccountsWhatsapp.addEventListener('click', matchAccountsFromWhatsapp);
        }
        if (btnDeleteAllCustomers) {
            btnDeleteAllCustomers.addEventListener('click', deleteAllCustomers);
        }
        if (btnWaResetOffset) {
            btnWaResetOffset.addEventListener('click', () => {
                waSyncOffset = 0;
                btnWaResetOffset.classList.add('hidden');
                alert('Busca reiniciada! O próximo clique em "Extrair Clientes" começará das conversas mais recentes.');
            });
        }
        if (btnWaRecentChats) {
            btnWaRecentChats.addEventListener('click', openRecentChatsModal);
        }
        if (btnWaRecentApplyPlan) {
            btnWaRecentApplyPlan.addEventListener('click', () => {
                const planVal = String(waRecentDefaultPlan?.value || '').trim();
                if (!planVal || !waRecentChatsList) return;
                waRecentChatsList.querySelectorAll('.wa-recent-plan-input').forEach(inp => {
                    inp.value = planVal;
                });
            });
        }
        if (waRecentSelectAll) {
            waRecentSelectAll.addEventListener('change', () => {
                if (!waRecentChatsList) return;
                waRecentChatsList.querySelectorAll('.wa-recent-check').forEach(cb => {
                    cb.checked = waRecentSelectAll.checked;
                });
            });
        }
        if (btnWaRecentImport) {
            btnWaRecentImport.addEventListener('click', importSelectedRecentChats);
        }
    }

    async function openRecentChatsModal() {
        if (!btnWaRecentChats || !modalWaRecentChats || !waRecentChatsList) return;
        try {
            btnWaRecentChats.disabled = true;
            btnWaRecentChats.textContent = 'Carregando...';
            const res = await fetch('/api/whatsapp/recent-chats', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ limit: 25 })
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || 'Erro ao buscar conversas recentes.');
                return;
            }
            const chats = Array.isArray(data.chats) ? data.chats : [];
            waRecentChatsList.innerHTML = '';
            if (waRecentSelectAll) waRecentSelectAll.checked = false;

            if (chats.length === 0) {
                waRecentChatsList.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 1rem; color: var(--text-secondary);">Nenhuma conversa recente encontrada.</td></tr>';
            } else {
                const defaultPlan = String(waRecentDefaultPlan?.value || '').trim();
                chats.forEach(c => {
                    const tr = document.createElement('tr');
                    const statusBadge = c.alreadyCustomer
                        ? '<span style="color:#22c55e; font-size:0.75rem; font-weight:600;">Já é cliente</span>'
                        : (c.alreadyPending
                            ? '<span style="color:#f59e0b; font-size:0.75rem; font-weight:600;">Na fila</span>'
                            : '<span style="color:var(--text-secondary); font-size:0.75rem;">Novo</span>');

                    tr.innerHTML = `
                        <td><input type="checkbox" class="wa-recent-check" ${!c.alreadyCustomer && !c.alreadyPending ? 'checked' : ''}></td>
                        <td><input type="text" class="wa-recent-name-input" value="" placeholder="Nome do cliente" style="width:140px; padding:0.35rem; font-size:0.8rem;"></td>
                        <td style="font-size:0.8rem;"></td>
                        <td><input type="text" class="wa-recent-plan-input" list="plan-catalog-datalist" value="" placeholder="Ex: Prime Video (Tela)" style="width:170px; padding:0.35rem; font-size:0.8rem;"></td>
                        <td>${statusBadge}</td>
                    `;
                    tr.querySelector('.wa-recent-name-input').value = c.name || '';
                    tr.children[2].textContent = c.phone || c.jid;
                    tr.querySelector('.wa-recent-plan-input').value = defaultPlan;
                    tr.dataset.phone = c.phone || '';
                    waRecentChatsList.appendChild(tr);
                });
            }
            modalWaRecentChats.classList.add('active');
        } catch (e) {
            alert('Erro ao carregar conversas recentes.');
        } finally {
            btnWaRecentChats.disabled = false;
            btnWaRecentChats.innerHTML = '<i data-lucide="message-square-plus"></i> Conversas Recentes';
            if (window.lucide) lucide.createIcons();
        }
    }

    async function importSelectedRecentChats() {
        if (!waRecentChatsList || !btnWaRecentImport) return;
        const items = [];
        waRecentChatsList.querySelectorAll('tr').forEach(tr => {
            const cb = tr.querySelector('.wa-recent-check');
            if (!cb || !cb.checked) return;
            items.push({
                name: tr.querySelector('.wa-recent-name-input')?.value?.trim() || '',
                phone: tr.dataset.phone || '',
                streamingService: tr.querySelector('.wa-recent-plan-input')?.value?.trim() || ''
            });
        });
        if (items.length === 0) {
            alert('Selecione pelo menos um contato.');
            return;
        }
        try {
            btnWaRecentImport.disabled = true;
            btnWaRecentImport.textContent = 'Importando...';
            const res = await fetch('/api/whatsapp/recent-chats/import', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ items })
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || 'Erro ao importar conversas.');
                return;
            }
            if (Array.isArray(data.suggestions)) {
                renderWhatsappSuggestions(data.suggestions);
            }
            if (modalWaRecentChats) modalWaRecentChats.classList.remove('active');
            alert(`${data.added || 0} contato(s) enviado(s) para revisão!`);
        } catch (e) {
            alert('Erro ao importar conversas.');
        } finally {
            btnWaRecentImport.disabled = false;
            btnWaRecentImport.textContent = 'Enviar Selecionados para Revisão';
        }
    }

    function renderWhatsappInstances(data) {
        if (!waInstancesList) return;
        waInstances = Array.isArray(data?.instances) ? data.instances : [];
        const hasConnecting = waInstances.some(i => i.status === 'connecting');

        if (!hasConnecting && waPollTimer) {
            clearInterval(waPollTimer);
            waPollTimer = null;
        } else if (hasConnecting && !waPollTimer) {
            waPollTimer = setInterval(loadWhatsappStatus, 4000);
        }

        if (data?.configured === false) {
            waStatusText.textContent = 'Aguardando configuração de EVOLUTION_API_URL / EVOLUTION_API_KEY no servidor.';
        } else if (waInstances.length === 0) {
            waStatusText.textContent = 'Nenhum WhatsApp conectado ainda. Adicione seu Principal ou Auxiliar ao lado.';
        } else {
            const connectedCount = waInstances.filter(i => i.status === 'connected').length;
            waStatusText.textContent = `${connectedCount} de ${waInstances.length} WhatsApp(s) conectado(s).`;
        }

        waInstancesList.innerHTML = '';
        waInstances.forEach(inst => {
            const card = document.createElement('div');
            card.style.cssText = 'border: 1px solid var(--border-color); border-radius: 10px; padding: 1rem; background: var(--bg-primary); display: flex; flex-direction: column; gap: 0.75rem;';

            const statusColor = inst.status === 'connected' ? '#22c55e' : (inst.status === 'connecting' ? '#f59e0b' : 'var(--text-muted)');
            const statusLabel = inst.status === 'connected' ? 'Conectado' : (inst.status === 'connecting' ? 'Aguardando QR Code' : 'Desconectado');
            const roleLabel = inst.role === 'sender' ? 'Auxiliar (Envio)' : 'Principal (Extrair + Envio)';

            card.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem;">
                    <div>
                        <div style="font-weight: 700;">${inst.label}</div>
                        <div style="font-size: 0.75rem; color: var(--text-secondary);">${roleLabel}${inst.phoneNumber ? ` • +${inst.phoneNumber}` : ''} • ${inst.dailySentCount || 0} envios hoje</div>
                    </div>
                    <span style="font-size: 0.75rem; font-weight: 600; color: ${statusColor};">${statusLabel}</span>
                </div>
                ${inst.status === 'connecting' && inst.qrCode ? `
                    <div style="text-align: center; padding: 0.5rem; background: #fff; border-radius: 8px;">
                        <img src="${inst.qrCode.startsWith('data:') ? inst.qrCode : `data:image/png;base64,${inst.qrCode}`}" alt="QR Code" style="max-width: 190px;">
                    </div>
                ` : ''}
                <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                    ${inst.status === 'connected' ? `
                        <button type="button" class="btn btn-primary btn-inst-sync" style="padding: 0.4rem 0.75rem; font-size: 0.8rem;">
                            <i data-lucide="refresh-cw"></i> Extrair Clientes
                        </button>
                        <button type="button" class="btn btn-secondary btn-inst-resync" style="padding: 0.4rem 0.75rem; font-size: 0.8rem;" title="Reinicia a sessão na Evolution sem desconectar para puxar novas etiquetas/clientes">
                            <i data-lucide="rotate-cw"></i> Ressincronizar
                        </button>
                        <button type="button" class="btn btn-secondary btn-inst-disconnect" style="padding: 0.4rem 0.75rem; font-size: 0.8rem;">
                            Desconectar
                        </button>
                    ` : `
                        <button type="button" class="btn btn-primary btn-inst-reconnect" style="padding: 0.4rem 0.75rem; font-size: 0.8rem;">
                            <i data-lucide="qr-code"></i> Gerar QR Code
                        </button>
                    `}
                    <button type="button" class="btn btn-secondary btn-inst-delete" style="padding: 0.4rem 0.65rem; font-size: 0.8rem; color: #ef4444;">
                        Remover
                    </button>
                </div>
            `;

            const btnSync = card.querySelector('.btn-inst-sync');
            if (btnSync) btnSync.addEventListener('click', () => syncWhatsapp(inst.id, btnSync));

            const btnResync = card.querySelector('.btn-inst-resync');
            if (btnResync) btnResync.addEventListener('click', () => resyncWhatsapp(inst.id, btnResync));

            const btnDisc = card.querySelector('.btn-inst-disconnect');
            if (btnDisc) btnDisc.addEventListener('click', () => disconnectWhatsapp(inst.id));

            const btnReconn = card.querySelector('.btn-inst-reconnect');
            if (btnReconn) btnReconn.addEventListener('click', () => connectWhatsapp(inst.id));

            const btnDel = card.querySelector('.btn-inst-delete');
            if (btnDel) btnDel.addEventListener('click', () => deleteWhatsappInstance(inst.id));

            waInstancesList.appendChild(card);
        });

        if (window.lucide) lucide.createIcons();
    }

    async function loadWhatsappStatus() {
        try {
            const res = await fetch('/api/whatsapp/status', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401) return handleLogout();
            const data = await res.json();
            renderWhatsappInstances(data);
        } catch (e) {
            console.warn('Erro ao carregar status do WhatsApp:', e);
        }
    }

    async function connectWhatsapp(instanceId = null) {
        try {
            btnWaConnect.disabled = true;
            const body = instanceId
                ? { instanceId }
                : {
                    label: waNewLabel ? waNewLabel.value.trim() : '',
                    role: waNewRole ? waNewRole.value : 'main'
                };
            const res = await fetch('/api/whatsapp/connect', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(body)
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || 'Erro ao conectar WhatsApp.');
                return;
            }
            if (waNewLabel && !instanceId) waNewLabel.value = '';
            await loadWhatsappStatus();
        } catch (e) {
            alert('Erro ao iniciar conexão com o WhatsApp.');
        } finally {
            btnWaConnect.disabled = false;
        }
    }

    async function resyncWhatsapp(instanceId, btnEl) {
        try {
            if (btnEl) {
                btnEl.disabled = true;
                btnEl.textContent = 'Ressincronizando...';
            }
            const res = await fetch('/api/whatsapp/resync', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ instanceId })
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || 'Erro ao ressincronizar WhatsApp.');
                return;
            }
            await loadWhatsappStatus();
            alert('Sessão ressincronizada sem desconectar! Aguarde 3–5 segundos e clique em "Extrair Clientes".');
        } catch (e) {
            alert('Erro ao ressincronizar WhatsApp.');
        } finally {
            if (btnEl) {
                btnEl.disabled = false;
                btnEl.innerHTML = '<i data-lucide="rotate-cw"></i> Ressincronizar';
                if (window.lucide) lucide.createIcons();
            }
        }
    }

    async function disconnectWhatsapp(instanceId) {
        try {
            await fetch('/api/whatsapp/disconnect', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ instanceId })
            });
            await loadWhatsappStatus();
        } catch (e) {
            alert('Erro ao desconectar WhatsApp.');
        }
    }

    async function deleteWhatsappInstance(instanceId) {
        if (!confirm('Remover esta conexão de WhatsApp?')) return;
        try {
            await fetch(`/api/whatsapp/instances/${instanceId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            await loadWhatsappStatus();
        } catch (e) {
            alert('Erro ao remover WhatsApp.');
        }
    }

    async function syncWhatsapp(instanceId, btnEl) {
        if (waSyncRunning) {
            waSyncStopRequested = true;
            if (btnEl) btnEl.textContent = 'Parando...';
            return;
        }

        waSyncRunning = true;
        waSyncStopRequested = false;
        let currentOffset = waSyncOffset;
        let totalAdded = 0;
        let totalChecked = 0;
        let totalWithMsgs = 0;
        let totalAvailable = 0;
        let webhookWarning = '';
        let syncReport = '';

        try {
            while (!waSyncStopRequested) {
                if (btnEl) {
                    btnEl.disabled = false;
                    btnEl.textContent = totalAvailable > 0
                        ? `Parar (${currentOffset}/${totalAvailable})`
                        : 'Parar Extração';
                }

                const res = await fetch('/api/whatsapp/sync', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        instanceId,
                        labelFilter: waLabelFilter ? waLabelFilter.value.trim() : '',
                        offset: currentOffset
                    })
                });
                const data = await res.json();
                if (!res.ok) {
                    alert(data.error || 'Erro ao extrair clientes.');
                    break;
                }

                totalAdded += (data.added || 0);
                webhookWarning = data.webhookWarning || webhookWarning;
                if (data.labelSync) {
                    const { apiLabels, edits, links, storedLinksTotal, lastWebhookEvent, lastWebhookAt } = data.labelSync;
                    const whInfo = lastWebhookEvent
                        ? `Último webhook: ${lastWebhookEvent} (${new Date(lastWebhookAt).toLocaleTimeString('pt-BR')}).`
                        : 'Nenhum webhook recebido ainda nesta instância.';
                    syncReport = `Catálogo da Evolution: ${apiLabels.join(', ') || 'vazio'}.\nAtualizações por webhook: ${edits} etiquetas, ${links} recentes (${storedLinksTotal || 0} salvas). ${whInfo}`;
                }
                totalChecked += (data.chatsChecked || 0);
                totalWithMsgs += (data.chatsWithMessages || 0);
                totalAvailable = data.totalChats || totalChecked;

                renderWhatsappSuggestions(data.suggestions || []);

                if (waSyncStopRequested || !data.hasMore || !data.nextOffset || data.nextOffset <= currentOffset) {
                    waSyncOffset = waSyncStopRequested ? (data.nextOffset || 0) : 0;
                    if (btnWaResetOffset) {
                        if (waSyncOffset > 0) btnWaResetOffset.classList.remove('hidden');
                        else btnWaResetOffset.classList.add('hidden');
                    }
                    const prefix = waSyncStopRequested ? 'Extração pausada' : 'Extração concluída';
                    const summary = `${prefix}: ${totalChecked} de ${totalAvailable} conversas verificadas (${totalWithMsgs} com mensagens/etiquetas), ${totalAdded} nova(s) sugestão(ões).`;
                    const catalog = data.knownLabels && `Etiquetas conhecidas: ${data.knownLabels.join(', ') || 'nenhuma'}.`;
                    const linked = data.associatedLabels && `Etiquetas com conversas identificadas: ${data.associatedLabels.join(', ') || 'nenhuma'}.`;
                    alert([summary, syncReport, catalog, linked, webhookWarning].filter(Boolean).join('\n'));
                    break;
                }

                currentOffset = data.nextOffset;
                waSyncOffset = currentOffset;
            }
        } catch (e) {
            alert('Erro ao sincronizar conversas do WhatsApp.');
        } finally {
            waSyncRunning = false;
            waSyncStopRequested = false;
            if (btnEl) {
                btnEl.disabled = false;
                btnEl.innerHTML = '<i data-lucide="refresh-cw"></i> Extrair Clientes';
                if (window.lucide) lucide.createIcons();
            }
        }
    }

    async function loadWhatsappSuggestions() {
        if (!waSuggestionsTableList) return;
        try {
            const res = await fetch('/api/whatsapp/suggestions', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) return;
            const list = await res.json();
            renderWhatsappSuggestions(list);
        } catch (e) {
            console.warn('Erro ao carregar sugestões:', e);
        }
    }

    function renderWhatsappSuggestions(list) {
        if (!waSuggestionsTableList) return;
        waSuggestionsTableList.innerHTML = '';

        // Group suggestions by customer (phone or name) so a customer with multiple plans appears once
        const groups = [];
        const groupMap = new Map();
        const invalidNames = ['cliente', 'desconhecido', 'não informado', 'nao informado', 'você', 'voce', 'you'];

        list.forEach(item => {
            const cleanPhone = String(item.phone || '').replace(/\D/g, '');
            const rawName = String(item.name || '').trim();
            const safeName = invalidNames.includes(rawName.toLowerCase()) ? '' : rawName;
            const key = cleanPhone ? `p_${cleanPhone}` : (safeName ? `n_${safeName.toLowerCase()}` : `id_${item.id}`);

            if (!groupMap.has(key)) {
                const g = { key, name: safeName, phone: cleanPhone, items: [] };
                groupMap.set(key, g);
                groups.push(g);
            }
            const grp = groupMap.get(key);
            if (!grp.name && safeName) grp.name = safeName;
            grp.items.push(item);
        });

        if (waSuggestionsCount) {
            waSuggestionsCount.textContent = `${groups.length} cliente${groups.length === 1 ? '' : 's'} (${list.length} plano${list.length === 1 ? '' : 's'})`;
        }

        if (btnWaApproveAll) {
            if (list.length > 0) btnWaApproveAll.classList.remove('hidden');
            else btnWaApproveAll.classList.add('hidden');
        }
        if (btnWaRejectAll) {
            if (list.length > 0) btnWaRejectAll.classList.remove('hidden');
            else btnWaRejectAll.classList.add('hidden');
        }

        if (!groups.length) {
            waSuggestionsEmpty.classList.remove('hidden');
            return;
        }
        waSuggestionsEmpty.classList.add('hidden');

        const inputStyle = 'background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 8px; padding: 0.45rem 0.6rem; font-size: 0.85rem; width: 100%; box-sizing: border-box; color-scheme: dark light;';

        groups.forEach(grp => {
            const firstItem = grp.items[0];
            grp.items.forEach((item, idx) => {
                const tr = document.createElement('tr');
                tr.dataset.suggestionId = item.id;
                tr.dataset.groupKey = grp.key;
                const isFirst = idx === 0;
                const rowSpan = grp.items.length;

                tr.innerHTML = `
                    ${isFirst ? `
                        <td rowspan="${rowSpan}" style="min-width: 155px; vertical-align: top;">
                            <input type="text" class="wa-edit-name" data-group-key="${grp.key}" placeholder="Nome do cliente" value="${(grp.name || '').replace(/"/g, '&quot;')}" style="${inputStyle}">
                            ${rowSpan > 1 ? `<div style="font-size: 0.72rem; color: var(--text-secondary); margin-top: 4px;">${rowSpan} planos</div>` : ''}
                        </td>
                        <td rowspan="${rowSpan}" style="min-width: 145px; vertical-align: top;">
                            <input type="text" class="wa-edit-phone" data-group-key="${grp.key}" placeholder="Telefone" value="${(grp.phone || '').replace(/"/g, '&quot;')}" style="${inputStyle}">
                        </td>
                    ` : ''}
                    <td style="min-width: 125px;"><input type="text" class="wa-edit-service" placeholder="Streaming" value="${(item.streamingService || '').replace(/"/g, '&quot;')}" style="${inputStyle}"></td>
                    <td style="min-width: 145px;"><input type="text" class="wa-edit-category" placeholder="Categoria" value="${(item.category || '').replace(/"/g, '&quot;')}" style="${inputStyle}"></td>
                    <td style="min-width: 105px;"><input type="number" step="0.01" class="wa-edit-value" value="${Number(item.planValue || 0)}" style="${inputStyle}"></td>
                    <td style="min-width: 140px;"><input type="date" class="wa-edit-purchase" value="${item.purchaseDate || ''}" style="${inputStyle}"></td>
                    <td style="min-width: 140px;"><input type="date" class="wa-edit-due" value="${item.dueDate || ''}" style="${inputStyle}"></td>
                    ${isFirst ? `
                        <td rowspan="${rowSpan}" style="white-space: nowrap; vertical-align: top;">
                            <div class="table-actions" style="display: flex; gap: 6px;">
                                <button type="button" class="btn btn-primary btn-wa-approve-group" title="Aprovar cliente com todos os planos" style="padding: 0.42rem 0.75rem; font-size: 0.78rem; background: #22c55e; border-color: #22c55e; color: #fff; border-radius: 7px;">
                                    Aprovar
                                </button>
                                <button type="button" class="btn btn-secondary btn-wa-reject-group" title="Descartar cliente" style="padding: 0.42rem 0.75rem; font-size: 0.78rem; color: #ef4444; border-radius: 7px;">
                                    Descartar
                                </button>
                            </div>
                        </td>
                    ` : ''}
                `;

                if (isFirst) {
                    tr.querySelector('.btn-wa-approve-group').addEventListener('click', async () => {
                        const groupRows = Array.from(waSuggestionsTableList.querySelectorAll(`tr[data-group-key="${grp.key}"]`));
                        const nameVal = tr.querySelector('.wa-edit-name').value.trim();
                        const phoneVal = tr.querySelector('.wa-edit-phone').value.trim().replace(/\D/g, '');

                        const itemsPayload = groupRows.map(r => ({
                            id: r.dataset.suggestionId,
                            name: nameVal,
                            phone: phoneVal,
                            streamingService: r.querySelector('.wa-edit-service').value.trim(),
                            category: r.querySelector('.wa-edit-category').value.trim(),
                            planValue: parseFloat(r.querySelector('.wa-edit-value').value) || 0,
                            purchaseDate: r.querySelector('.wa-edit-purchase').value,
                            dueDate: r.querySelector('.wa-edit-due').value
                        }));

                        const newSubs = itemsPayload.map((p, sIdx) => ({
                            id: `sub_${Date.now()}_${sIdx}`,
                            accountId: '',
                            streamingService: p.streamingService,
                            category: p.category,
                            planValue: p.planValue,
                            purchaseDate: p.purchaseDate,
                            dueDate: p.dueDate
                        }));

                        const existingCust = findCustomerByPhone(phoneVal);

                        if (existingCust) {
                            const subs = getCustomerSubscriptions(existingCust);
                            existingCust.subscriptions = [...subs, ...newSubs];
                        } else {
                            const firstSub = newSubs[0] || {};
                            customers.push({
                                id: Date.now(),
                                name: nameVal || firstItem.phone || 'Cliente',
                                phone: phoneVal,
                                accountId: '',
                                streamingService: firstSub.streamingService || '',
                                category: firstSub.category || '',
                                planValue: firstSub.planValue || 0,
                                purchaseDate: firstSub.purchaseDate || '',
                                startDate: firstSub.purchaseDate || '',
                                dueDate: firstSub.dueDate || '',
                                subscriptions: newSubs
                            });
                        }
                        await saveCustomers();

                        for (const p of itemsPayload) {
                            if (p.planValue > 0) {
                                await recordFinanceSale(p.planValue, `Assinatura ${p.streamingService || 'Streaming'} - ${nameVal || phoneVal}`, p.purchaseDate || getLocalTodayDate());
                            }
                        }

                        await fetch('/api/whatsapp/suggestions/approve-all', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${token}`
                            },
                            body: JSON.stringify({ items: itemsPayload })
                        });

                        updateUI();
                        renderNotificationsUI();
                        await loadWhatsappSuggestions();
                    });

                    tr.querySelector('.btn-wa-reject-group').addEventListener('click', async () => {
                        const groupRows = Array.from(waSuggestionsTableList.querySelectorAll(`tr[data-group-key="${grp.key}"]`));
                        await Promise.all(groupRows.map(r => fetch(`/api/whatsapp/suggestions/${r.dataset.suggestionId}`, {
                            method: 'PATCH',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${token}`
                            },
                            body: JSON.stringify({ status: 'rejected' })
                        })));
                        await loadWhatsappSuggestions();
                    });
                }

                waSuggestionsTableList.appendChild(tr);
                attachCatalogAutoFill(
                    tr.querySelector('.wa-edit-service'),
                    tr.querySelector('.wa-edit-category'),
                    tr.querySelector('.wa-edit-value'),
                    tr.querySelector('.wa-edit-purchase'),
                    tr.querySelector('.wa-edit-due')
                );
            });
        });

        if (window.lucide) lucide.createIcons();
    }

    async function approveAllSuggestions() {
        if (!waSuggestionsTableList) return;
        const rows = Array.from(waSuggestionsTableList.querySelectorAll('tr[data-suggestion-id]'));
        if (rows.length === 0) return;

        try {
            if (btnWaApproveAll) {
                btnWaApproveAll.disabled = true;
                btnWaApproveAll.textContent = 'Aprovando...';
            }

            const items = rows.map(tr => {
                const gKey = tr.dataset.groupKey;
                const firstRow = waSuggestionsTableList.querySelector(`tr[data-group-key="${gKey}"]`);
                const nameInput = firstRow ? firstRow.querySelector('.wa-edit-name') : tr.querySelector('.wa-edit-name');
                const phoneInput = firstRow ? firstRow.querySelector('.wa-edit-phone') : tr.querySelector('.wa-edit-phone');
                return {
                    id: tr.dataset.suggestionId,
                    name: nameInput ? nameInput.value.trim() : '',
                    phone: phoneInput ? phoneInput.value.trim().replace(/\D/g, '') : '',
                    streamingService: tr.querySelector('.wa-edit-service').value.trim(),
                    category: tr.querySelector('.wa-edit-category').value.trim(),
                    planValue: parseFloat(tr.querySelector('.wa-edit-value').value) || 0,
                    purchaseDate: tr.querySelector('.wa-edit-purchase').value,
                    dueDate: tr.querySelector('.wa-edit-due').value
                };
            });

            items.forEach(payload => {
                const newSub = {
                    id: `sub_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
                    accountId: '',
                    streamingService: payload.streamingService,
                    category: payload.category,
                    planValue: payload.planValue,
                    purchaseDate: payload.purchaseDate,
                    dueDate: payload.dueDate
                };

                const existingCust = findCustomerByPhone(payload.phone);

                if (existingCust) {
                    const subs = getCustomerSubscriptions(existingCust);
                    subs.push(newSub);
                    existingCust.subscriptions = subs;
                } else {
                    customers.push({
                        id: Date.now() + Math.floor(Math.random() * 10000),
                        name: payload.name,
                        phone: payload.phone,
                        accountId: '',
                        streamingService: payload.streamingService,
                        category: payload.category,
                        planValue: payload.planValue,
                        purchaseDate: payload.purchaseDate,
                        startDate: payload.purchaseDate,
                        dueDate: payload.dueDate,
                        subscriptions: [newSub]
                    });
                }
            });

            await saveCustomers();

            for (const p of items) {
                if (p.planValue > 0) {
                    await recordFinanceSale(p.planValue, `Assinatura ${p.streamingService || 'Streaming'} - ${p.name || p.phone}`, p.purchaseDate || getLocalTodayDate());
                }
            }

            await fetch('/api/whatsapp/suggestions/approve-all', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ items })
            });

            updateUI();
            renderNotificationsUI();
            await loadWhatsappSuggestions();
        } catch (e) {
            alert('Erro ao aprovar todas as sugestões.');
        } finally {
            if (btnWaApproveAll) {
                btnWaApproveAll.disabled = false;
                btnWaApproveAll.textContent = 'Aprovar Tudo';
            }
        }
    }

    async function deleteAllCustomers() {
        if (!customers.length) {
            alert('Não há clientes cadastrados para remover.');
            return;
        }
        if (!confirm(`Tem certeza que deseja remover TODOS os ${customers.length} cliente(s)? Esta ação não pode ser desfeita.`)) {
            return;
        }
        try {
            if (btnDeleteAllCustomers) {
                btnDeleteAllCustomers.disabled = true;
                btnDeleteAllCustomers.textContent = 'Removendo...';
            }
            customers = [];
            await saveCustomers();
            updateUI();
            renderNotificationsUI();
        } catch (e) {
            alert('Erro ao remover todos os clientes.');
        } finally {
            if (btnDeleteAllCustomers) {
                btnDeleteAllCustomers.disabled = false;
                btnDeleteAllCustomers.innerHTML = '<i data-lucide="trash-2"></i> Remover Todos';
                if (window.lucide) lucide.createIcons();
            }
        }
    }

    async function matchAccountsFromWhatsapp() {
        if (!btnMatchAccountsWhatsapp) return;
        try {
            btnMatchAccountsWhatsapp.disabled = true;
            btnMatchAccountsWhatsapp.textContent = 'Buscando e-mails...';

            let offset = 0;
            const limit = 8;
            let hasMore = true;
            let totalChecked = 0;
            let totalMessages = 0;
            let totalMatched = 0;
            let totalCreatedAccounts = 0;
            let totalZeroMsgs = 0;
            const zeroMsgNames = [];
            let totalApiErrors = 0;
            let lastApiError = '';
            let viaInstance = 'WhatsApp Principal';

            while (hasMore) {
                const res = await fetch('/api/whatsapp/match-accounts', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ offset, limit })
                });

                const rawText = await res.text();
                let data = {};
                try {
                    data = rawText ? JSON.parse(rawText) : {};
                } catch {
                    throw new Error(`Resposta inválida do servidor (HTTP ${res.status}).`);
                }

                if (!res.ok) {
                    alert(data.error || 'Erro ao vincular contas pelas conversas.');
                    return;
                }

                totalChecked += Number(data.customersChecked || 0);
                totalMessages += Number(data.messagesScanned || 0);
                totalMatched += Number(data.matchedCount || 0);
                totalCreatedAccounts += Number(data.createdAccountsCount || 0);
                totalZeroMsgs += Number(data.chatsWithZeroMessages || 0);
                if (Array.isArray(data.zeroMessageCustomers)) {
                    data.zeroMessageCustomers.forEach(n => {
                        if (zeroMsgNames.length < 10 && !zeroMsgNames.includes(n)) zeroMsgNames.push(n);
                    });
                }
                totalApiErrors += Number(data.apiErrors || 0);
                if (data.lastApiError) lastApiError = data.lastApiError;
                if (data.viaInstance) viaInstance = data.viaInstance;

                let shouldRefreshUI = false;
                if (Array.isArray(data.accounts)) {
                    accounts = data.accounts;
                    localStorage.setItem(LS_ACCOUNTS_KEY, JSON.stringify(accounts));
                    shouldRefreshUI = true;
                }
                if (Array.isArray(data.customers)) {
                    customers = data.customers;
                    localStorage.setItem(LS_CUSTOMERS_KEY, JSON.stringify(customers));
                    shouldRefreshUI = true;
                }
                if (shouldRefreshUI) {
                    updateUI();
                    renderNotificationsUI();
                }

                hasMore = Boolean(data.hasMore);
                offset = Number(data.nextOffset || 0);

                if (hasMore) {
                    const totalTarget = Number(data.totalCustomers || totalChecked);
                    btnMatchAccountsWhatsapp.textContent = `Buscando (${totalChecked}/${totalTarget})...`;
                }
            }

            let summary = `Vinculação concluída (${viaInstance}): ${totalChecked} cliente(s) verificado(s), ${totalMessages} mensagem(ns) lida(s), ${totalMatched} conta(s) vinculada(s)${totalCreatedAccounts > 0 ? ` (${totalCreatedAccounts} nova(s) criada(s) em Contas e Telas)` : ''}.`;
            if (totalZeroMsgs > 0) {
                const namesList = zeroMsgNames.length > 0 ? ` (${zeroMsgNames.join(', ')})` : '';
                summary += `\n\n${totalZeroMsgs} cliente(s) retornaram 0 mensagens${namesList}.`;
            }
            if (totalApiErrors > 0) {
                summary += `\n\nAviso: ${totalApiErrors} erro(s) ao consultar a Evolution API (${lastApiError || 'erro desconhecido'}).`;
            }
            alert(summary);
        } catch (e) {
            alert(e?.message || 'Erro ao vincular contas pelo WhatsApp.');
        } finally {
            btnMatchAccountsWhatsapp.disabled = false;
            btnMatchAccountsWhatsapp.innerHTML = '<i data-lucide="link"></i> Vincular Contas pelo WhatsApp';
            if (window.lucide) lucide.createIcons();
        }
    }

    async function rejectAllSuggestions() {
        if (!confirm('Descartar todas as sugestões pendentes?')) return;
        try {
            if (btnWaRejectAll) {
                btnWaRejectAll.disabled = true;
                btnWaRejectAll.textContent = 'Descartando...';
            }
            await fetch('/api/whatsapp/suggestions', {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            await loadWhatsappSuggestions();
        } catch (e) {
            alert('Erro ao descartar sugestões.');
        } finally {
            if (btnWaRejectAll) {
                btnWaRejectAll.disabled = false;
                btnWaRejectAll.textContent = 'Descartar Tudo';
            }
        }
    }

    // Helper to style platform logo backgrounds
    function getPlatformBgClass(platform) {
        const plat = platform.toLowerCase();
        if (plat.includes('netflix')) return 'bg-netflix';
        if (plat.includes('prime') || plat.includes('amazon')) return 'bg-prime';
        if (plat.includes('disney')) return 'bg-disney';
        if (plat.includes('max') || plat.includes('hbo')) return 'bg-max';
        if (plat.includes('paramount')) return 'bg-paramount';
        if (plat.includes('spotify')) return 'bg-spotify';
        if (plat.includes('youtube')) return 'bg-youtube';
        if (plat.includes('claro')) return 'bg-claro';
        if (plat.includes('vivo')) return 'bg-vivo';
        if (plat.includes('globoplay')) return 'bg-globoplay';
        if (plat.includes('sky')) return 'bg-sky';
        if (plat.includes('iptv')) return 'bg-iptv';
        return 'bg-generic';
    }
});
