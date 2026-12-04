
// ==========================================
// FRESH FIRST - SALES MANAGEMENT
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

    const API = "/api";

    // --------------------------------------
    // HTML ELEMENTS
    // --------------------------------------

    const saleDate = document.getElementById("saleDate");
    const saleMessage = document.getElementById("saleMessage");

    const customerField = document.getElementById("customerField");
    const customerSelect = document.getElementById("customerSelect");
    const customerTypeInputs = document.querySelectorAll(
        'input[name="customerType"]'
    );

    const saleTypeDisplay = document.getElementById("saleTypeDisplay");

    const productSelect = document.getElementById("productSelect");
    const itemQuantity = document.getElementById("itemQuantity");
    const itemPrice = document.getElementById("itemPrice");

    const addItemButton = document.getElementById("addItemButton");
    const saleItemsBody = document.getElementById("saleItemsBody");
    const grandTotal = document.getElementById("grandTotal");

    const clearSaleButton = document.getElementById("clearSaleButton");
    const completeSaleButton = document.getElementById("completeSaleButton");

    const salesHistoryBody = document.getElementById("salesHistoryBody");
    const refreshSalesButton = document.getElementById("refreshSales");
    const logoutButton = document.getElementById("logoutButton");

    let products = [];
    let customers = [];
    let billItems = [];
    let isSubmitting = false;

    // --------------------------------------
    // REQUIRED ELEMENT CHECK
    // --------------------------------------

    const requiredElements = [
        saleDate,
        saleMessage,
        customerField,
        customerSelect,
        saleTypeDisplay,
        productSelect,
        itemQuantity,
        itemPrice,
        addItemButton,
        saleItemsBody,
        grandTotal,
        clearSaleButton,
        completeSaleButton,
        salesHistoryBody,
        refreshSalesButton
    ];

    if (requiredElements.some(element => !element)) {
        console.error(
            "Fresh First Sales: Required HTML elements are missing."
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
            throw new Error(
                data.message ||
                data.error ||
                "Request failed."
            );
        }

        return data;
    }

    // --------------------------------------
    // COMMON FUNCTIONS
    // --------------------------------------

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function money(value) {

        return Number(value || 0).toLocaleString("en-IN", {
            style: "currency",
            currency: "INR",
            minimumFractionDigits: 2
        });
    }

    function showMessage(message, type = "error") {

        saleMessage.textContent = message;
        saleMessage.className = `message show ${type}`;

        clearTimeout(showMessage.timer);

        showMessage.timer = setTimeout(() => {
            saleMessage.className = "message";
        }, 5000);
    }

    function getArray(data, keys) {

        if (Array.isArray(data)) return data;

        for (const key of keys) {
            if (Array.isArray(data[key])) {
                return data[key];
            }
        }

        return [];
    }

    function getProductId(product) {
        return product.product_id ?? product.id;
    }

    function getProductName(product) {
        return product.product_name ?? product.name ?? "Unknown Product";
    }

    function getProductQuantity(product) {

        return Number(
            product.quantity ??
            product.stock_quantity ??
            product.available_quantity ??
            product.current_stock ??
            0
        );
    }

    function getProductPrice(product) {

        return Number(
            product.unit_price ??
            product.selling_price ??
            product.price ??
            product.sale_price ??
            0
        );
    }

    function getCustomerId(customer) {
        return customer.customer_id ?? customer.id;
    }

    function getCustomerName(customer) {
        return customer.customer_name ?? customer.name ?? "Unknown";
    }

    function getSelectedCustomerType() {

        const selected = document.querySelector(
            'input[name="customerType"]:checked'
        );

        return selected ? selected.value : "walkin";
    }

    // --------------------------------------
    // DATE AND TIME
    // --------------------------------------

    function updateDateTime() {

        saleDate.value = new Date().toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "medium"
        });
    }

    updateDateTime();

    // --------------------------------------
    // LOAD PRODUCTS
    // --------------------------------------

    async function loadProducts() {

        productSelect.innerHTML = `
            <option value="">Loading products...</option>
        `;

        try {

            const data = await apiRequest("/products");

            products = getArray(data, ["products", "data"]);

            productSelect.innerHTML = `
                <option value="">Select Product</option>
            `;

            const availableProducts = products.filter(product => {

                const active =
                    product.is_active === undefined ||
                    Number(product.is_active) === 1;

                return active && getProductQuantity(product) > 0;
            });

            availableProducts.forEach(product => {

                const option = document.createElement("option");

                option.value = getProductId(product);

                option.textContent =
                    `${getProductName(product)} - Available: ${getProductQuantity(product)}`;

                productSelect.appendChild(option);
            });

            if (availableProducts.length === 0) {

                productSelect.innerHTML = `
                    <option value="">No available products</option>
                `;
            }

        } catch (error) {

            productSelect.innerHTML = `
                <option value="">Unable to load products</option>
            `;

            showMessage(
                "Unable to load products: " + error.message
            );
        }
    }

    // --------------------------------------
    // LOAD CUSTOMERS
    // --------------------------------------

    async function loadCustomers() {

        customerSelect.innerHTML = `
            <option value="">Loading customers...</option>
        `;

        try {

            const data = await apiRequest("/customers");

            customers = getArray(data, ["customers", "data"]);

            customerSelect.innerHTML = `
                <option value="">Select customer</option>
            `;

            customers.forEach(customer => {

                const option = document.createElement("option");

                option.value = getCustomerId(customer);

                option.textContent = getCustomerName(customer);

                customerSelect.appendChild(option);
            });

            if (customers.length === 0) {

                customerSelect.innerHTML = `
                    <option value="">No registered customers</option>
                `;
            }

        } catch (error) {

            customers = [];

            customerSelect.innerHTML = `
                <option value="">Unable to load customers</option>
            `;

            console.error("Customer loading error:", error);
        }
    }

    // --------------------------------------
    // CUSTOMER TYPE
    // --------------------------------------

    function updateCustomerType() {

        const type = getSelectedCustomerType();

        if (type === "registered") {

            customerField.hidden = false;
            saleTypeDisplay.value = "Registered Sale";

        } else {

            customerField.hidden = true;
            customerSelect.value = "";
            saleTypeDisplay.value = "Walk-in Sale";
        }
    }

    customerTypeInputs.forEach(input => {
        input.addEventListener("change", updateCustomerType);
    });

    // --------------------------------------
    // AUTO-FILL PRODUCT PRICE
    // --------------------------------------

    productSelect.addEventListener("change", () => {

        const id = productSelect.value;

        const product = products.find(item =>
            String(getProductId(item)) === String(id)
        );

        if (!product) {
            itemPrice.value = "";
            return;
        }

        itemPrice.value = getProductPrice(product).toFixed(2);

        itemQuantity.value = 1;
    });

    // --------------------------------------
    // BILL TOTAL
    // --------------------------------------

    function calculateGrandTotal() {

        const total = billItems.reduce((sum, item) => {
            return sum + item.quantity * item.unitPrice;
        }, 0);

        grandTotal.textContent = money(total);

        completeSaleButton.disabled =
            billItems.length === 0 || isSubmitting;

        return total;
    }

    // --------------------------------------
    // DISPLAY BILL
    // --------------------------------------

    function renderBill() {

        saleItemsBody.innerHTML = "";

        if (billItems.length === 0) {

            saleItemsBody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        No products added to this bill.
                    </td>
                </tr>
            `;

            calculateGrandTotal();
            return;
        }

        billItems.forEach((item, index) => {

            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${escapeHTML(item.name)}</td>
                <td class="num">${item.available}</td>
                <td class="num">${item.quantity}</td>
                <td class="num">${money(item.unitPrice)}</td>
                <td class="num">${money(item.quantity * item.unitPrice)}</td>
                <td>
                    <button
                        type="button"
                        class="btn btn-danger"
                        data-remove="${index}">
                        Remove
                    </button>
                </td>
            `;

            saleItemsBody.appendChild(row);
        });

        calculateGrandTotal();
    }

    // --------------------------------------
    // ADD PRODUCT TO BILL
    // --------------------------------------

    function addProductToBill() {

        const productId = productSelect.value;

        const quantity = Number(itemQuantity.value);
        const unitPrice = Number(itemPrice.value);

        if (!productId) {
            showMessage("Please select a product.");
            productSelect.focus();
            return;
        }

        if (!Number.isInteger(quantity) || quantity <= 0) {
            showMessage("Please enter a valid quantity.");
            itemQuantity.focus();
            return;
        }

        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
            showMessage("Please enter a valid unit price.");
            itemPrice.focus();
            return;
        }

        const product = products.find(item =>
            String(getProductId(item)) === String(productId)
        );

        if (!product) {
            showMessage("Selected product was not found.");
            return;
        }

        const available = getProductQuantity(product);

        if (available <= 0) {
            showMessage("This product is out of stock.");
            return;
        }

        const existingItem = billItems.find(item =>
            String(item.productId) === String(productId)
        );

        const alreadyAdded = existingItem
            ? existingItem.quantity
            : 0;

        if (quantity + alreadyAdded > available) {
            showMessage(
                `Only ${available} units are available for ${getProductName(product)}.`
            );
            return;
        }

        if (existingItem) {

            existingItem.quantity += quantity;
            existingItem.unitPrice = unitPrice;

        } else {

            billItems.push({
                productId: productId,
                name: getProductName(product),
                available: available,
                quantity: quantity,
                unitPrice: unitPrice
            });
        }

        renderBill();

        productSelect.value = "";
        itemQuantity.value = 1;
        itemPrice.value = "";

        showMessage("Product added to bill.", "success");
    }

    addItemButton.addEventListener("click", addProductToBill);

    // --------------------------------------
    // REMOVE PRODUCT FROM BILL
    // --------------------------------------

    saleItemsBody.addEventListener("click", event => {

        const button = event.target.closest("[data-remove]");

        if (!button) return;

        const index = Number(button.dataset.remove);

        if (!Number.isInteger(index) || !billItems[index]) {
            return;
        }

        billItems.splice(index, 1);

        renderBill();

        showMessage("Product removed from bill.", "success");
    });

    // --------------------------------------
    // CLEAR BILL
    // --------------------------------------

    function clearBill() {

        if (billItems.length > 0) {

            const confirmed = confirm(
                "Are you sure you want to clear this bill?"
            );

            if (!confirmed) return;
        }

        billItems = [];

        renderBill();

        productSelect.value = "";
        itemQuantity.value = 1;
        itemPrice.value = "";

        showMessage("Bill cleared.", "success");
    }

    clearSaleButton.addEventListener("click", clearBill);

    // --------------------------------------
    // COMPLETE SALE
    // --------------------------------------

    async function completeSale() {

        if (isSubmitting) return;

        if (billItems.length === 0) {
            showMessage("Please add products before completing the sale.");
            return;
        }

        const customerType = getSelectedCustomerType();

        let customerId = null;

        if (customerType === "registered") {

            customerId = customerSelect.value;

            if (!customerId) {
                showMessage("Please select a registered customer.");
                customerSelect.focus();
                return;
            }
        }

        const total = calculateGrandTotal();

        if (!Number.isFinite(total) || total <= 0) {
            showMessage("The bill total must be greater than zero.");
            return;
        }

        const confirmed = confirm(
            `Complete this sale for ${money(total)}?`
        );

        if (!confirmed) return;

        const saleData = {
            customer_type: customerType,
            customer_id: customerId,
            items: billItems.map(item => ({
                product_id: item.productId,
                quantity: item.quantity,
                unit_price: item.unitPrice
            })),
            total_amount: total
        };

        isSubmitting = true;
        completeSaleButton.disabled = true;
        completeSaleButton.textContent = "Processing...";

        try {

            const result = await apiRequest("/sales", {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(saleData)
            });

            billItems = [];

            renderBill();

            productSelect.value = "";
            itemQuantity.value = 1;
            itemPrice.value = "";

            await Promise.all([
                loadProducts(),
                loadSalesHistory()
            ]);

            showMessage(
                result.message || "Sale completed successfully!",
                "success"
            );

        } catch (error) {

            showMessage(
                "Unable to complete sale: " + error.message
            );

        } finally {

            isSubmitting = false;
            completeSaleButton.textContent = "Complete Sale";
            completeSaleButton.disabled = billItems.length === 0;
        }
    }

    completeSaleButton.addEventListener("click", completeSale);

    // --------------------------------------
    // LOAD SALES HISTORY
    // --------------------------------------

    async function loadSalesHistory() {

        salesHistoryBody.innerHTML = `
            <tr>
                <td colspan="6" class="empty">
                    Loading sales...
                </td>
            </tr>
        `;

        try {

            const data = await apiRequest("/sales");

            const sales = getArray(data, [
                "sales",
                "history",
                "records",
                "data"
            ]);

            salesHistoryBody.innerHTML = "";

            if (sales.length === 0) {

                salesHistoryBody.innerHTML = `
                    <tr>
                        <td colspan="6" class="empty">
                            No sales records found.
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

                const customer =
                    sale.customer_name ??
                    sale.customer ??
                    (
                        sale.customer_type === "walkin"
                            ? "Walk-in Customer"
                            : "-"
                    );

                const status =
                    sale.sale_status ??
                    sale.status ??
                    "COMPLETED";

                const items =
                    sale.total_items ??
                    sale.item_count ??
                    sale.total_quantity ??
                    "-";

                const amount =
                    sale.total_amount ??
                    sale.total ??
                    0;

                row.innerHTML = `
                    <td>${escapeHTML(saleId)}</td>
                    <td>${escapeHTML(date)}</td>
                    <td>${escapeHTML(customer)}</td>
                    <td>${escapeHTML(status)}</td>
                    <td class="num">${escapeHTML(items)}</td>
                    <td class="num">${money(amount)}</td>
                `;

                salesHistoryBody.appendChild(row);
            });

        } catch (error) {

            salesHistoryBody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        Unable to load sales history.
                    </td>
                </tr>
            `;

            showMessage(
                "Unable to load sales history: " + error.message
            );
        }
    }

    // --------------------------------------
    // REFRESH PAGE DATA
    // --------------------------------------

    async function refreshSales() {

        refreshSalesButton.disabled = true;
        refreshSalesButton.textContent = "Refreshing...";

        try {

            await Promise.all([
                loadProducts(),
                loadCustomers(),
                loadSalesHistory()
            ]);

            showMessage("Sales information refreshed.", "success");

        } finally {

            refreshSalesButton.disabled = false;
            refreshSalesButton.textContent = "↻ Refresh";
        }
    }

    refreshSalesButton.addEventListener("click", refreshSales);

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
    // INITIALIZE PAGE
    // --------------------------------------

    updateCustomerType();

    renderBill();

    loadProducts();
    loadCustomers();
    loadSalesHistory();

});
