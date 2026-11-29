
// =============================================
// FRESH FIRST - CATEGORY MANAGEMENT
// =============================================

document.addEventListener("DOMContentLoaded", () => {

    const CATEGORY_API = "/api/categories";
    const PRODUCT_API = "/api/products";
    const PROFILE_API = "/api/me";
    const LOGOUT_API = "/api/logout";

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

        setTimeout(() => {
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
                data.message || "Something went wrong."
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
    // LOAD PROFILE
    // -----------------------------------------

    async function loadProfile() {

        try {

            const data = await apiRequest(PROFILE_API);
            const user = data.user || {};

            const name = user.full_name || user.username || "User";
            const role = user.role || "STAFF";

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

            if (role !== "ADMIN") {
                if (categoryForm) categoryForm.style.display = "none";
                showMessage(
                    "Only administrators can add or edit categories.",
                    "error"
                );
            }

        } catch (error) {
            console.error("Profile error:", error);
        }
    }

    // -----------------------------------------
    // LOAD CATEGORIES
    // -----------------------------------------

    async function loadCategories() {

        try {

            const data = await apiRequest(CATEGORY_API);

            categories = data.categories || [];

            renderCategories();
            updateSummary();

        } catch (error) {

            console.error("Category loading error:", error);

            if (categoryTable) {
                categoryTable.innerHTML =
                    `<tr><td colspan="8">${escapeHTML(error.message)}</td></tr>`;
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

            products = data.products || [];

            renderCategories();
            updateSummary();

        } catch (error) {

            console.error("Product loading error:", error);
        }
    }

    // -----------------------------------------
    // PRODUCT COUNT
    // -----------------------------------------

    function getProductCount(category) {

        return products.filter(product => {

            return Number(product.category_id) ===
                Number(category.category_id);

        }).length;
    }

    // -----------------------------------------
    // CATEGORY IMAGE
    // -----------------------------------------

    function getCategoryImage(category) {

        const image = category.image_path;

        if (image) {
            return image;
        }

        const name = String(category.category_name || "").toLowerCase();

        const defaultImages = {
            fruit: "images/categories/apple.png",
            fruits: "images/categories/apple.png",
            vegetable: "images/categories/tomato.png",
            vegetables: "images/categories/tomato.png",
            dairy: "images/categories/milk.png",
            bakery: "images/categories/bread.png",
            eggs: "images/categories/egg.png",
            beverages: "images/categories/orange-juice.png"
        };

        return defaultImages[name] || "images/freshfirst-logo.png";
    }

    // -----------------------------------------
    // SUMMARY
    // -----------------------------------------

    function updateSummary() {

        const total = categories.length;

        const inUse = categories.filter(category =>
            getProductCount(category) > 0
        ).length;

        const totalProducts = products.length;

        const summary = {
            totalCategories: total,
            activeCategories: inUse,
            categoryGuidelines: total,
            totalCategoryProducts: totalProducts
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

        let filtered = categories.filter(category => {

            const name = String(category.category_name || "").toLowerCase();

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
                    <td colspan="8" style="text-align:center;padding:20px;">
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
                    <td>${escapeHTML(category.category_id)}</td>

                    <td>
                        <img
                            src="${escapeHTML(image)}"
                            alt="${escapeHTML(category.category_name)}"
                            width="45"
                            height="45"
                            style="object-fit:cover;border-radius:8px;"
                            onerror="this.onerror=null;this.src='images/freshfirst-logo.png';"
                        >
                    </td>

                    <td>${escapeHTML(category.category_name)}</td>

                    <td>${escapeHTML(category.min_storage_temp)}°C</td>

                    <td>${escapeHTML(category.max_storage_temp)}°C</td>

                    <td>${escapeHTML(category.near_expiry_days)}</td>

                    <td>${count}</td>

                    <td>
                        <button
                            type="button"
                            class="edit-category-btn"
                            data-id="${escapeHTML(category.category_id)}"
                        >
                            Edit
                        </button>
                    </td>
                </tr>
            `;

        }).join("");
    }

    // -----------------------------------------
    // RESET FORM
    // -----------------------------------------

    function resetCategoryForm() {

        if (categoryForm) categoryForm.reset();

        editingCategoryId = null;
        selectedImage = "";

        if (formTitle) {
            formTitle.textContent = "Add New Category";
        }

        if (saveButton) {
            saveButton.textContent = "Save Category";
        }

        if (imagePreview) {
            imagePreview.src = "";
            imagePreview.style.display = "none";
        }

        document.querySelectorAll(".image-item").forEach(item => {
            item.classList.remove("selected");
        });
    }

    // -----------------------------------------
    // EDIT CATEGORY
    // -----------------------------------------

    function editCategory(categoryId) {

        const category = categories.find(item =>
            Number(item.category_id) === Number(categoryId)
        );

        if (!category) {
            showMessage("Category not found.", "error");
            return;
        }

        editingCategoryId = category.category_id;

        if (categoryNameInput) {
            categoryNameInput.value = category.category_name || "";
        }

        if (minTempInput) {
            minTempInput.value = category.min_storage_temp ?? "";
        }

        if (maxTempInput) {
            maxTempInput.value = category.max_storage_temp ?? "";
        }

        if (expiryDaysInput) {
            expiryDaysInput.value = category.near_expiry_days ?? "";
        }

        selectedImage = category.image_path || "";

        if (categoryImageInput) {
            categoryImageInput.value = selectedImage;
        }

        if (imagePreview) {

            imagePreview.src = selectedImage;

            imagePreview.style.display =
                selectedImage ? "block" : "none";
        }

        if (formTitle) {
            formTitle.textContent = "Edit Category";
        }

        if (saveButton) {
            saveButton.textContent = "Update Category";
        }

        categoryForm?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    // -----------------------------------------
    // SAVE CATEGORY
    // -----------------------------------------

    async function saveCategory(event) {

        event.preventDefault();

        if (isLoading) return;

        const name = categoryNameInput?.value.trim() || "";
        const minTemp = Number(minTempInput?.value);
        const maxTemp = Number(maxTempInput?.value);
        const expiryDays = Number(expiryDaysInput?.value);

        if (!name) {
            showMessage("Enter category name.", "error");
            return;
        }

        if (
            minTempInput?.value === "" ||
            maxTempInput?.value === "" ||
            !Number.isFinite(minTemp) ||
            !Number.isFinite(maxTemp) ||
            minTemp < -50 ||
            maxTemp > 100 ||
            minTemp > maxTemp
        ) {
            showMessage("Enter valid temperature limits.", "error");
            return;
        }

        if (
            expiryDaysInput?.value === "" ||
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

            return String(category.category_name).toLowerCase() ===
                name.toLowerCase() &&
                Number(category.category_id) !== Number(editingCategoryId);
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

        isLoading = true;

        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = "Saving...";
        }

        try {

            const url = editingCategoryId
                ? `${CATEGORY_API}/${editingCategoryId}`
                : CATEGORY_API;

            const method = editingCategoryId ? "PUT" : "POST";

            const data = await apiRequest(url, {
                method,
                body: JSON.stringify(payload)
            });

            showMessage(
                data.message || "Category saved successfully!"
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
                saveButton.textContent = editingCategoryId
                    ? "Update Category"
                    : "Save Category";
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

                imagePreview.src = selectedImage;
                imagePreview.style.display =
                    selectedImage ? "block" : "none";
            }
        });
    }

    // -----------------------------------------
    // IMAGE GALLERY
    // -----------------------------------------

    if (imageGallery) {

        imageGallery.addEventListener("click", event => {

            const item = event.target.closest(".image-item");

            if (!item) return;

            const image = item.dataset.image ||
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
    // TABLE EDIT BUTTON
    // -----------------------------------------

    if (categoryTable) {

        categoryTable.addEventListener("click", event => {

            const button = event.target.closest(".edit-category-btn");

            if (!button) return;

            editCategory(button.dataset.id);
        });
    }

    // -----------------------------------------
    // SEARCH AND FILTER
    // -----------------------------------------

    searchInput?.addEventListener("input", renderCategories);
    categoryFilter?.addEventListener("change", renderCategories);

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

        if (
            !event.target.closest("#profileContainer") &&
            !event.target.closest("#profileTrigger")
        ) {
            profileDropdown?.classList.remove("show");
        }
    });

    // -----------------------------------------
    // LOGOUT
    // -----------------------------------------

    async function logout() {

        if (!confirm("Are you sure you want to logout?")) return;

        try {

            await apiRequest(LOGOUT_API, {
                method: "POST"
            });

        } catch (error) {
            console.error("Logout error:", error);
        }

        localStorage.removeItem("user");
        localStorage.removeItem("username");
        localStorage.removeItem("role");

        window.location.href = "/login.html";
    }

    document.querySelectorAll(".logout-btn, #logoutBtn").forEach(button => {
        button.addEventListener("click", logout);
    });

    // -----------------------------------------
    // INITIALIZE
    // -----------------------------------------

    async function initialize() {

        await loadProfile();
        await loadCategories();
        await loadProducts();
    }

    window.refreshCategories = loadCategories;
    window.resetCategoryForm = resetCategoryForm;

    initialize();

});
