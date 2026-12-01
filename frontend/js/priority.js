
"use strict";

// ============================================
// FRESH FIRST - PRIORITY MANAGEMENT
// ============================================

const API = "";

document.addEventListener("DOMContentLoaded", async function () {

    let products = [];
    let categories = [];

    const priorityTable = document.getElementById("priorityTable");
    const searchInput = document.getElementById("searchInput");
    const priorityFilter = document.getElementById("priorityFilter");
    const refreshButton = document.getElementById("refreshButton");
    const loadMessage = document.getElementById("loadMessage");

    // ========================================
    // API REQUEST
    // ========================================

    async function apiRequest(url, options = {}) {

        const response = await fetch(API + url, {
            ...options,
            credentials: "include",
            headers: {
                ...(options.headers || {}),
                ...(options.body ? { "Content-Type": "application/json" } : {})
            }
        });

        let data = {};

        try {
            data = await response.json();
        } catch (error) {
            data = {};
        }

        if (response.status === 401) {
            window.location.href = "login.html";
            throw new Error("Session expired. Please log in again.");
        }

        if (!response.ok || data.status === "error") {
            throw new Error(
                data.message ||
                data.error ||
                "Unable to load information from the server."
            );
        }

        return data;
    }

    // ========================================
    // EXTRACT ARRAY
    // ========================================

    function extractArray(data, keys) {

        if (Array.isArray(data)) return data;

        for (const key of keys) {
            if (Array.isArray(data[key])) {
                return data[key];
            }
        }

        return [];
    }

    // ========================================
    // SAFE HTML
    // ========================================

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    // ========================================
    // SHOW MESSAGE
    // ========================================

    function showMessage(message, type = "info") {

        loadMessage.textContent = message;
        loadMessage.className = "load-message show " + type;
    }

    function hideMessage() {

        loadMessage.textContent = "";
        loadMessage.className = "load-message";
    }

    // ========================================
    // CHECK SESSION AND LOAD USER
    // ========================================

    async function checkSession() {

        try {

            const data = await apiRequest("/api/me");

            if (!data.user) {
                window.location.href = "login.html";
                return false;
            }

            const user = data.user;

            localStorage.setItem("user", JSON.stringify(user));
            localStorage.setItem("freshFirstUser", JSON.stringify(user));
            localStorage.setItem("username", user.username || "");
            localStorage.setItem("role", user.role || "");

            loadUser(user);

            return true;

        } catch (error) {

            console.error("Session error:", error);

            if (error.message.includes("Session expired")) {
                return false;
            }

            showMessage(
                "Unable to verify your login session. Please refresh the page.",
                "error"
            );

            return false;
        }
    }

    // ========================================
    // USER PROFILE
    // ========================================

    function loadUser(user) {

        const name =
            user.full_name ||
            user.fullName ||
            user.username ||
            "Project User";

        const role = String(user.role || "USER").toUpperCase();

        document.getElementById("userName").textContent = name;
        document.getElementById("userRole").textContent = role;

        document.getElementById("profileAvatar").textContent =
            name.trim().charAt(0).toUpperCase() || "P";
    }

    // ========================================
    // PROFILE DROPDOWN
    // ========================================

    function setupProfileMenu() {

        const trigger = document.getElementById("profileTrigger");
        const menu = document.getElementById("profileMenu");

        if (!trigger || !menu) return;

        function toggleMenu() {

            const isOpen = menu.classList.toggle("show");

            trigger.setAttribute(
                "aria-expanded",
                isOpen ? "true" : "false"
            );
        }

        trigger.addEventListener("click", toggleMenu);

        trigger.addEventListener("keydown", function (event) {

            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                toggleMenu();
            }
        });

        document.addEventListener("click", function (event) {

            if (!trigger.contains(event.target) && !menu.contains(event.target)) {
                menu.classList.remove("show");
                trigger.setAttribute("aria-expanded", "false");
            }
        });
    }

    // ========================================
    // PRODUCT DETAILS
    // ========================================

    function getProductName(product) {

        return product.product_name ||
            product.name ||
            product.productName ||
            "Unnamed Product";
    }

    function getProductCategory(product) {

        if (product.category_name) return product.category_name;

        if (typeof product.category === "string") {
            return product.category;
        }

        const category = categories.find(item =>
            Number(item.category_id) === Number(product.category_id)
        );

        return category ? category.category_name : "—";
    }

    function getQuantity(product) {

        return product.quantity ??
            product.stock_quantity ??
            product.stock ??
            0;
    }

    function getTemperature(product) {

        return product.storage_temperature ??
            product.temperature ??
            product.actual_temperature ??
            product.temp ??
            null;
    }

    function getExpiry(product) {

        return product.expiry_date ||
            product.expiryDate ||
            product.expiry ||
            "";
    }

    function findCategory(product) {

        return categories.find(category =>
            Number(category.category_id) === Number(product.category_id)
        ) || categories.find(category =>
            String(category.category_name || "").toLowerCase() ===
            String(getProductCategory(product)).toLowerCase()
        ) || {};
    }

    // ========================================
    // DATE PARSER
    // ========================================

    function parseDateOnly(value) {

        if (!value) return null;

        const parts = String(value).substring(0, 10).split("-");

        if (parts.length !== 3) return null;

        const date = new Date(
            Number(parts[0]),
            Number(parts[1]) - 1,
            Number(parts[2])
        );

        return Number.isNaN(date.getTime()) ? null : date;
    }

    // ========================================
    // PRIORITY & REASON (FROM BACKEND RESULT)
    // ========================================

    function getPriorityReason(product, level) {
        const expiry = getExpiry(product);
        const temperature = getTemperature(product);
        const minTemp = Number(product.min_storage_temp);
        const maxTemp = Number(product.max_storage_temp);

        if (level === "CRITICAL") {
            if (expiry) {
                const expiryDate = parseDateOnly(expiry);
                if (expiryDate) {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const diff = Math.ceil((expiryDate.getTime() - today.getTime()) / 86400000);
                    if (diff < 0) {
                        return `Expired ${Math.abs(diff)} day(s) ago`;
                    }
                }
            }
            return "Product expired";
        }

        if (level === "INSPECTION") {
            return "Storage temperature not recorded";
        }

        if (level === "HIGH") {
            if (temperature !== null && Number.isFinite(minTemp) && Number.isFinite(maxTemp)) {
                return `Temperature ${temperature}°C outside safe range (${minTemp}°C to ${maxTemp}°C)`;
            }
            return "Temperature outside safe range";
        }

        if (level === "MEDIUM") {
            if (expiry) {
                const expiryDate = parseDateOnly(expiry);
                if (expiryDate) {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const diff = Math.ceil((expiryDate.getTime() - today.getTime()) / 86400000);
                    if (diff === 0) return "Expires today";
                    if (diff > 0) return `Expires in ${diff} day(s)`;
                }
            }
            return "Near expiry";
        }

        return "Stock condition is good";
    }

    function calculatePriority(product) {
        if (product.priority) {
            const level = String(product.priority).trim().toUpperCase();
            return {
                level,
                reason: product.reason || getPriorityReason(product, level)
            };
        }

        const category = findCategory(product);
        const expiry = getExpiry(product);
        const temperature = getTemperature(product);

        const minTemp = Number(product.min_storage_temp ?? category.min_storage_temp);
        const maxTemp = Number(product.max_storage_temp ?? category.max_storage_temp);

        const nearExpiryDays = Number(
            product.near_expiry_days ?? category.near_expiry_days ?? 3
        );

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (expiry) {
            const expiryDate = parseDateOnly(expiry);
            if (expiryDate) {
                const difference = Math.ceil(
                    (expiryDate.getTime() - today.getTime()) / 86400000
                );
                if (difference < 0) {
                    return { level: "CRITICAL", reason: "Product expired" };
                }
                if (temperature === null || temperature === undefined || temperature === "") {
                    return { level: "INSPECTION", reason: "Storage temperature not recorded" };
                }
                const currentTemp = Number(temperature);
                if (
                    Number.isFinite(currentTemp) &&
                    Number.isFinite(minTemp) &&
                    Number.isFinite(maxTemp) &&
                    (currentTemp < minTemp || currentTemp > maxTemp)
                ) {
                    return { level: "HIGH", reason: "Temperature outside safe range" };
                }
                if (difference <= nearExpiryDays) {
                    return {
                        level: "MEDIUM",
                        reason: difference === 0 ? "Expires today" : `Expires in ${difference} day(s)`
                    };
                }
            }
        }

        return { level: "LOW", reason: "Stock condition is good" };
    }

    // ========================================
    // PRIORITY BADGE
    // ========================================

    function getPriorityBadge(priority) {

        const classes = {
            CRITICAL: "badge-critical",
            HIGH: "badge-high",
            MEDIUM: "badge-medium",
            LOW: "badge-low",
            INSPECTION: "badge-inspection"
        };

        return `
            <span class="priority-badge ${classes[priority] || "badge-low"}">
                ${escapeHTML(priority)}
            </span>
        `;
    }

    // ========================================
    // UPDATE SUMMARY
    // ========================================

    function updateSummary() {

        const priorities = products.map(calculatePriority);

        document.getElementById("criticalCount").textContent =
            priorities.filter(item => item.level === "CRITICAL").length;

        document.getElementById("highCount").textContent =
            priorities.filter(item => item.level === "HIGH").length;

        document.getElementById("mediumCount").textContent =
            priorities.filter(item => item.level === "MEDIUM").length;

        document.getElementById("inspectionCount").textContent =
            priorities.filter(item => item.level === "INSPECTION").length;
    }

    // ========================================
    // DISPLAY PRODUCTS
    // ========================================

    function displayProducts() {

        const search = searchInput.value.toLowerCase().trim();
        const selectedPriority = priorityFilter.value;

        const filtered = products.filter(product => {

            const name = getProductName(product).toLowerCase();
            const category = String(getProductCategory(product)).toLowerCase();

            const priority = calculatePriority(product);

            return (
                (name.includes(search) || category.includes(search)) &&
                (selectedPriority === "ALL" ||
                    priority.level === selectedPriority)
            );
        });

        if (filtered.length === 0) {

            priorityTable.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-message">
                        No priority items found.
                    </td>
                </tr>
            `;

            return;
        }

        priorityTable.innerHTML = filtered.map(product => {

            const priority = calculatePriority(product);

            const temperature = getTemperature(product);
            const expiry = getExpiry(product);

            return `
                <tr>
                    <td><strong>${escapeHTML(getProductName(product))}</strong></td>
                    <td>${escapeHTML(getProductCategory(product))}</td>
                    <td>${escapeHTML(getQuantity(product))}</td>
                    <td>
                        ${
                            temperature === null || temperature === ""
                                ? "Not recorded"
                                : escapeHTML(temperature) + " °C"
                        }
                    </td>
                    <td>${expiry ? escapeHTML(expiry) : "—"}</td>
                    <td>${getPriorityBadge(priority.level)}</td>
                    <td>${escapeHTML(priority.reason)}</td>
                </tr>
            `;

        }).join("");
    }

    // ========================================
    // LOAD PRODUCTS AND CATEGORIES
    // ========================================

    async function loadProducts() {

        refreshButton.disabled = true;
        refreshButton.textContent = "Loading...";

        priorityTable.innerHTML = `
            <tr>
                <td colspan="7" class="empty-message">
                    Loading priority products...
                </td>
            </tr>
        `;

        hideMessage();

        try {

            const [priorityData, categoryData] = await Promise.all([
                apiRequest("/api/priority"),
                apiRequest("/api/categories")
            ]);

            products = extractArray(priorityData, ["products", "data"]);
            categories = extractArray(categoryData, ["categories", "data"]);

            updateSummary();
            displayProducts();

            if (products.length === 0) {
                showMessage("No products are available in the stock database.", "info");
            }

        } catch (error) {

            console.error("Priority loading error:", error);

            products = [];
            categories = [];

            updateSummary();

            priorityTable.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-message">
                        Unable to load priority products.
                    </td>
                </tr>
            `;

            showMessage(error.message, "error");

        } finally {

            refreshButton.disabled = false;
            refreshButton.textContent = "↻ Refresh";
        }
    }

    // ========================================
    // LOGOUT
    // ========================================

    async function logout(event) {

        if (event) event.preventDefault();

        if (!confirm("Are you sure you want to logout?")) return;

        try {

            await fetch(API + "/api/logout", {
                method: "POST",
                credentials: "include"
            });

        } catch (error) {
            console.error("Logout error:", error);
        }

        localStorage.removeItem("freshFirstUser");
        localStorage.removeItem("user");
        localStorage.removeItem("username");
        localStorage.removeItem("role");

        window.location.href = "login.html";
    }

    // ========================================
    // EVENT LISTENERS
    // ========================================

    searchInput.addEventListener("input", displayProducts);
    priorityFilter.addEventListener("change", displayProducts);
    refreshButton.addEventListener("click", loadProducts);

    document.getElementById("sidebarLogout").addEventListener("click", logout);
    document.getElementById("profileLogout").addEventListener("click", logout);

    // ========================================
    // START PAGE
    // ========================================

    const loggedIn = await checkSession();

    if (!loggedIn) return;

    setupProfileMenu();
    await loadProducts();

});
