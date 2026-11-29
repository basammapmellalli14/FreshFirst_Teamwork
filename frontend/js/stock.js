
// =============================================
// FRESH FIRST - STOCK MANAGEMENT
// Frontend connected to Flask API
// =============================================

document.addEventListener("DOMContentLoaded", () => {

    const API = "";

    let products = [];
    let categories = [];
    let editingProductId = null;

    const $ = id => document.getElementById(id);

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

        if (response.status === 401) {
            window.location.href = "login.html";
            throw new Error("Please login again.");
        }

        if (!response.ok || data.status !== "success") {
            throw new Error(data.message || "Request failed.");
        }

        return data;
    }

    function formatDate(value) {
        if (!value) return "—";

        const date = new Date(String(value).substring(0, 10) + "T00:00:00");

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

        if (!Number.isFinite(amount)) return "—";

        return "₹" + amount.toFixed(2);
    }

    // =============================================
    // USER PROFILE
    // =============================================

    async function loadUser() {
        const data = await apiRequest("/api/me");
        const user = data.user || {};

        const name = user.full_name || user.username || "User";
        const role = user.role || "";

        if ($("profileName")) {
            $("profileName").textContent = name;
        }

        if ($("profileRole")) {
            $("profileRole").textContent = role;
        }

        if ($("avatar")) {
            $("avatar").textContent = name.charAt(0).toUpperCase();
        }

        if ($("dropdownName")) {
            $("dropdownName").textContent = name;
        }

        if ($("dropdownRole")) {
            $("dropdownRole").textContent = role;
        }

        localStorage.setItem("user", JSON.stringify(user));
        localStorage.setItem("username", user.username || "");
        localStorage.setItem("role", role);

        return user;
    }

    window.toggleProfileMenu = function(event) {
        event?.stopPropagation();
        $("profileDropdown")?.classList.toggle("show");
    };

    document.addEventListener("click", event => {
        const wrapper = document.querySelector(".profile-wrapper");

        if (wrapper && !wrapper.contains(event.target)) {
            $("profileDropdown")?.classList.remove("show");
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

        localStorage.removeItem("user");
        localStorage.removeItem("username");
        localStorage.removeItem("role");

        window.location.href = "login.html";
    };

    // =============================================
    // PRODUCT IMAGES
    // Uses images saved inside frontend/images/products
    // =============================================

    const productImageNames = [
    // FRUITS
    "apple",
    "banana",
    "chikoo",
    "coconut",
    "dragonfruit",
    "grapes",
    "guava",
    "jackfruit",
    "kiwi",
    "lemon",
    "mango",
    "orange",
    "papaya",
    "pineapple",
    "pomegranate",
    "strawberry",
    "sweetlime",
    "watermelon",

    // VEGETABLES
    "beans",
    "beetroot",
    "brinjal",
    "broccoli",
    "cabbage",
    "capsicum",
    "carrot",
    "cauliflower",
    "cucumber",
    "mushroom",
    "onion",
    "peas",
    "potato",
    "pumpkin",
    "radish",
    "spinach",
    "sweetcorn",
    "tomato",

    // DAIRY PRODUCTS
    "butter",
    "buttermilk",
    "cheese",
    "cream",
    "curd",
    "ghee",
    "milk",
    "paneer",
    "yogurt",

    // BAKERY PRODUCTS
    "bread",
    "bun",
    "biscuit",
    "cake",
    "croissant",
    "donut",

];

    function findProductImageName(productName) {
        const name = String(productName || "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");

        return productImageNames.find(item =>
            name === item || name.startsWith(item)
        ) || null;
    }

    function setProductImage(img, productName) {
        if (!img) return;

        const imageName = findProductImageName(productName);

        if (!imageName) {
            img.src = "images/freshfirst-logo.png";
            return;
        }

        const extensions = ["jpg", "jpeg", "png", "webp"];
        let index = 0;

        function tryNextImage() {
            if (index >= extensions.length) {
                img.onerror = null;
                img.src = "images/freshfirst-logo.png";
                return;
            }

            img.src = `images/products/${imageName}.${extensions[index]}`;
            index++;
        }

        img.onerror = tryNextImage;
        tryNextImage();
    }

    function updateImagePreview() {
        const name = $("productName")?.value.trim() || "";
        const preview = $("productImagePreview");
        const imageText = $("productImageText");

        if (!name) {
            if (preview) {
                preview.src = "images/freshfirst-logo.png";
            }

            if (imageText) {
                imageText.textContent =
                    "Enter a product name to find its matching saved project image.";
            }

            return;
        }

        if (imageText) {
            imageText.textContent = `Image for ${name}`;
        }

        setProductImage(preview, name);
    }

    $("productName")?.addEventListener("input", updateImagePreview);

    // =============================================
    // LOAD CATEGORIES
    // =============================================

    async function loadCategories() {
        const data = await apiRequest("/api/categories");

        categories = data.categories || [];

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

        const categoryFilter = $("categoryFilter");

        if (categoryFilter) {
            const previousFilter = categoryFilter.value;

            categoryFilter.innerHTML =
                '<option value="">All Categories</option>';

            categories.forEach(category => {
                const option = document.createElement("option");

                option.value = category.category_name;
                option.textContent = category.category_name;

                categoryFilter.appendChild(option);
            });

            categoryFilter.value = previousFilter;
        }
    }

    // =============================================
    // PRODUCT PRIORITY AND STATUS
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
        if (priority === "LOW") return "Safe";

        return "Inspection";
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
    // PRODUCT PRICE AND STOCK VALUE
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

        const data = await apiRequest("/api/products");

        products = data.products || [];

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

            const temperature =
                product.storage_temperature == null
                    ? "Not specified"
                    : `${escapeHTML(product.storage_temperature)} °C`;

            const productId = Number(product.product_id);

            return `
                <tr>
                    <td>
                        <div class="product-cell">
                            <img
                                src="images/freshfirst-logo.png"
                                alt="${escapeHTML(product.product_name)}"
                                data-product-image="${escapeHTML(product.product_name)}"
                            >
                            <strong>
                                ${escapeHTML(product.product_name)}
                            </strong>
                        </div>
                    </td>

                    <td>
                        ${escapeHTML(product.category_name || "—")}
                    </td>

                    <td>
                        ${escapeHTML(product.quantity ?? "—")}
                        ${escapeHTML(product.unit || "")}
                    </td>

                    <td class="price">
                        ${formatMoney(unitPrice)}
                    </td>

                    <td class="price">
                        ${formatMoney(stockValue)}
                    </td>

                    <td>
                        ${formatDate(product.expiry_date)}
                    </td>

                    <td>
                        ${temperature}
                    </td>

                    <td>
                        <span class="status ${getPriorityClass(priority)}">
                            ${escapeHTML(priority)}
                        </span>
                    </td>

                    <td>
                        <span class="status active">
                            Active
                        </span>
                    </td>

                    <td>
                        <button
                            type="button"
                            class="action-btn edit-btn"
                            data-action="edit"
                            data-id="${productId}">
                            Edit
                        </button>

                        <button
                            type="button"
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

        const attention = total - safe;

        if ($("totalCount")) {
            $("totalCount").textContent = total;
        }

        if ($("safeCount")) {
            $("safeCount").textContent = safe;
        }

        if ($("attentionCount")) {
            $("attentionCount").textContent = attention;
        }
    }

    // =============================================
    // SEARCH AND FILTERS
    // =============================================

    function applyFilters() {
        const search = $("searchInput")?.value
            .toLowerCase()
            .trim() || "";

        const selectedCategory = $("categoryFilter")?.value || "";
        const selectedPriority = $("priorityFilter")?.value || "";
        const selectedStatus = $("statusFilter")?.value || "active";

        // Current GET /api/products provides the products
        // available to this page. Archived product retrieval
        // requires a separate backend endpoint.
        if (selectedStatus === "archived") {
            table.innerHTML = `
                <tr>
                    <td colspan="${TABLE_COLUMNS}" class="empty">
                        Archived product listing is not available through
                        the current backend API.
                    </td>
                </tr>
            `;
            return;
        }

        const filtered = products.filter(product => {
            const name = String(product.product_name || "").toLowerCase();
            const category = String(product.category_name || "").toLowerCase();
            const priority = getPriority(product);

            const matchesSearch =
                name.includes(search) || category.includes(search);

            const matchesCategory =
                !selectedCategory ||
                product.category_name === selectedCategory;

            const matchesPriority =
                !selectedPriority ||
                priority === selectedPriority;

            return matchesSearch && matchesCategory && matchesPriority;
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

        const productName = $("productName")?.value.trim();
        const category = categorySelect?.value;
        const quantityText = $("quantity")?.value.trim();
        const quantity = Number(quantityText);
        const unit = $("unit")?.value;

        const unitPriceText = $("unitPrice")?.value.trim();
        const purchaseDate = $("purchaseDate")?.value || null;
        const expiryDate = $("expiryDate")?.value;
        const temperatureText = $("temperature")?.value.trim();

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

            if (!Number.isFinite(unitPrice) || unitPrice < 0) {
                showMessage("Enter a valid unit price.", true);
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

            if (
                !Number.isFinite(temperature) ||
                temperature < -50 ||
                temperature > 100
            ) {
                showMessage(
                    "Enter a valid temperature between -50 and 100.",
                    true
                );
                return;
            }
        }

        const payload = {
            productName,
            category,
            quantity,
            unit,
            unitPrice,
            purchaseDate,
            expiryDate,
            temperature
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

            if (saveButton) {
                saveButton.textContent = "Add Product";
            }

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
            if (saveButton) {
                saveButton.disabled = false;
            }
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

        if (action === "edit") {
            editingProductId = id;

            $("productName").value = product.product_name || "";
            $("category").value = product.category_name || "";
            $("quantity").value = product.quantity ?? "";
            $("unit").value = product.unit || "";

            $("unitPrice").value =
                product.unit_price ?? product.unitPrice ?? "";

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
            const confirmed = confirm(
                `Are you sure you want to archive ${product.product_name}?`
            );

            if (!confirmed) return;

            button.disabled = true;

            try {
                await apiRequest(`/api/products/${id}`, {
                    method: "DELETE"
                });

                await loadProducts();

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
    // INITIALIZE STOCK PAGE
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

    // Functions available for other frontend scripts
    window.loadStockProducts = loadProducts;
    window.loadStockCategories = loadCategories;

    initialize();

});
