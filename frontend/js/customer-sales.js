
// ==========================================
// FRESH FIRST - CUSTOMER SALES MANAGEMENT
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

    const API = "/api";

    // --------------------------------------
    // HTML ELEMENTS
    // --------------------------------------

    const customerForm = document.getElementById("customerForm");
    const customerName = document.getElementById("customerName");
    const customerPhone = document.getElementById("customerPhone");

    const searchInput = document.getElementById("customerSearch");

    const customersBody = document.getElementById("customersTableBody");
    const historyBody = document.getElementById("customerHistoryBody");

    const messageBox = document.getElementById("customerMessage");

    const totalCustomers = document.getElementById("totalCustomers");
    const totalCustomerSales = document.getElementById("totalCustomerSales");
    const totalCustomerSpending = document.getElementById("totalCustomerSpending");

    const saveButton = document.getElementById("saveCustomerButton");
    const refreshButton = document.getElementById("refreshCustomers");
    const clearHistoryButton = document.getElementById("clearHistoryButton");

    const selectedCustomerName = document.getElementById("selectedCustomerName");
    const logoutButton = document.getElementById("logoutButton");

    let customers = [];
    let selectedCustomer = null;

    // --------------------------------------
    // CHECK REQUIRED ELEMENTS
    // --------------------------------------

    const requiredElements = [
        customerForm,
        customerName,
        customerPhone,
        searchInput,
        customersBody,
        historyBody,
        saveButton,
        refreshButton,
        clearHistoryButton,
        selectedCustomerName
    ];

    if (requiredElements.some(element => !element)) {
        console.error(
            "Fresh First Customer Sales: One or more required HTML elements are missing."
        );
        return;
    }

    // --------------------------------------
    // API REQUEST
    // --------------------------------------

    async function apiRequest(url, options = {}) {

        const response = await fetch(API + url, {
            credentials: "include",
            ...options,
            headers: {
                ...(options.headers || {})
            }
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                data.error ||
                data.message ||
                `Request failed (${response.status})`
            );
        }

        if (data.status === "error") {
            throw new Error(data.message || data.error || "Request failed.");
        }

        return data;
    }

    // --------------------------------------
    // COMMON FUNCTIONS
    // --------------------------------------

    function showMessage(message, type = "error") {

        if (!messageBox) {
            console.log(message);
            return;
        }

        messageBox.textContent = message;
        messageBox.className = `message show ${type}`;

        clearTimeout(showMessage.timer);

        showMessage.timer = setTimeout(() => {
            messageBox.className = "message";
        }, 5000);
    }

    function money(value) {

        const amount = Number(value || 0);

        return amount.toLocaleString("en-IN", {
            style: "currency",
            currency: "INR",
            minimumFractionDigits: 2
        });
    }

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function customerId(customer) {
        return customer.customer_id ?? customer.id;
    }

    function customerNameValue(customer) {
        return customer.customer_name ?? customer.name ?? "Unknown";
    }

    function customerPhoneValue(customer) {
        return customer.phone ?? customer.phone_number ?? "";
    }

    function getCustomerArray(data) {

        if (Array.isArray(data)) return data;

        if (Array.isArray(data.customers)) return data.customers;

        if (Array.isArray(data.data)) return data.data;

        return [];
    }

    function getSalesArray(data) {

        if (Array.isArray(data)) return data;

        if (Array.isArray(data.sales)) return data.sales;

        if (Array.isArray(data.history)) return data.history;

        if (Array.isArray(data.records)) return data.records;

        if (Array.isArray(data.data)) return data.data;

        return [];
    }

    // --------------------------------------
    // LOAD CUSTOMERS
    // --------------------------------------

    async function loadCustomers() {

        customersBody.innerHTML = `
            <tr>
                <td colspan="6" class="empty">
                    Loading customers...
                </td>
            </tr>
        `;

        try {

            const data = await apiRequest("/customers");

            customers = getCustomerArray(data);

            renderCustomers();
            updateStatistics();

        } catch (error) {

            customers = [];

            customersBody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        Unable to load customers.
                    </td>
                </tr>
            `;

            updateStatistics();

            showMessage(
                "Unable to retrieve customers: " + error.message
            );
        }
    }

    // --------------------------------------
    // DISPLAY CUSTOMER TABLE
    // --------------------------------------

    function renderCustomers() {

        const search = searchInput.value.trim().toLowerCase();

        const filtered = customers.filter(customer => {

            const name = String(customerNameValue(customer)).toLowerCase();

            const phone = String(customerPhoneValue(customer)).toLowerCase();

            return name.includes(search) || phone.includes(search);
        });

        customersBody.innerHTML = "";

        if (filtered.length === 0) {

            customersBody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        No customers found.
                    </td>
                </tr>
            `;

            return;
        }

        filtered.forEach(customer => {

            const id = customerId(customer);
            const name = customerNameValue(customer);
            const phone = customerPhoneValue(customer);

            const purchases = Number(
                customer.total_purchases ??
                customer.purchase_count ??
                0
            );

            const spending = Number(
                customer.total_spending ??
                customer.total_amount ??
                0
            );

            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${escapeHTML(id)}</td>
                <td>${escapeHTML(name)}</td>
                <td>${escapeHTML(phone || "-")}</td>
                <td>${purchases}</td>
                <td>${money(spending)}</td>
                <td>
                    <button
                        type="button"
                        class="btn btn-light"
                        data-view="${escapeHTML(id)}">
                        View Sales
                    </button>
                </td>
            `;

            customersBody.appendChild(row);
        });
    }

    // --------------------------------------
    // CUSTOMER STATISTICS
    // --------------------------------------

    function updateStatistics() {

        const salesCount = customers.reduce((sum, customer) => {

            return sum + Number(
                customer.total_purchases ??
                customer.purchase_count ??
                0
            );

        }, 0);

        const spending = customers.reduce((sum, customer) => {

            return sum + Number(
                customer.total_spending ??
                customer.total_amount ??
                0
            );

        }, 0);

        if (totalCustomers) {
            totalCustomers.textContent = customers.length;
        }

        if (totalCustomerSales) {
            totalCustomerSales.textContent = salesCount;
        }

        if (totalCustomerSpending) {
            totalCustomerSpending.textContent = money(spending);
        }
    }

    // --------------------------------------
    // ADD CUSTOMER
    // --------------------------------------

    async function addCustomer(event) {

        event.preventDefault();

        const name = customerName.value.trim();
        const phone = customerPhone.value.trim();

        if (!name) {
            showMessage("Please enter the customer name.");
            customerName.focus();
            return;
        }

        if (!phone) {
            showMessage("Please enter the phone number.");
            customerPhone.focus();
            return;
        }

        if (!/^[0-9+\-\s()]{7,20}$/.test(phone)) {
            showMessage("Please enter a valid phone number.");
            customerPhone.focus();
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {

            const result = await apiRequest("/customers", {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    customer_name: name,
                    phone: phone
                })

            });

            customerForm.reset();

            await loadCustomers();

            showMessage(
                result.message || "Customer added successfully!",
                "success"
            );

        } catch (error) {

            showMessage(
                "Unable to add customer: " + error.message
            );

        } finally {

            saveButton.disabled = false;
            saveButton.textContent = "+ Add Customer";
        }
    }

    // --------------------------------------
    // CUSTOMER PURCHASE HISTORY
    // --------------------------------------

    async function loadCustomerHistory(id, name) {

        selectedCustomer = {
            id: id,
            name: name
        };

        selectedCustomerName.textContent =
            "Purchase History: " + name;

        historyBody.innerHTML = `
            <tr>
                <td colspan="6" class="empty">
                    Loading purchase history...
                </td>
            </tr>
        `;

        try {

            const data = await apiRequest(
                `/customers/${encodeURIComponent(id)}/sales`
            );

            const sales = getSalesArray(data);

            historyBody.innerHTML = "";

            if (sales.length === 0) {

                historyBody.innerHTML = `
                    <tr>
                        <td colspan="6" class="empty">
                            No purchases found for this customer.
                        </td>
                    </tr>
                `;

                return;
            }

            sales.forEach(sale => {

                const row = document.createElement("tr");

                const saleId = sale.sale_id ?? sale.id ?? "-";

                const dateValue =
                    sale.sale_date ??
                    sale.created_at ??
                    sale.date;

                const date = dateValue
                    ? new Date(dateValue).toLocaleString("en-IN")
                    : "-";

                const productNames =
                    sale.products ??
                    sale.product_names ??
                    sale.product_name ??
                    "-";

                const quantity =
                    sale.total_quantity ??
                    sale.quantity ??
                    "-";

                const total =
                    sale.total_amount ??
                    sale.total ??
                    0;

                const status =
                    sale.sale_status ??
                    sale.status ??
                    "COMPLETED";

                row.innerHTML = `
                    <td>${escapeHTML(saleId)}</td>
                    <td>${escapeHTML(date)}</td>
                    <td>${escapeHTML(productNames)}</td>
                    <td>${escapeHTML(quantity)}</td>
                    <td>${money(total)}</td>
                    <td>${escapeHTML(status)}</td>
                `;

                historyBody.appendChild(row);
            });

        } catch (error) {

            historyBody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        Unable to retrieve purchase history.
                    </td>
                </tr>
            `;

            showMessage(
                "Unable to load customer sales: " + error.message
            );
        }
    }

    // --------------------------------------
    // VIEW CUSTOMER SALES
    // --------------------------------------

    customersBody.addEventListener("click", event => {

        const button = event.target.closest("[data-view]");

        if (!button) return;

        const id = button.dataset.view;

        const customer = customers.find(item =>
            String(customerId(item)) === String(id)
        );

        if (!customer) return;

        loadCustomerHistory(
            id,
            customerNameValue(customer)
        );
    });

    // --------------------------------------
    // SEARCH CUSTOMERS
    // --------------------------------------

    searchInput.addEventListener("input", renderCustomers);

    // --------------------------------------
    // CLEAR HISTORY SELECTION
    // --------------------------------------

    clearHistoryButton.addEventListener("click", () => {

        selectedCustomer = null;

        selectedCustomerName.textContent =
            "Select a customer to view purchase history.";

        historyBody.innerHTML = `
            <tr>
                <td colspan="6" class="empty">
                    No customer selected.
                </td>
            </tr>
        `;
    });

    // --------------------------------------
    // REFRESH CUSTOMERS AND HISTORY
    // --------------------------------------

    async function refreshCustomers() {

        refreshButton.disabled = true;
        refreshButton.textContent = "Refreshing...";

        try {

            await loadCustomers();

            if (selectedCustomer) {

                const currentCustomer = selectedCustomer;

                const stillExists = customers.find(customer =>
                    String(customerId(customer)) === String(currentCustomer.id)
                );

                if (stillExists) {

                    await loadCustomerHistory(
                        currentCustomer.id,
                        customerNameValue(stillExists)
                    );

                } else {

                    selectedCustomer = null;

                    selectedCustomerName.textContent =
                        "Select a customer to view purchase history.";

                    historyBody.innerHTML = `
                        <tr>
                            <td colspan="6" class="empty">
                                No customer selected.
                            </td>
                        </tr>
                    `;
                }
            }

        } catch (error) {

            showMessage("Refresh failed: " + error.message);

        } finally {

            refreshButton.disabled = false;
            refreshButton.textContent = "↻ Refresh";
        }
    }

    // --------------------------------------
    // LOGOUT
    // --------------------------------------

    if (logoutButton) {

        logoutButton.addEventListener("click", async event => {

            event.preventDefault();

            if (!confirm("Are you sure you want to logout?")) {
                return;
            }

            try {

                await apiRequest("/logout", {
                    method: "POST"
                });

                window.location.href = "login.html";

            } catch (error) {

                showMessage(
                    "Unable to logout: " + error.message
                );
            }
        });
    }

    // --------------------------------------
    // EVENT LISTENERS
    // --------------------------------------

    customerForm.addEventListener("submit", addCustomer);

    refreshButton.addEventListener("click", refreshCustomers);

    // --------------------------------------
    // INITIALIZE PAGE
    // --------------------------------------

    loadCustomers();

});
