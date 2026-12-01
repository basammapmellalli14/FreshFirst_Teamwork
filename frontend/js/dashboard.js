
// ==================================================
// FRESH FIRST - DASHBOARD JAVASCRIPT
// Database Integrated Dashboard
// ==================================================

let products = [];
let categories = [];
let currentFilter = "ALL";
let currentSlide = 0;
let slideTimer = null;

// ==================================================
// COMMON FUNCTIONS
// ==================================================

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function getDaysLeft(expiryDate) {
    if (!expiryDate) return null;

    const dateText = String(expiryDate).slice(0, 10);
    const expiry = new Date(dateText + "T00:00:00");

    if (Number.isNaN(expiry.getTime())) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return Math.ceil((expiry - today) / 86400000);
}

function formatDate(value) {
    if (!value) return "Not available";

    const date = new Date(
        String(value).slice(0, 10) + "T00:00:00"
    );

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

// ==================================================
// USER INFORMATION
// ==================================================

function loadUser(userData = null) {
    let user = userData || {};

    if (!userData) {
        try {
            user = JSON.parse(
                localStorage.getItem("freshFirstUser") ||
                localStorage.getItem("user") ||
                "{}"
            );
        } catch (error) {
            console.error("User information error:", error);
            user = {};
        }
    }

    const name =
        user.full_name ||
        user.name ||
        user.username ||
        localStorage.getItem("username") ||
        "Administrator";

    const role =
        user.role ||
        localStorage.getItem("role") ||
        "ADMIN";

    setText("profileName", name);
    setText("profileRole", String(role).toUpperCase());
    setText("dropdownName", name);
    setText("dropdownRole", String(role).toUpperCase());
    setText("avatar", name.charAt(0).toUpperCase());
}

// ==================================================
// PROFILE DROPDOWN
// ==================================================

function toggleProfileMenu(event) {
    if (event) event.stopPropagation();

    const dropdown = document.getElementById("profileDropdown");
    const trigger = document.getElementById("profileTrigger");

    if (!dropdown || !trigger) return;

    const isOpen = dropdown.classList.toggle("show");

    trigger.setAttribute("aria-expanded", String(isOpen));
}

document.addEventListener("click", function (event) {
    const container = document.getElementById("profileContainer");
    const dropdown = document.getElementById("profileDropdown");
    const trigger = document.getElementById("profileTrigger");

    if (
        container &&
        dropdown &&
        trigger &&
        !container.contains(event.target)
    ) {
        dropdown.classList.remove("show");
        trigger.setAttribute("aria-expanded", "false");
    }
});

// ==================================================
// LOGOUT
// ==================================================

async function logout(event) {
    if (event) event.preventDefault();

    if (!confirm("Are you sure you want to logout?")) {
        return;
    }

    const button = document.querySelector(".dropdown-logout");

    if (button) {
        button.disabled = true;
        button.textContent = "Logging out...";
    }

    try {
        const response = await fetch("/api/logout", {
            method: "POST",
            credentials: "include",
            headers: {
                "Accept": "application/json"
            }
        });

        if (!response.ok) {
            console.error("Logout request returned:", response.status);
        }

    } catch (error) {
        console.error("Logout request failed:", error);

    } finally {
        localStorage.removeItem("freshFirstUser");
        localStorage.removeItem("user");
        localStorage.removeItem("username");
        localStorage.removeItem("role");

        window.location.href = "/login.html";
    }
}

// ==================================================
// IMAGE SLIDER
// ==================================================

function showSlide(index) {
    const slides = document.querySelectorAll(".slide");
    const dots = document.querySelectorAll(".slider-dot");

    if (!slides.length) return;

    currentSlide = (index + slides.length) % slides.length;

    slides.forEach((slide, i) => {
        slide.classList.toggle("active", i === currentSlide);
    });

    dots.forEach((dot, i) => {
        dot.classList.toggle("active", i === currentSlide);
    });
}

function startSlider() {
    if (slideTimer) {
        clearInterval(slideTimer);
    }

    const slides = document.querySelectorAll(".slide");

    if (slides.length <= 1) return;

    slideTimer = setInterval(() => {
        showSlide(currentSlide + 1);
    }, 4000);
}

// ==================================================
// CLASSIFY PRODUCTS
// ==================================================

function prepareProduct(product) {
    const priority = String(
        product.priority ||
        product.priority_level ||
        ""
    ).toUpperCase();

    const daysLeft = getDaysLeft(product.expiry_date);

    let status = "HEALTHY";
    let reason = "";
    let action = "";

    if (daysLeft !== null && daysLeft < 0) {
        status = "CRITICAL";
        reason = "Product has expired.";
        action = "Check the product and remove it from usable stock if required.";

    } else if (priority === "CRITICAL") {
        status = "CRITICAL";
        reason = "Product has CRITICAL priority.";
        action = "Take immediate action on this product.";

    } else if (priority === "INSPECTION") {
        status = "INSPECTION";
        reason = "Product requires inspection.";
        action = "Verify product condition and storage temperature.";

    } else if (priority === "HIGH" || priority === "MEDIUM") {
        status = "ALERT";
        reason = "Product has " + priority + " priority.";
        action = "Check this product and take action soon.";

    } else if (daysLeft !== null && daysLeft <= 3) {
        status = "ALERT";

        reason = daysLeft === 0
            ? "Product expires today."
            : "Product is near its expiry date.";

        action = "Check the product and plan to use or manage it soon.";

    } else if (!product.expiry_date) {
        status = "INSPECTION";
        reason = "Expiry date is not available.";
        action = "Verify the product expiry details.";
    }

    return {
        ...product,
        daysLeft,
        dashboardStatus: status,
        attentionReason: reason,
        recommendedAction: action
    };
}

// ==================================================
// LOAD PRODUCTS FROM DATABASE
// ==================================================

async function loadProducts() {
    const productList = document.getElementById("productList");
    const attentionList = document.getElementById("criticalList");

    if (!productList || !attentionList) {
        console.error("Dashboard product containers are missing.");
        return;
    }

    productList.innerHTML =
        '<p class="loading-message">Loading products from database...</p>';

    attentionList.innerHTML =
        '<p class="loading-message">Checking products that need attention...</p>';

    try {
        let response = await fetch("/api/products", {
            method: "GET",
            credentials: "include",
            headers: {
                "Accept": "application/json"
            }
        });

        let data = await response.json().catch(() => ({}));

        if (response.status === 401 || response.status === 403) {
            window.location.href = "/login.html";
            return;
        }

        // Fallback to /api/priority if /api/products fails due to backend schema mismatch
        if (!response.ok && response.status >= 500) {
            console.warn("/api/products returned HTTP " + response.status + "; falling back to /api/priority.");
            response = await fetch("/api/priority", {
                method: "GET",
                credentials: "include",
                headers: {
                    "Accept": "application/json"
                }
            });
            data = await response.json().catch(() => ({}));
        }

        if (!response.ok) {
            throw new Error(
                data.message ||
                data.error ||
                "Products API returned HTTP " + response.status
            );
        }

        if (data.status && data.status !== "success") {
            throw new Error(
                data.message || "Unable to retrieve products."
            );
        }

        let apiProducts = [];

        if (Array.isArray(data)) {
            apiProducts = data;

        } else if (Array.isArray(data.products)) {
            apiProducts = data.products;

        } else if (data.data && Array.isArray(data.data.products)) {
            apiProducts = data.data.products;

        } else if (Array.isArray(data.data)) {
            apiProducts = data.data;

        } else {
            throw new Error("Invalid products response from backend.");
        }

        products = apiProducts.map(prepareProduct);

        updateHealth();
        displayProducts();
        displayCritical();
        updateCategoryOverview();
        displayLowStock();

        console.log(
            "Fresh First Dashboard: Products loaded successfully.",
            products.length
        );

    } catch (error) {
        console.error("Dashboard API Error:", error);

        products = [];

        updateHealth();
        updateCategoryOverview();
        displayLowStock();

        productList.innerHTML =
            '<p class="error-message">' +
            escapeHTML(error.message) +
            '</p>';

        attentionList.innerHTML =
            '<p class="error-message">' +
            escapeHTML(error.message) +
            '</p>';

        setText("productCount", "Unable to load");
        setText("attentionCount", "Unable to load");
    }
}

// ==================================================
// UPDATE STOCK HEALTH
// ==================================================

function updateHealth() {
    const total = products.length;

    const healthy = products.filter(
        p => p.dashboardStatus === "HEALTHY"
    ).length;

    const alert = products.filter(
        p => p.dashboardStatus === "ALERT"
    ).length;

    const critical = products.filter(
        p => p.dashboardStatus === "CRITICAL"
    ).length;

    const inspection = products.filter(
        p => p.dashboardStatus === "INSPECTION"
    ).length;

    const percentage = total > 0
        ? Math.round((healthy / total) * 100)
        : 0;

    setText("totalProducts", total);
    setText("validProducts", healthy);
    setText("nearExpiry", alert);
    setText("expiredProducts", critical);

    setText("healthHealthy", healthy);
    setText("healthAlert", alert);
    setText("healthCritical", critical);
    setText("healthInspection", inspection);

    setText("healthValid", healthy);
    setText("healthNear", alert);
    setText("healthExpired", critical);
    setText("healthInspectionCount", inspection);

    setText("healthNumber", percentage + "%");

    const circle = document.getElementById("healthCircle");

    let color = "#22c55e";
    let title = "Healthy Stock 🎉";
    let description = "Your stock is in good condition.";
    let statusText = "🟢 Stock is healthy";

    if (total === 0) {
        color = "#9ca3af";
        title = "No Stock Available";
        description = "Add products to view stock health.";
        statusText = "⚪ No stock data";

    } else if (critical > 0) {
        color = "#ef4444";
        title = "Critical Stock Condition 🚨";
        description = critical + " product(s) need immediate attention.";
        statusText = "🔴 Critical products found";

    } else if (alert > 0) {
        color = "#f59e0b";
        title = "Attention Required ⚠️";
        description = alert + " product(s) need attention.";
        statusText = "🟡 Alerts found";

    } else if (inspection > 0) {
        color = "#8b5cf6";
        title = "Inspection Required";
        description = inspection + " product(s) need inspection.";
        statusText = "🟣 Inspection needed";
    }

    if (circle) {
        const degree = percentage * 3.6;

        circle.style.background =
            `conic-gradient(${color} 0deg ${degree}deg, #e5e7eb ${degree}deg 360deg)`;
    }

    setText("healthTitle", title);
    setText("healthDescription", description);
    setText("healthStatus", statusText);
}

// ==================================================
// FILTER PRODUCTS BY HEALTH
// ==================================================

function showHealthProducts(status) {
    currentFilter = currentFilter === status
        ? "ALL"
        : status;

    document.querySelectorAll(".health-point").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.filter === currentFilter
        );
    });

    displayProducts();

    const panel = document.getElementById("productPanel");

    if (panel) {
        panel.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }
}

// ==================================================
// DISPLAY STOCK PRODUCTS
// ==================================================

function displayProducts() {
    const container = document.getElementById("productList");

    if (!container) return;

    let visibleProducts = products;

    if (currentFilter !== "ALL") {
        visibleProducts = products.filter(
            p => p.dashboardStatus === currentFilter
        );
    }

    setText(
        "productCount",
        visibleProducts.length +
        " products" +
        (currentFilter !== "ALL" ? " - " + currentFilter : "")
    );

    container.innerHTML = "";

    if (visibleProducts.length === 0) {
        container.innerHTML =
            '<p class="loading-message">' +
            (currentFilter === "ALL"
                ? "No products available."
                : "No products found for this status.") +
            "</p>";

        return;
    }

    visibleProducts.forEach(product => {
        const status = product.dashboardStatus;

        let statusClass = "status-valid";
        let icon = "🟢";
        let daysClass = "days-good";

        if (status === "ALERT") {
            statusClass = "status-near";
            icon = "🟠";
            daysClass = "days-warning";

        } else if (status === "CRITICAL") {
            statusClass = "status-expired";
            icon = "🔴";
            daysClass = "days-danger";

        } else if (status === "INSPECTION") {
            statusClass = "status-inspection";
            icon = "🟣";
            daysClass = "days-warning";
        }

        let daysText = "Not available";

        if (product.daysLeft !== null) {
            if (product.daysLeft < 0) {
                daysText =
                    Math.abs(product.daysLeft) + " day(s) overdue";

                daysClass = "days-danger";

            } else if (product.daysLeft === 0) {
                daysText = "Expires today";
                daysClass = "days-danger";

            } else {
                daysText = product.daysLeft + " day(s) left";
            }
        }

        const row = document.createElement("div");
        row.className = "product-row";

        row.innerHTML = `
            <div class="product-name">
                <strong>
                    ${icon}
                    ${escapeHTML(product.product_name || "Unnamed product")}
                </strong>

                <span>
                    🏷️
                    ${escapeHTML(product.category_name || "Uncategorized")}
                </span>
            </div>

            <div>
                📦
                ${escapeHTML(product.quantity ?? "N/A")}
                ${escapeHTML(product.unit || "")}
            </div>

            <div>
                📅
                ${escapeHTML(formatDate(product.expiry_date))}
            </div>

            <div class="${daysClass}">
                ${escapeHTML(daysText)}
            </div>

            <div>
                <span class="${statusClass}">
                    ${escapeHTML(status)}
                </span>
            </div>
        `;

        container.appendChild(row);
    });
}

// ==================================================
// PENDING ATTENTION
// ==================================================

function displayCritical() {
    const container = document.getElementById("criticalList");

    if (!container) return;

    const attentionProducts = products.filter(
        p => p.dashboardStatus !== "HEALTHY"
    );

    setText("attentionCount", attentionProducts.length + " items");

    container.innerHTML = "";

    if (attentionProducts.length === 0) {
        container.innerHTML =
            '<div class="empty-attention">' +
            '🎉 No pending attention items! All products are healthy.' +
            '</div>';

        return;
    }

    const order = {
        CRITICAL: 1,
        ALERT: 2,
        INSPECTION: 3
    };

    attentionProducts.sort((a, b) => {
        return (
            (order[a.dashboardStatus] || 4) -
            (order[b.dashboardStatus] || 4)
        );
    });

    attentionProducts.forEach(product => {
        const status = product.dashboardStatus;

        let icon = "⚠️";
        let itemClass = "";
        let priorityClass = "priority-medium";

        if (status === "CRITICAL") {
            icon = "🚨";
            itemClass = "critical";
            priorityClass += " priority-critical";

        } else if (status === "INSPECTION") {
            icon = "🔍";
            itemClass = "inspection";
            priorityClass += " priority-inspection";
        }

        const div = document.createElement("div");
        div.className = "critical-item " + itemClass;

        div.innerHTML = `
            <div class="critical-icon">
                ${icon}
            </div>

            <div class="critical-info">
                <strong>
                    ${escapeHTML(product.product_name || "Unnamed product")}
                </strong>

                <p>
                    Category:
                    ${escapeHTML(product.category_name || "Uncategorized")}
                </p>

                <p>
                    Expiry:
                    ${escapeHTML(formatDate(product.expiry_date))}
                </p>

                <p>
                    <strong>Issue:</strong>
                    ${escapeHTML(product.attentionReason)}
                </p>

                <p>
                    <strong>Action:</strong>
                    ${escapeHTML(product.recommendedAction)}
                </p>
            </div>

            <span class="${priorityClass}">
                ${escapeHTML(status)}
            </span>
        `;

        container.appendChild(div);
    });
}

// ==================================================
// CATEGORY OVERVIEW
// ==================================================

function updateCategoryOverview() {
    const grid = document.getElementById("categoryOverviewGrid");

    if (grid && categories.length > 0) {
        const iconFor = name => {
            const lower = String(name || "").toLowerCase();
            if (lower.includes("fruit")) return "🍎";
            if (lower.includes("veg")) return "🥦";
            if (lower.includes("dairy") || lower.includes("milk")) return "🥛";
            if (lower.includes("bakery") || lower.includes("bread")) return "🍞";
            return "🏷️";
        };

        grid.innerHTML = categories.map(cat => {
            const count = products.filter(p =>
                Number(p.category_id) === Number(cat.category_id) ||
                String(p.category_name || "").toLowerCase() === String(cat.category_name || "").toLowerCase()
            ).length;

            return `
                <div class="category-card">
                    <div class="category-icon">${iconFor(cat.category_name)}</div>
                    <div>
                        <h3>${escapeHTML(cat.category_name)}</h3>
                        <p><strong>${count}</strong> Product${count === 1 ? "" : "s"}</p>
                    </div>
                </div>
            `;
        }).join("");
        return;
    }

    let fruits = 0;
    let vegetables = 0;
    let dairy = 0;
    let other = 0;

    products.forEach(product => {
        const category = String(
            product.category_name ||
            product.category ||
            ""
        ).toLowerCase().trim();

        if (category.includes("fruit")) {
            fruits++;

        } else if (
            category.includes("vegetable") ||
            category.includes("veg")
        ) {
            vegetables++;

        } else if (
            category.includes("dairy") ||
            category.includes("milk") ||
            category.includes("curd")
        ) {
            dairy++;

        } else {
            other++;
        }
    });

    setText("fruitCount", fruits);
    setText("vegetableCount", vegetables);
    setText("dairyCount", dairy);
    setText("otherCategoryCount", other);
}

// ==================================================
// LOW STOCK ALERTS
// ==================================================

function getStockThreshold(product) {
    const possibleFields = [
        "minimum_stock",
        "min_stock",
        "minimum_quantity",
        "min_quantity",
        "reorder_level",
        "low_stock_threshold"
    ];

    for (const field of possibleFields) {
        const value = product[field];

        if (
            value !== null &&
            value !== undefined &&
            value !== "" &&
            Number.isFinite(Number(value))
        ) {
            return Number(value);
        }
    }

    return null;
}

function displayLowStock() {
    const container = document.getElementById("lowStockList");

    if (!container) return;

    container.innerHTML = "";

    const lowStockProducts = [];
    let productsWithoutThreshold = 0;

    products.forEach(product => {
        const quantity = Number(product.quantity);
        const threshold = getStockThreshold(product);

        if (
            threshold === null ||
            !Number.isFinite(quantity)
        ) {
            productsWithoutThreshold++;
            return;
        }

        if (quantity <= threshold) {
            lowStockProducts.push({
                ...product,
                stockThreshold: threshold
            });
        }
    });

    setText(
        "lowStockCount",
        lowStockProducts.length + " low-stock products"
    );

    if (lowStockProducts.length === 0) {
        if (products.length === 0) {
            container.innerHTML =
                '<div class="empty-low-stock">' +
                'No product data available.' +
                '</div>';

        } else if (productsWithoutThreshold === products.length) {
            container.innerHTML =
                '<div class="loading-message">' +
                'Low-stock thresholds are not available in the product records. ' +
                'Configure minimum-stock values to display low-stock alerts.' +
                '</div>';

        } else {
            container.innerHTML =
                '<div class="empty-low-stock">' +
                '✅ No low-stock products found among products with configured thresholds.' +
                '</div>';
        }

        return;
    }

    lowStockProducts.forEach(product => {
        const div = document.createElement("div");
        div.className = "low-stock-item";

        div.innerHTML = `
            <div class="low-stock-info">
                <strong>
                    ${escapeHTML(product.product_name || "Unnamed product")}
                </strong>

                <span>
                    ${escapeHTML(product.category_name || "Uncategorized")}
                </span>
            </div>

            <span class="low-stock-quantity">
                ${escapeHTML(product.quantity)}
                ${escapeHTML(product.unit || "")}
                left
            </span>
        `;

        container.appendChild(div);
    });
}

// ==================================================
// LOAD CATEGORIES, VERIFICATIONS, ACTIONS & HISTORY
// ==================================================

async function fetchJsonSafe(url) {
    const response = await fetch(url, {
        method: "GET",
        credentials: "include",
        headers: { "Accept": "application/json" }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.status === "error") {
        throw new Error(data.message || "Request failed (" + response.status + ")");
    }
    return data;
}

async function loadCategoriesOverview() {
    try {
        const data = await fetchJsonSafe("/api/categories");
        categories = Array.isArray(data.categories) ? data.categories : [];
        updateCategoryOverview();
    } catch (error) {
        console.error("Dashboard categories error:", error);
    }
}

async function loadVerificationSummary() {
    const list = document.getElementById("recentVerificationsList");
    try {
        const data = await fetchJsonSafe("/api/verifications");
        const verifications = Array.isArray(data.verifications) ? data.verifications : [];

        const safe = verifications.filter(v => String(v.status || "").toUpperCase() === "SAFE").length;
        const warning = verifications.filter(v => String(v.status || "").toUpperCase() === "WARNING").length;
        const unsafe = verifications.filter(v => String(v.status || "").toUpperCase() === "UNSAFE").length;

        setText("dashSafeVerifications", safe);
        setText("dashWarningVerifications", warning);
        setText("dashUnsafeVerifications", unsafe);
        setText("verificationTotalLabel", verifications.length + " checks");

        if (!list) return;
        if (!verifications.length) {
            list.innerHTML = '<div class="empty-low-stock">No verification records yet.</div>';
            return;
        }

        list.innerHTML = verifications.slice(0, 5).map(v => {
            const st = String(v.status || "SAFE").toUpperCase();
            const cls = st === "UNSAFE" ? "critical" : st === "WARNING" ? "" : "inspection";
            const badgeCls = st === "UNSAFE" ? "priority-medium priority-critical" : "priority-medium";
            return `
                <div class="critical-item ${cls}">
                    <div class="critical-info">
                        <strong>${escapeHTML(v.product_name || "Product")}</strong>
                        <p>Temp: ${escapeHTML(v.actual_temperature ?? "—")} °C • By ${escapeHTML(v.verified_by || "Staff")}</p>
                    </div>
                    <span class="${badgeCls}">${escapeHTML(st)}</span>
                </div>
            `;
        }).join("");
    } catch (error) {
        console.error("Dashboard verifications error:", error);
        if (list) list.innerHTML = '<p class="error-message">' + escapeHTML(error.message) + '</p>';
    }
}

async function loadPendingActions() {
    const list = document.getElementById("pendingActionsList");
    try {
        const data = await fetchJsonSafe("/api/actions");
        const actions = Array.isArray(data.actions) ? data.actions : [];
        const pending = actions.filter(a => {
            const st = String(a.status || a.action_status || "").toUpperCase();
            return st === "PENDING" || st === "IN_PROGRESS";
        });

        setText("pendingActionsBadge", pending.length + " open");

        if (!list) return;
        if (!pending.length) {
            list.innerHTML = '<div class="empty-attention">✅ No pending actions right now.</div>';
            return;
        }

        list.innerHTML = pending.slice(0, 6).map(a => {
            const pr = String(a.priority || "MEDIUM").toUpperCase();
            const st = String(a.status || a.action_status || "PENDING").toUpperCase();
            const itemCls = pr === "CRITICAL" ? "critical" : pr === "INSPECTION" ? "inspection" : "";
            const badgeCls = pr === "CRITICAL" ? "priority-medium priority-critical" : "priority-medium";
            return `
                <div class="critical-item ${itemCls}">
                    <div class="critical-info">
                        <strong>${escapeHTML(a.product_name || "Product")} — ${escapeHTML(a.action_type || "Action")}</strong>
                        <p>${escapeHTML(a.description || "Action required")} (${escapeHTML(st.replace(/_/g, " "))})</p>
                    </div>
                    <span class="${badgeCls}">${escapeHTML(pr)}</span>
                </div>
            `;
        }).join("");
    } catch (error) {
        console.error("Dashboard actions error:", error);
        if (list) list.innerHTML = '<p class="error-message">' + escapeHTML(error.message) + '</p>';
    }
}

async function loadRecentActivity() {
    const list = document.getElementById("recentActivityList");
    try {
        const data = await fetchJsonSafe("/api/history");
        const history = Array.isArray(data.history) ? data.history : [];
        setText("recentActivityCount", history.length + " total events");

        if (!list) return;
        if (!history.length) {
            list.innerHTML = '<div class="empty-low-stock">No recent activity recorded.</div>';
            return;
        }

        list.innerHTML = history.slice(0, 6).map(h => `
            <div class="critical-item inspection">
                <div class="critical-info">
                    <strong>${escapeHTML(h.activity || "Activity")} — ${escapeHTML(h.product_name || "Product")}</strong>
                    <p>${escapeHTML(h.details || "")} • By ${escapeHTML(h.user_name || "User")} • ${escapeHTML(h.activity_time || "")}</p>
                </div>
            </div>
        `).join("");
    } catch (error) {
        console.error("Dashboard history error:", error);
        if (list) list.innerHTML = '<p class="error-message">' + escapeHTML(error.message) + '</p>';
    }
}

// ==================================================
// VERIFY LOGIN SESSION AND START DASHBOARD
// ==================================================

document.addEventListener("DOMContentLoaded", async function () {
    try {
        const response = await fetch("/api/me", {
            method: "GET",
            credentials: "include",
            headers: {
                "Accept": "application/json"
            }
        });

        if (!response.ok) {
            window.location.href = "/login.html";
            return;
        }

        const data = await response.json();

        if (data.status !== "success" || !data.user) {
            window.location.href = "/login.html";
            return;
        }

        const user = data.user;

        localStorage.setItem("freshFirstUser", JSON.stringify(user));
        localStorage.setItem("user", JSON.stringify(user));
        localStorage.setItem("username", user.username || "");
        localStorage.setItem("role", user.role || "");

        loadUser(user);

        showSlide(0);
        startSlider();

        await loadProducts();
        await Promise.all([
            loadCategoriesOverview(),
            loadVerificationSummary(),
            loadPendingActions(),
            loadRecentActivity()
        ]);

        console.log("Fresh First Dashboard started successfully.");

    } catch (error) {
        console.error("Dashboard session error:", error);
        window.location.href = "/login.html";
    }
});
