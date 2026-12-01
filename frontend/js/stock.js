
// =============================================
// FRESH FIRST - STOCK MANAGEMENT
// =============================================

document.addEventListener("DOMContentLoaded", () => {
    const API = "";
    const $ = id => document.getElementById(id);

    let products = [];
    let categories = [];
    let editingProductId = null;

    const form = $("productForm");
    const table = $("productTable");
    const categorySelect = $("category");
    const saveButton = $("saveButton");
    const TABLE_COLUMNS = 10;

    // =============================================
    // COMMON FUNCTIONS
    // =============================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function showMessage(message, error = false) {
        const box = $("stockMessage");
        if (!box) return;

        box.textContent = message;
        box.style.color = error ? "#dc2626" : "#15803d";
    }

    async function apiRequest(url, options = {}) {
        const response = await fetch(API + url, {
            credentials: "include",
            ...options,
            headers: {
                ...(options.body ? {
                    "Content-Type": "application/json"
                } : {}),
                ...(options.headers || {})
            }
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (response.status === 401 || response.status === 403) {
            if (response.status === 401) {
                window.location.href = "login.html";
            }

            throw new Error(data.message || "You are not authorized.");
        }

        if (!response.ok || data.status !== "success") {
            throw new Error(data.message || "Request failed.");
        }

        return data;
    }

    function formatDate(value) {
        if (!value) return "—";

        const date = new Date(
            String(value).substring(0, 10) + "T00:00:00"
        );

        if (Number.isNaN(date.getTime())) return "—";

        return date.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    function formatMoney(value) {
        if (value === null || value === undefined || value === "") {
            return "—";
        }

        const amount = Number(value);

        return Number.isFinite(amount)
            ? "₹" + amount.toFixed(2)
            : "—";
    }

    // =============================================
    // USER PROFILE
    // =============================================

    async function loadUser() {
        const data = await apiRequest("/api/me");
        const user = data.user || {};

        const name = user.full_name || user.username || "User";
        const role = user.role || "";

        if ($("profileName")) $("profileName").textContent = name;
        if ($("profileRole")) $("profileRole").textContent = role;
        if ($("avatar")) $("avatar").textContent = name.charAt(0).toUpperCase();
        if ($("dropdownName")) $("dropdownName").textContent = name;
        if ($("dropdownRole")) $("dropdownRole").textContent = role;

        localStorage.setItem("user", JSON.stringify(user));
        localStorage.setItem("freshFirstUser", JSON.stringify(user));
        localStorage.setItem("username", user.username || "");
        localStorage.setItem("role", role);

        return user;
    }

    window.toggleProfileMenu = function(event) {
        event?.stopPropagation();

        const dropdown = $("profileDropdown");
        const trigger = $("profileTrigger");

        if (!dropdown || !trigger) return;

        const isOpen = dropdown.classList.toggle("show");
        trigger.setAttribute("aria-expanded", String(isOpen));
    };

    document.addEventListener("click", event => {
        const container = $("profileContainer");
        const dropdown = $("profileDropdown");
        const trigger = $("profileTrigger");

        if (container && !container.contains(event.target)) {
            dropdown?.classList.remove("show");
            trigger?.setAttribute("aria-expanded", "false");
        }
    });

    window.logout = async function() {
        if (!confirm("Are you sure you want to logout?")) return;

        try {
            await apiRequest("/api/logout", {
                method: "POST"
            });
        } catch (error) {
            console.error("Logout error:", error);
        }

        [
            "user",
            "freshFirstUser",
            "username",
            "role"
        ].forEach(key => localStorage.removeItem(key));

        window.location.href = "login.html";
    };

    // =============================================
    // PRODUCT IMAGES
    // Images: frontend/images/products/
    // =============================================

    const DEFAULT_FALLBACK_IMAGE =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'%3E%3Crect width='80' height='80' rx='12' fill='%23f0eafa'/%3E%3Ctext x='50%25' y='54%25' font-size='36' text-anchor='middle' dominant-baseline='middle'%3E%F0%9F%A5%AC%3C/text%3E%3C/svg%3E";

    const productImageNames = [
        "apple", "banana", "chikoo", "coconut",
        "dragonfruit", "drogonfruit", "grapes", "guava", "jackfruit",
        "kiwi", "lemon", "mango", "orange", "papaya",
        "pineapple", "pomegranate", "strawberry",
        "sweetlime", "watermelon",

        "beans", "beetroot", "brinjal", "broccoli",
        "cabbage", "capsicum", "carrot", "cauliflower",
        "cucumber", "mushroom", "onion", "peas",
        "potato", "pumpkin", "radish", "spinach",
        "sweetcorn", "tomato",

        "butter", "buttermilk", "cheese", "cream",
        "curd", "ghee", "milk", "paneer", "yogurt",

        "bread", "bun", "biscuit", "cake",
        "croissant", "donut"
    ];

    function findProductImageName(productName) {
        const name = String(productName || "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");

        if (name.includes("dragonfruit")) {
            return "drogonfruit";
        }

        return productImageNames.find(item =>
            name === item || name.includes(item)
        ) || null;
    }

    function setProductImage(img, productName) {
        if (!img) return;

        const imageName = findProductImageName(productName);

        if (!imageName) {
            img.onerror = null;
            img.src = DEFAULT_FALLBACK_IMAGE;
            return;
        }

        const extensions = ["jpg", "jpeg", "png", "webp"];
        let index = 0;

        function tryNextImage() {
            if (index >= extensions.length) {
                img.onerror = null;
                img.src = DEFAULT_FALLBACK_IMAGE;
                return;
            }

            img.src =
                `images/products/${imageName}.${extensions[index++]}`;
        }

        img.onerror = tryNextImage;
        tryNextImage();
    }

    function updateImagePreview() {
        const name = $("productName")?.value.trim() || "";
        const preview = $("productImagePreview");
        const imageText = $("productImageText");

        if (!name) {
            if (preview) preview.src = DEFAULT_FALLBACK_IMAGE;

            if (imageText) {
                imageText.textContent =
                    "Enter a product name to find its matching saved project image.";
            }

            return;
        }

        if (imageText) imageText.textContent = `Image for ${name}`;

        setProductImage(preview, name);
    }

    $("productName")?.addEventListener("input", updateImagePreview);

    // =============================================
    // LOAD CATEGORIES
    // =============================================

    async function loadCategories() {
        const data = await apiRequest("/api/categories");

        categories = data.categories || [];

        const categoryFilter = $("categoryFilter");

        if (categorySelect) {
            const previousValue = categorySelect.value;

            categorySelect.innerHTML =
                '<option value="">Select Category</option>';

            categories.forEach(category => {
                const option = document.createElement("option");
                option.value = category.category_name;
                option.textContent = category.category_name;
                categorySelect.appendChild(option);
            });

            categorySelect.value = previousValue;
        }

        if (categoryFilter) {
            const previousValue = categoryFilter.value;

            categoryFilter.innerHTML =
                '<option value="">All Categories</option>';

            categories.forEach(category => {
                const option = document.createElement("option");
                option.value = category.category_name;
                option.textContent = category.category_name;
                categoryFilter.appendChild(option);
            });

            categoryFilter.value = previousValue;
        }
    }

    // =============================================
    // PRIORITY AND STATUS
    // =============================================

    function getPriority(product) {
        return String(product.priority || "INSPECTION").toUpperCase();
    }

    function getStatus(product) {
        const priority = getPriority(product);

        if (priority === "CRITICAL") return "Expired";
        if (priority === "HIGH") return "Warning";
        if (priority === "MEDIUM") return "Near Expiry";
        if (priority === "INSPECTION") return "Inspection";

        return "Safe";
    }

    function getStatusClass(status) {
        if (status === "Safe") return "safe";
        if (status === "Expired") return "unsafe";
        if (status === "Inspection") return "inspection";

        return "warning";
    }

    function getPriorityClass(priority) {
        if (priority === "LOW") return "safe";
        if (priority === "CRITICAL") return "unsafe";
        if (priority === "INSPECTION") return "inspection";

        return "warning";
    }

    // =============================================
    // PRICE AND STOCK VALUE
    // =============================================

    function getUnitPrice(product) {
        const value = product.unit_price ?? product.unitPrice;

        if (value === null || value === undefined || value === "") {
            return null;
        }

        const price = Number(value);
        return Number.isFinite(price) ? price : null;
    }

    function getStockValue(product) {
        const price = getUnitPrice(product);
        const quantity = Number(product.quantity);

        if (price === null || !Number.isFinite(quantity)) {
            return null;
        }

        return price * quantity;
    }

    // =============================================
    // LOAD PRODUCTS
    // =============================================

    async function loadProducts() {
        if (table) {
            table.innerHTML = `
                <tr>
                    <td colspan="${TABLE_COLUMNS}" class="empty">
                        Loading products...
                    </td>
                </tr>
            `;
        }

        try {
            const data = await apiRequest("/api/products");
            products = data.products || [];
        } catch (error) {
            console.warn("/api/products failed, falling back to /api/priority:", error.message);
            const fallbackData = await apiRequest("/api/priority");
            products = fallbackData.products || [];
            showMessage(
                "Loaded via /api/priority fallback because /api/products failed (" +
                error.message + ").",
                true
            );
        }

        renderProducts();
        updateSummary();
    }

    // =============================================
    // DISPLAY PRODUCTS
    // =============================================

    function renderProducts(list = products) {
        if (!table) return;

        if (!list.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="${TABLE_COLUMNS}" class="empty">
                        No products found.
                    </td>
                </tr>
            `;
            return;
        }

        table.innerHTML = list.map(product => {
            const status = getStatus(product);
            const priority = getPriority(product);
            const unitPrice = getUnitPrice(product);
            const stockValue = getStockValue(product);
            const productId = Number(product.product_id);

            const temperature =
                product.storage_temperature == null
                    ? "Not specified"
                    : `${escapeHTML(product.storage_temperature)} °C`;

            return `
                <tr>
                    <td>
                        <div class="product-cell">
                            <img
                                src="${DEFAULT_FALLBACK_IMAGE}"
                                alt="${escapeHTML(product.product_name)}"
                                data-product-image="${escapeHTML(product.product_name)}">
                            <strong>${escapeHTML(product.product_name)}</strong>
                        </div>
                    </td>

                    <td>${escapeHTML(product.category_name || "—")}</td>

                    <td>
                        ${escapeHTML(product.quantity ?? "—")}
                        ${escapeHTML(product.unit || "")}
                    </td>

                    <td class="price">${formatMoney(unitPrice)}</td>
                    <td class="price">${formatMoney(stockValue)}</td>
                    <td>${formatDate(product.expiry_date)}</td>
                    <td>${temperature}</td>

                    <td>
                        <span class="status ${getPriorityClass(priority)}">
                            ${escapeHTML(priority)}
                        </span>
                    </td>

                    <td>
                        <span class="status ${getStatusClass(status)}">
                            ${escapeHTML(status)}
                        </span>
                    </td>

                    <td>
                        <button type="button"
                            class="action-btn view-btn"
                            data-action="view"
                            data-id="${productId}">
                            View
                        </button>

                        <button type="button"
                            class="action-btn edit-btn"
                            data-action="edit"
                            data-id="${productId}">
                            Edit
                        </button>

                        <button type="button"
                            class="action-btn archive-btn"
                            data-action="archive"
                            data-id="${productId}">
                            Archive
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

        table.querySelectorAll("[data-product-image]").forEach(img => {
            setProductImage(img, img.dataset.productImage);
        });
    }

    // =============================================
    // SUMMARY CARDS
    // =============================================

    function updateSummary() {
        const total = products.length;

        const safe = products.filter(product =>
            getStatus(product) === "Safe"
        ).length;

        if ($("totalCount")) $("totalCount").textContent = total;
        if ($("safeCount")) $("safeCount").textContent = safe;
        if ($("attentionCount")) {
            $("attentionCount").textContent = total - safe;
        }
    }

    // =============================================
    // SEARCH AND FILTERS
    // =============================================

    function applyFilters() {
        const search = $("searchInput")?.value.toLowerCase().trim() || "";
        const selectedCategory = $("categoryFilter")?.value || "";
        const selectedPriority = $("priorityFilter")?.value || "";
        const selectedStatus = $("statusFilter")?.value || "active";

        if (selectedStatus === "archived") {
            table.innerHTML = `
                <tr>
                    <td colspan="${TABLE_COLUMNS}" class="empty">
                        Archived products require backend API support.
                    </td>
                </tr>
            `;
            return;
        }

        const filtered = products.filter(product => {
            const name = String(product.product_name || "").toLowerCase();
            const category = String(product.category_name || "").toLowerCase();

            return (
                (!search || name.includes(search) || category.includes(search)) &&
                (!selectedCategory ||
                    product.category_name === selectedCategory) &&
                (!selectedPriority ||
                    getPriority(product) === selectedPriority)
            );
        });

        renderProducts(filtered);
    }

    $("searchInput")?.addEventListener("input", applyFilters);
    $("categoryFilter")?.addEventListener("change", applyFilters);
    $("priorityFilter")?.addEventListener("change", applyFilters);
    $("statusFilter")?.addEventListener("change", applyFilters);

    // =============================================
    // RESET FORM
    // =============================================

    window.resetForm = function() {
        form?.reset();
        editingProductId = null;

        if ($("formTitle")) {
            $("formTitle").textContent = "➕ Add New Product";
        }

        if (saveButton) {
            saveButton.textContent = "Add Product";
            saveButton.disabled = false;
        }

        updateImagePreview();
        showMessage("");
    };

    // =============================================
    // ADD / UPDATE PRODUCT
    // =============================================

    form?.addEventListener("submit", async event => {
        event.preventDefault();

        const productName = $("productName").value.trim();
        const category = categorySelect.value;
        const quantityText = $("quantity").value.trim();
        const quantity = Number(quantityText);
        const unit = $("unit").value;

        const unitPriceText = $("unitPrice").value.trim();
        const purchaseDate = $("purchaseDate").value || null;
        const expiryDate = $("expiryDate").value;
        const temperatureText = $("temperature").value.trim();

        if (!productName || !category || !quantityText || !unit || !expiryDate) {
            showMessage("Please fill all required fields.", true);
            return;
        }

        if (!Number.isInteger(quantity) || quantity <= 0) {
            showMessage("Enter a valid positive whole-number quantity.", true);
            return;
        }

        let unitPrice = null;

        if (unitPriceText !== "") {
            unitPrice = Number(unitPriceText);

            if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
                showMessage("Unit price must be greater than 0.", true);
                return;
            }
        }

        if (purchaseDate && expiryDate < purchaseDate) {
            showMessage("Expiry date cannot be before purchase date.", true);
            return;
        }

        let temperature = null;

        if (temperatureText !== "") {
            temperature = Number(temperatureText);

            if (!Number.isFinite(temperature) ||
                temperature < -50 || temperature > 100) {
                showMessage(
                    "Enter a valid temperature between -50 and 100.",
                    true
                );
                return;
            }
        }

        // Field names match Flask parse_product_data() in backend/app.py
        const payload = {
            productName: productName,
            category: category,
            quantity: quantity,
            unit: unit,
            unitPrice: unitPrice,
            purchaseDate: purchaseDate,
            expiryDate: expiryDate,
            storageTemperature: temperature
        };

        const editing = editingProductId !== null;

        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = editing ? "Updating..." : "Saving...";
        }

        try {
            const url = editing
                ? `/api/products/${editingProductId}`
                : "/api/products";

            await apiRequest(url, {
                method: editing ? "PUT" : "POST",
                body: JSON.stringify(payload)
            });

            form.reset();
            editingProductId = null;

            if ($("formTitle")) {
                $("formTitle").textContent = "➕ Add New Product";
            }

            if (saveButton) saveButton.textContent = "Add Product";

            updateImagePreview();
            await loadProducts();

            showMessage(
                editing
                    ? "Product updated successfully!"
                    : "Product added successfully!"
            );

        } catch (error) {
            console.error("Product save error:", error);
            showMessage(error.message, true);

        } finally {
            if (saveButton) saveButton.disabled = false;
        }
    });

    // =============================================
    // EDIT / ARCHIVE PRODUCT
    // =============================================

    table?.addEventListener("click", async event => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const id = Number(button.dataset.id);
        const action = button.dataset.action;

        const product = products.find(item =>
            Number(item.product_id) === id
        );

        if (!product) {
            showMessage("Product not found.", true);
            return;
        }

        if (action === "view") {
            const modal = $("productDetailModal");
            const content = $("detailContent");
            const title = $("detailTitle");
            if (!modal || !content) return;

            const unitPrice = getUnitPrice(product);
            const stockValue = getStockValue(product);
            const status = getStatus(product);
            const priority = getPriority(product);
            const tempText = product.storage_temperature == null
                ? "Not specified"
                : `${product.storage_temperature} °C`;
            const rangeText =
                product.min_storage_temp != null && product.max_storage_temp != null
                    ? `${product.min_storage_temp} °C to ${product.max_storage_temp} °C`
                    : "Not specified";

            if (title) title.textContent = product.product_name || "Product Details";

            content.innerHTML = `
                <div class="detail-item"><small>Product ID</small><strong>#${escapeHTML(product.product_id)}</strong></div>
                <div class="detail-item"><small>Category</small><strong>${escapeHTML(product.category_name || "—")}</strong></div>
                <div class="detail-item"><small>Quantity</small><strong>${escapeHTML(product.quantity ?? "—")} ${escapeHTML(product.unit || "")}</strong></div>
                <div class="detail-item"><small>Unit Price</small><strong>${formatMoney(unitPrice)}</strong></div>
                <div class="detail-item"><small>Stock Value</small><strong>${formatMoney(stockValue)}</strong></div>
                <div class="detail-item"><small>Purchase Date</small><strong>${formatDate(product.purchase_date)}</strong></div>
                <div class="detail-item"><small>Expiry Date</small><strong>${formatDate(product.expiry_date)}</strong></div>
                <div class="detail-item"><small>Storage Temperature</small><strong>${escapeHTML(tempText)}</strong></div>
                <div class="detail-item"><small>Allowed Range</small><strong>${escapeHTML(rangeText)}</strong></div>
                <div class="detail-item"><small>Priority / Status</small><strong>${escapeHTML(priority)} (${escapeHTML(status)})</strong></div>
            `;

            modal.classList.add("show");
            return;
        }

        if (action === "edit") {
            editingProductId = id;

            $("productName").value = product.product_name || "";
            $("category").value = product.category_name || "";
            $("quantity").value = product.quantity ?? "";
            $("unit").value = product.unit || "";
            $("unitPrice").value = product.unit_price ?? "";
            $("purchaseDate").value =
                String(product.purchase_date || "").substring(0, 10);
            $("expiryDate").value =
                String(product.expiry_date || "").substring(0, 10);
            $("temperature").value =
                product.storage_temperature ?? "";

            if ($("formTitle")) {
                $("formTitle").textContent = "✏️ Edit Product";
            }

            if (saveButton) {
                saveButton.textContent = "Update Product";
            }

            updateImagePreview();
            showMessage("");

            form?.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

            return;
        }

        if (action === "archive") {
            if (!confirm(
                `Are you sure you want to archive ${product.product_name}?`
            )) return;

            button.disabled = true;

            try {
                await apiRequest(`/api/products/${id}`, {
                    method: "DELETE"
                });

                await loadProducts();
                applyFilters();
                showMessage("Product archived successfully!");

            } catch (error) {
                console.error("Archive error:", error);
                showMessage(error.message, true);

            } finally {
                button.disabled = false;
            }
        }
    });

    // =============================================
    // INITIALIZE
    // =============================================

    async function initialize() {
        try {
            await loadUser();
            await loadCategories();
            await loadProducts();

        } catch (error) {
            console.error("Stock page initialization error:", error);

            if (table) {
                table.innerHTML = `
                    <tr>
                        <td colspan="${TABLE_COLUMNS}" class="empty">
                            Unable to load stock information.
                        </td>
                    </tr>
                `;
            }

            showMessage(error.message, true);
        }
    }

    $("closeDetailModal")?.addEventListener("click", () => {
        $("productDetailModal")?.classList.remove("show");
    });

    $("productDetailModal")?.addEventListener("click", event => {
        if (event.target === $("productDetailModal")) {
            $("productDetailModal").classList.remove("show");
        }
    });

    window.loadStockProducts = loadProducts;
    window.loadStockCategories = loadCategories;

    initialize();
});
