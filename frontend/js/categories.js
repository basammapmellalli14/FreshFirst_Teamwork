
// =============================================
// FRESH FIRST - CATEGORY MANAGEMENT
// =============================================

document.addEventListener("DOMContentLoaded", () => {

    const CATEGORY_API = "/api/categories";
    const PRODUCT_API = "/api/products";
    const PRIORITY_API = "/api/priority";
    const PROFILE_API = "/api/me";
    const LOGOUT_API = "/api/logout";
    const DEFAULT_CATEGORY_IMAGE =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='90' viewBox='0 0 90 90'%3E%3Crect width='90' height='90' rx='12' fill='%23f0eafa'/%3E%3Ctext x='50%25' y='54%25' font-size='40' text-anchor='middle' dominant-baseline='middle'%3E%F0%9F%8F%B7%EF%B8%8F%3C/text%3E%3C/svg%3E";

    const categoryForm = document.getElementById("categoryForm");
    const categoryNameInput = document.getElementById("categoryName");
    const minTempInput = document.getElementById("minTemp");
    const maxTempInput = document.getElementById("maxTemp");
    const expiryDaysInput = document.getElementById("expiryDays");
    const categoryImageInput = document.getElementById("categoryImage");

    const imagePreview = document.getElementById("categoryImagePreview");
    const categoryTable = document.getElementById("categoryTable");
    const searchInput = document.getElementById("searchInput");
    const categoryFilter = document.getElementById("categoryFilter");
    const imageGallery = document.getElementById("imageGallery");

    const formTitle = document.getElementById("formTitle");
    const saveButton = document.getElementById("saveButton");

    let categories = [];
    let products = [];
    let selectedImage = "";
    let editingCategoryId = null;
    let isLoading = false;
    let isAdmin = false;
    let messageTimer = null;

    // -----------------------------------------
    // MESSAGE
    // -----------------------------------------

    function showMessage(message, type = "success") {

        let box = document.getElementById("categoryMessage");

        if (!box) {
            box = document.createElement("div");
            box.id = "categoryMessage";

            Object.assign(box.style, {
                position: "fixed",
                top: "20px",
                right: "20px",
                zIndex: "9999",
                padding: "14px 20px",
                borderRadius: "8px",
                color: "#fff",
                fontSize: "14px",
                maxWidth: "350px",
                boxShadow: "0 4px 12px rgba(0,0,0,0.15)"
            });

            document.body.appendChild(box);
        }

        box.style.background =
            type === "error" ? "#dc3545" : "#28a745";

        box.textContent = message;
        box.style.display = "block";

        clearTimeout(messageTimer);

        messageTimer = setTimeout(() => {
            box.style.display = "none";
        }, 3500);
    }

    // -----------------------------------------
    // API REQUEST
    // -----------------------------------------

    async function apiRequest(url, options = {}) {

        const response = await fetch(url, {
            ...options,
            credentials: "include",
            headers: {
                ...(options.body ? {
                    "Content-Type": "application/json"
                } : {}),
                ...options.headers
            }
        });

        const data = await response.json().catch(() => ({}));

        if (response.status === 401) {
            window.location.href = "/login.html";
            throw new Error("Please login again.");
        }

        if (response.status === 403) {
            throw new Error(
                data.message || "Administrator permission required."
            );
        }

        if (!response.ok || data.status === "error") {
            throw new Error(
                data.message || `Request failed (${response.status}).`
            );
        }

        return data;
    }

    // -----------------------------------------
    // HTML ESCAPE
    // -----------------------------------------

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    // -----------------------------------------
    // IMAGE PATH
    // -----------------------------------------

    function getCategoryImage(category) {

        const rawImage = String(category.image_path || "").trim();

        const mappedLegacy = {
            "images/categories/bakery.jpg": "images/products/bread.jpg",
            "images/categories/dairy.jpg": "images/products/milk.jpg",
            "images/categories/fruits.jpg": "images/products/apple.jpg",
            "images/categories/vegetables.jpg": "images/products/tomato.jpg",
            "images/categories/apple.png": "images/products/apple.jpg",
            "images/categories/banana.png": "images/products/banana.jpg",
            "images/categories/orange.png": "images/products/orange.jpg",
            "images/categories/grapes.png": "images/products/grapes.jpg",
            "images/categories/mango.png": "images/products/mango.jpg",
            "images/categories/strawberry.png": "images/products/strawberry.jpg",
            "images/categories/tomato.png": "images/products/tomato.jpg",
            "images/categories/potato.png": "images/products/potato.jpg",
            "images/categories/onion.png": "images/products/onion.jpg",
            "images/categories/carrot.png": "images/products/carrot.jpg",
            "images/categories/milk.png": "images/products/milk.jpg",
            "images/categories/curd.png": "images/products/curd.jpg",
            "images/categories/bread.png": "images/products/bread.jpg"
        };

        if (rawImage) {
            return mappedLegacy[rawImage.toLowerCase()] || rawImage;
        }

        const name = String(
            category.category_name || ""
        ).toLowerCase().trim();

        const defaultImages = {
            fruit: "images/products/apple.jpg",
            fruits: "images/products/apple.jpg",
            apple: "images/products/apple.jpg",
            vegetable: "images/products/tomato.jpg",
            vegetables: "images/products/tomato.jpg",
            dairy: "images/products/milk.jpg",
            bakery: "images/products/bread.jpg",
            beverages: "images/products/orange.jpg",
            "fresh juices": "images/products/orange.jpg"
        };

        return defaultImages[name] || DEFAULT_CATEGORY_IMAGE;
    }

    // -----------------------------------------
    // LOAD PROFILE
    // -----------------------------------------

    async function loadProfile() {

        try {

            const data = await apiRequest(PROFILE_API);
            const user = data.user || {};

            const name = user.full_name || user.username || "User";
            const role = user.role || "STAFF";

            isAdmin = String(role).trim().toUpperCase() === "ADMIN";

            ["profileName", "dropdownName"].forEach(id => {
                const element = document.getElementById(id);
                if (element) element.textContent = name;
            });

            ["profileRole", "dropdownRole"].forEach(id => {
                const element = document.getElementById(id);
                if (element) element.textContent = role;
            });

            const avatar = document.getElementById("avatar");

            if (avatar) {
                avatar.textContent = name.charAt(0).toUpperCase();
            }

            const formPanel = categoryForm?.closest(".panel");
            if (formPanel) {
                formPanel.style.display = isAdmin ? "" : "none";
            }

        } catch (error) {

            isAdmin = false;

            if (categoryForm) {
                categoryForm.style.display = "none";
            }

            console.error("Profile error:", error);
        }
    }

    // -----------------------------------------
    // LOAD CATEGORIES
    // -----------------------------------------

    async function loadCategories() {

        if (categoryTable) {
            categoryTable.innerHTML = `
                <tr>
                    <td colspan="8" class="empty">
                        Loading categories...
                    </td>
                </tr>
            `;
        }

        try {

            const data = await apiRequest(CATEGORY_API);

            categories = Array.isArray(data.categories)
                ? data.categories
                : [];

            renderCategories();
            updateSummary();

        } catch (error) {

            console.error("Category loading error:", error);

            if (categoryTable) {
                categoryTable.innerHTML = `
                    <tr>
                        <td colspan="8" class="empty">
                            ${escapeHTML(error.message)}
                        </td>
                    </tr>
                `;
            }

            showMessage(error.message, "error");
        }
    }

    // -----------------------------------------
    // LOAD PRODUCTS
    // -----------------------------------------

    async function loadProducts() {

        try {

            const data = await apiRequest(PRODUCT_API);

            products = Array.isArray(data.products)
                ? data.products
                : [];

            renderCategories();
            updateSummary();

        } catch (error) {

            try {
                const fallbackData = await apiRequest(PRIORITY_API);
                products = Array.isArray(fallbackData.products)
                    ? fallbackData.products
                    : [];
            } catch {
                products = [];
                console.error("Product loading error:", error);
            }

            renderCategories();
            updateSummary();
        }
    }

    // -----------------------------------------
    // PRODUCT COUNT
    // -----------------------------------------

    function getProductCount(category) {

        return products.filter(product => {

            if (
                product.category_id !== undefined &&
                product.category_id !== null
            ) {
                return Number(product.category_id) ===
                    Number(category.category_id);
            }

            return String(product.category_name || "").toLowerCase() ===
                String(category.category_name || "").toLowerCase();

        }).length;
    }

    // -----------------------------------------
    // SUMMARY
    // -----------------------------------------

    function updateSummary() {

        const total = categories.length;

        const inUse = categories.filter(category =>
            getProductCount(category) > 0
        ).length;

        const summary = {
            totalCategories: total,
            categoriesInUse: inUse,
            guidelines: total,
            totalProducts: products.length
        };

        Object.entries(summary).forEach(([id, value]) => {

            const element = document.getElementById(id);

            if (element) {
                element.textContent = value;
            }
        });
    }

    // -----------------------------------------
    // RENDER CATEGORIES
    // -----------------------------------------

    function renderCategories() {

        if (!categoryTable) return;

        const search = searchInput
            ? searchInput.value.toLowerCase().trim()
            : "";

        const filter = categoryFilter
            ? categoryFilter.value
            : "all";

        const filtered = categories.filter(category => {

            const name = String(
                category.category_name || ""
            ).toLowerCase();

            const matchesSearch = name.includes(search);
            const count = getProductCount(category);

            const matchesFilter =
                filter === "all" ||
                (filter === "in-use" && count > 0) ||
                (filter === "empty" && count === 0);

            return matchesSearch && matchesFilter;
        });

        if (!filtered.length) {

            categoryTable.innerHTML = `
                <tr>
                    <td colspan="8" class="empty">
                        No categories found.
                    </td>
                </tr>
            `;

            return;
        }

        categoryTable.innerHTML = filtered.map(category => {

            const image = getCategoryImage(category);
            const count = getProductCount(category);

            return `
                <tr>
                    <td>
                        <span class="id-chip">
                            ${escapeHTML(category.category_id)}
                        </span>
                    </td>

                    <td>
                        <img
                            class="category-thumb"
                            src="${escapeHTML(image)}"
                            alt="${escapeHTML(category.category_name)}"
                            onerror="this.onerror=null;this.src='${DEFAULT_CATEGORY_IMAGE}';"
                        >
                    </td>

                    <td>
                        <strong>
                            ${escapeHTML(category.category_name)}
                        </strong>
                    </td>

                    <td>
                        ${escapeHTML(category.min_storage_temp)}°C
                    </td>

                    <td>
                        ${escapeHTML(category.max_storage_temp)}°C
                    </td>

                    <td>
                        ${escapeHTML(category.near_expiry_days)}
                    </td>

                    <td>${count}</td>

                    <td>
                        ${
                            isAdmin
                                ? `<button type="button" class="action-btn edit-btn" data-edit-id="${escapeHTML(category.category_id)}">Edit</button>`
                                : `<span style="color:#999;font-size:11px;">View only</span>`
                        }
                    </td>
                </tr>
            `;

        }).join("");
    }

    // -----------------------------------------
    // RESET FORM
    // -----------------------------------------

    function resetCategoryForm() {

        if (categoryForm) {
            categoryForm.reset();
        }

        editingCategoryId = null;
        selectedImage = "";

        if (formTitle) {
            formTitle.textContent = "➕ Add New Category";
        }

        if (saveButton) {
            saveButton.textContent = "➕ Add Category";
            saveButton.disabled = false;
        }

        if (imagePreview) {
            imagePreview.src = DEFAULT_CATEGORY_IMAGE;
            imagePreview.style.display = "block";
        }

        if (categoryImageInput) {
            categoryImageInput.value = "";
        }

        document.querySelectorAll(".image-item").forEach(item => {
            item.classList.remove("selected");
        });
    }

    // -----------------------------------------
    // SAVE CATEGORY
    // -----------------------------------------

    async function saveCategory(event) {

        event.preventDefault();

        if (!isAdmin) {
            showMessage(
                "Only administrators can add categories.",
                "error"
            );
            return;
        }

        if (isLoading) return;

        const name = categoryNameInput?.value.trim() || "";

        const minValue = minTempInput?.value.trim() || "";
        const maxValue = maxTempInput?.value.trim() || "";
        const expiryValue = expiryDaysInput?.value.trim() || "";

        const minTemp = Number(minValue);
        const maxTemp = Number(maxValue);
        const expiryDays = Number(expiryValue);

        if (!name) {
            showMessage("Enter category name.", "error");
            return;
        }

        if (
            minValue === "" ||
            maxValue === "" ||
            !Number.isFinite(minTemp) ||
            !Number.isFinite(maxTemp) ||
            minTemp < -50 ||
            minTemp > 100 ||
            maxTemp < -50 ||
            maxTemp > 100 ||
            minTemp > maxTemp
        ) {
            showMessage("Enter valid temperature limits.", "error");
            return;
        }

        if (
            expiryValue === "" ||
            !Number.isInteger(expiryDays) ||
            expiryDays < 0
        ) {
            showMessage(
                "Near expiry days must be a non-negative whole number.",
                "error"
            );
            return;
        }

        const duplicate = categories.some(category => {

            if (editingCategoryId !== null &&
                Number(category.category_id) === Number(editingCategoryId)) {
                return false;
            }

            return String(category.category_name || "").toLowerCase() ===
                name.toLowerCase();
        });

        if (duplicate) {
            showMessage("This category already exists.", "error");
            return;
        }

        const payload = {
            category_name: name,
            min_storage_temp: minTemp,
            max_storage_temp: maxTemp,
            near_expiry_days: expiryDays,
            image_path: selectedImage || null
        };

        const isEditing = editingCategoryId !== null;
        isLoading = true;

        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = isEditing ? "Updating..." : "Saving...";
        }

        try {

            const data = await apiRequest(
                isEditing ? `${CATEGORY_API}/${editingCategoryId}` : CATEGORY_API,
                {
                    method: isEditing ? "PUT" : "POST",
                    body: JSON.stringify(payload)
                }
            );

            showMessage(
                data.message || (isEditing ? "Category updated successfully!" : "Category added successfully!")
            );

            resetCategoryForm();

            await loadCategories();

        } catch (error) {

            console.error("Save category error:", error);
            showMessage(error.message, "error");

        } finally {

            isLoading = false;

            if (saveButton) {
                saveButton.disabled = false;
                saveButton.textContent = editingCategoryId !== null
                    ? "💾 Update Category"
                    : "➕ Add Category";
            }
        }
    }

    // -----------------------------------------
    // IMAGE PREVIEW
    // -----------------------------------------

    if (categoryImageInput) {

        categoryImageInput.addEventListener("input", () => {

            selectedImage = categoryImageInput.value.trim();

            if (imagePreview) {

                imagePreview.src =
                    selectedImage || DEFAULT_CATEGORY_IMAGE;

                imagePreview.style.display = "block";
            }
        });

        if (imagePreview) {
            imagePreview.addEventListener("error", () => {
                imagePreview.src = DEFAULT_CATEGORY_IMAGE;
            });
        }
    }

    // -----------------------------------------
    // IMAGE GALLERY
    // -----------------------------------------

    if (imageGallery) {

        imageGallery.addEventListener("click", event => {

            const item = event.target.closest(".image-item");

            if (!item) return;

            const image =
                item.dataset.image ||
                item.querySelector("img")?.getAttribute("src");

            if (!image) return;

            selectedImage = image;

            if (categoryImageInput) {
                categoryImageInput.value = image;
            }

            if (imagePreview) {
                imagePreview.src = image;
                imagePreview.style.display = "block";
            }

            document.querySelectorAll(".image-item").forEach(element => {
                element.classList.remove("selected");
            });

            item.classList.add("selected");
        });
    }

    // -----------------------------------------
    // SEARCH AND FILTER
    // -----------------------------------------

    searchInput?.addEventListener("input", renderCategories);

    categoryFilter?.addEventListener("change", renderCategories);

    // -----------------------------------------
    // EDIT CATEGORY CLICK
    // -----------------------------------------

    categoryTable?.addEventListener("click", event => {
        const btn = event.target.closest("[data-edit-id]");
        if (!btn || !isAdmin) return;

        const id = Number(btn.dataset.editId);
        const category = categories.find(c => Number(c.category_id) === id);
        if (!category) return;

        editingCategoryId = id;
        if (categoryNameInput) categoryNameInput.value = category.category_name || "";
        if (minTempInput) minTempInput.value = category.min_storage_temp ?? "";
        if (maxTempInput) maxTempInput.value = category.max_storage_temp ?? "";
        if (expiryDaysInput) expiryDaysInput.value = category.near_expiry_days ?? 3;

        const resolvedImage = getCategoryImage(category);
        selectedImage = category.image_path || "";
        if (categoryImageInput) categoryImageInput.value = selectedImage;
        if (imagePreview) {
            imagePreview.src = resolvedImage;
            imagePreview.style.display = "block";
        }

        if (formTitle) formTitle.textContent = "✏️ Edit Category";
        if (saveButton) saveButton.textContent = "💾 Update Category";

        categoryForm?.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    // -----------------------------------------
    // FORM SUBMISSION
    // -----------------------------------------

    categoryForm?.addEventListener("submit", saveCategory);

    // -----------------------------------------
    // PROFILE DROPDOWN
    // -----------------------------------------

    const profileTrigger = document.getElementById("profileTrigger");
    const profileDropdown = document.getElementById("profileDropdown");

    profileTrigger?.addEventListener("click", event => {

        event.stopPropagation();

        profileDropdown?.classList.toggle("show");
    });

    document.addEventListener("click", event => {

        if (!event.target.closest("#profileContainer")) {
            profileDropdown?.classList.remove("show");
        }
    });

    // -----------------------------------------
    // LOGOUT
    // -----------------------------------------

    async function logout() {

        if (!confirm("Are you sure you want to logout?")) {
            return;
        }

        try {

            await apiRequest(LOGOUT_API, {
                method: "POST"
            });

        } catch (error) {

            console.error("Logout error:", error);

        } finally {

            localStorage.removeItem("user");
            localStorage.removeItem("username");
            localStorage.removeItem("role");
            localStorage.removeItem("freshFirstUser");

            window.location.href = "/login.html";
        }
    }

    // -----------------------------------------
    // GLOBAL FUNCTIONS FOR HTML BUTTONS
    // -----------------------------------------

    window.logout = logout;
    window.resetForm = resetCategoryForm;
    window.resetCategoryForm = resetCategoryForm;
    window.refreshCategories = loadCategories;

    // -----------------------------------------
    // INITIALIZE
    // -----------------------------------------

    async function initialize() {

        await loadProfile();
        await loadCategories();
        await loadProducts();
    }

    initialize();

});
