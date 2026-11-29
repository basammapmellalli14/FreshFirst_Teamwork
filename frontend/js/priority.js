
// ============================================
// FRESH FIRST - PRIORITY MANAGEMENT
// ============================================

const API = "";

document.addEventListener("DOMContentLoaded", async function () {

    let priorityProducts = [];

    const priorityFilter = document.getElementById("priorityFilter");
    const priorityTable = document.getElementById("priorityTable");
    const searchInput = document.getElementById("searchInput");

    // ========================================
    // CHECK LOGIN SESSION
    // ========================================

    async function checkSession() {

        try {

            const response = await fetch(API + "/api/me", {
                method: "GET",
                credentials: "include"
            });

            if (!response.ok) {
                window.location.href = "login.html";
                return false;
            }

            const data = await response.json();

            if (data.status !== "success" || !data.user) {
                window.location.href = "login.html";
                return false;
            }

            localStorage.setItem(
                "user",
                JSON.stringify(data.user)
            );

            localStorage.setItem(
                "username",
                data.user.username || ""
            );

            localStorage.setItem(
                "role",
                data.user.role || ""
            );

            return true;

        } catch (error) {

            console.error("Session error:", error);

            if (priorityTable) {
                priorityTable.innerHTML = `
                    <tr>
                        <td colspan="7" class="empty-message">
                            Unable to connect to the backend.
                        </td>
                    </tr>
                `;
            }

            return false;
        }
    }

    // ========================================
    // LOAD USER PROFILE
    // ========================================

    function loadUser(user) {

        const name =
            user.full_name ||
            user.fullName ||
            user.username ||
            "User";

        const role = String(
            user.role || "USER"
        ).toUpperCase();

        const userName = document.getElementById("userName");
        const userRole = document.getElementById("userRole");
        const profileAvatar = document.getElementById("profileAvatar");

        if (userName) {
            userName.textContent = name;
        }

        if (userRole) {
            userRole.textContent = role;
        }

        if (profileAvatar) {
            profileAvatar.textContent =
                name.trim().charAt(0).toUpperCase() || "U";
        }
    }

    // ========================================
    // PROFILE DROPDOWN
    // ========================================

    function setupProfileMenu() {

        const trigger = document.getElementById("profileTrigger");
        const menu = document.getElementById("profileMenu");

        if (!trigger || !menu) return;

        function toggleMenu() {

            menu.classList.toggle("show");

            trigger.setAttribute(
                "aria-expanded",
                menu.classList.contains("show") ? "true" : "false"
            );
        }

        trigger.addEventListener("click", toggleMenu);

        trigger.addEventListener("keydown", function(event) {

            if (event.key === "Enter" || event.key === " ") {

                event.preventDefault();
                toggleMenu();
            }
        });

        document.addEventListener("click", function(event) {

            if (
                !trigger.contains(event.target) &&
                !menu.contains(event.target)
            ) {

                menu.classList.remove("show");

                trigger.setAttribute("aria-expanded", "false");
            }
        });
    }

    // ========================================
    // LOAD PRIORITY PRODUCTS FROM BACKEND
    // ========================================

    async function loadProducts() {

        if (priorityTable) {

            priorityTable.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-message">
                        Loading priority products...
                    </td>
                </tr>
            `;
        }

        try {

            const response = await fetch(API + "/api/priority", {
                method: "GET",
                credentials: "include"
            });

            if (response.status === 401) {
                window.location.href = "login.html";
                return;
            }

            const data = await response.json();

            if (!response.ok || data.status !== "success") {

                throw new Error(
                    data.message || "Unable to load priority products."
                );
            }

            priorityProducts =
                data.products ||
                data.priority ||
                data.items ||
                [];

            if (!Array.isArray(priorityProducts)) {
                priorityProducts = [];
            }

            updateSummary();
            displayProducts();

        } catch (error) {

            console.error("Priority loading error:", error);

            if (priorityTable) {

                priorityTable.innerHTML = `
                    <tr>
                        <td colspan="7" class="empty-message">
                            ${escapeHTML(error.message)}
                        </td>
                    </tr>
                `;
            }
        }
    }

    // ========================================
    // UPDATE SUMMARY CARDS
    // ========================================

    function updateSummary() {

        const priorities = priorityProducts.map(product =>
            getPriority(product)
        );

        const counts = {
            CRITICAL: priorities.filter(p => p === "CRITICAL").length,
            HIGH: priorities.filter(p => p === "HIGH").length,
            MEDIUM: priorities.filter(p => p === "MEDIUM").length,
            INSPECTION: priorities.filter(p => p === "INSPECTION").length
        };

        const elements = {
            criticalCount: counts.CRITICAL,
            highCount: counts.HIGH,
            mediumCount: counts.MEDIUM,
            inspectionCount: counts.INSPECTION
        };

        Object.entries(elements).forEach(([id, count]) => {

            const element = document.getElementById(id);

            if (element) {
                element.textContent = count;
            }
        });
    }

    // ========================================
    // GET PRODUCT PRIORITY
    // ========================================

    function getPriority(product) {

        return String(
            product.priority ||
            product.priority_level ||
            "LOW"
        ).toUpperCase();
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
            <span class="priority-badge ${classes[priority] || ""}">
                ${escapeHTML(priority)}
            </span>
        `;
    }

    // ========================================
    // DISPLAY PRIORITY PRODUCTS
    // ========================================

    function displayProducts() {

        if (!priorityTable) return;

        const search = searchInput
            ? searchInput.value.toLowerCase().trim()
            : "";

        const selectedPriority = priorityFilter
            ? priorityFilter.value.toUpperCase()
            : "ALL";

        const filteredProducts = priorityProducts.filter(product => {

            const name = String(
                product.product_name || product.name || ""
            ).toLowerCase();

            const category = String(
                product.category_name || product.category || ""
            ).toLowerCase();

            const priority = getPriority(product);

            const matchesSearch =
                name.includes(search) ||
                category.includes(search);

            const matchesPriority =
                selectedPriority === "ALL" ||
                priority === selectedPriority;

            return matchesSearch && matchesPriority;
        });

        if (filteredProducts.length === 0) {

            priorityTable.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-message">
                        No priority items found.
                    </td>
                </tr>
            `;

            return;
        }

        priorityTable.innerHTML = filteredProducts.map(product => {

            const name = escapeHTML(
                product.product_name ||
                product.name ||
                "Unnamed Product"
            );

            const category = escapeHTML(
                product.category_name ||
                product.category ||
                "—"
            );

            const quantity = escapeHTML(
                product.quantity ?? "—"
            );

            const temperature =
                product.temperature ??
                product.storage_temperature ??
                product.actual_temperature ??
                null;

            const expiry = escapeHTML(
                product.expiry_date ||
                product.expiry ||
                "—"
            );

            const priority = getPriority(product);

            const reason = escapeHTML(
                product.reason ||
                product.priority_reason ||
                product.message ||
                "Requires attention"
            );

            return `
                <tr>
                    <td><strong>${name}</strong></td>
                    <td>${category}</td>
                    <td>${quantity}</td>
                    <td>
                        ${
                            temperature === null || temperature === ""
                                ? "Not recorded"
                                : escapeHTML(temperature)
                        }
                    </td>
                    <td>${expiry}</td>
                    <td>${getPriorityBadge(priority)}</td>
                    <td>${reason}</td>
                </tr>
            `;

        }).join("");
    }

    // ========================================
    // SEARCH
    // ========================================

    if (searchInput) {
        searchInput.addEventListener("input", displayProducts);
    }

    // ========================================
    // PRIORITY FILTER
    // ========================================

    if (priorityFilter) {
        priorityFilter.addEventListener("change", displayProducts);
    }

    // ========================================
    // REFRESH BUTTON
    // ========================================

    window.loadProducts = loadProducts;

    // ========================================
    // LOGOUT
    // ========================================

    window.logout = async function(event) {

        if (event) {
            event.preventDefault();
        }

        const confirmLogout = confirm(
            "Are you sure you want to logout?"
        );

        if (!confirmLogout) return;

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
    };

    // ========================================
    // START PAGE
    // ========================================

    const loggedIn = await checkSession();

    if (!loggedIn) return;

    const user = JSON.parse(
        localStorage.getItem("user") || "{}"
    );

    loadUser(user);
    setupProfileMenu();
    await loadProducts();

});
