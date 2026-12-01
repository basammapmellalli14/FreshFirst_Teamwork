
// =============================================
// FRESH FIRST - REPORTS & ANALYTICS
// =============================================

document.addEventListener("DOMContentLoaded", function () {

    const API = "";

    let products = [];
    let verifications = [];
    let actions = [];

    const $ = id => document.getElementById(id);

    // =============================================
    // COMMON FUNCTIONS
    // =============================================

    function updateText(id, value) {
        const element = $(id);
        if (element) element.textContent = value;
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

    function showMessage(message, error = false) {
        const element = $("reportInfo");
        if (!element) return;

        element.textContent = message;
        element.style.borderLeftColor =
            error ? "#dc2626" : "#7045c2";
    }

    function formatNumber(value) {
        return Number(value || 0).toLocaleString("en-IN");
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

    function getList(data, key) {
        if (Array.isArray(data)) return data;
        if (Array.isArray(data[key])) return data[key];
        if (Array.isArray(data.data)) return data.data;
        if (Array.isArray(data.records)) return data.records;
        return [];
    }

    // =============================================
    // API REQUEST
    // =============================================

    async function fetchData(url, options = {}) {
        const response = await fetch(API + url, {
            credentials: "include",
            ...options,
            headers: {
                "Accept": "application/json",
                ...(options.headers || {})
            }
        });

        const data = await response.json().catch(() => ({}));

        if (response.status === 401) {
            localStorage.removeItem("user");
            localStorage.removeItem("freshFirstUser");
            window.location.href = "login.html";
            throw new Error("Login session expired.");
        }

        if (response.status === 403) {
            throw new Error("You do not have permission to view this report.");
        }

        if (!response.ok || data.status === "error") {
            throw new Error(data.message || "Unable to load report data.");
        }

        return data;
    }

    // =============================================
    // USER PROFILE
    // =============================================

    async function checkSession() {
        try {
            const data = await fetchData("/api/me");

            if (!data.user) {
                window.location.href = "login.html";
                return false;
            }

            const user = data.user;
            const name =
                user.full_name || user.username || "User";

            const role = String(user.role || "USER").toUpperCase();

            updateText("profileName", name);
            updateText("profileRole", role);
            updateText("profileAvatar", name.charAt(0).toUpperCase());

            localStorage.setItem("user", JSON.stringify(user));
            localStorage.setItem("freshFirstUser", JSON.stringify(user));
            localStorage.setItem("username", user.username || "");
            localStorage.setItem("role", role);

            return true;

        } catch (error) {
            console.error("Session error:", error);
            showMessage(error.message, true);
            return false;
        }
    }

    // =============================================
    // PROFILE DROPDOWN
    // =============================================

    function setupProfile() {
        const trigger = $("profileTrigger");
        const menu = $("profileMenu");

        if (!trigger || !menu) return;

        trigger.addEventListener("click", function (event) {
            event.stopPropagation();
            menu.classList.toggle("show");
        });

        document.addEventListener("click", function (event) {
            if (!trigger.contains(event.target) &&
                !menu.contains(event.target)) {
                menu.classList.remove("show");
            }
        });
    }

    // =============================================
    // EXPIRY CALCULATION
    // =============================================

    function daysLeft(dateValue) {
        if (!dateValue) return null;

        const expiry = new Date(
            String(dateValue).substring(0, 10) + "T00:00:00"
        );

        if (Number.isNaN(expiry.getTime())) return null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        return Math.ceil(
            (expiry.getTime() - today.getTime()) / 86400000
        );
    }

    // =============================================
    // PRODUCT STATUS
    // =============================================

    function getStatus(product) {
        const priority = String(product.priority || "").toUpperCase();

        if (priority === "CRITICAL") return "UNSAFE";

        if (["HIGH", "MEDIUM", "INSPECTION"].includes(priority)) {
            return "WARNING";
        }

        if (priority === "LOW") return "SAFE";

        const days = daysLeft(product.expiry_date);

        if (days !== null && days < 0) return "UNSAFE";
        if (days !== null && days <= 3) return "WARNING";

        return "SAFE";
    }

    function getStatusClass(status) {
        return status.toLowerCase();
    }

    // =============================================
    // VERIFICATION STATUS
    // =============================================

    function getVerificationStatus(item) {
        return String(
            item.status ||
            item.verification_status ||
            item.result ||
            ""
        ).toUpperCase().replace(/[\s-]+/g, "_");
    }

    // =============================================
    // ACTION STATUS
    // =============================================

    function getActionStatus(item) {
        return String(
            item.status ||
            item.action_status ||
            ""
        ).toUpperCase().replace(/[\s-]+/g, "_");
    }

    // =============================================
    // LOAD REPORT DATA
    // =============================================

    async function loadReports() {
        showMessage("Loading reports...");

        try {
            const [stockRes, verifRes, actionsRes, priorityRes] = await Promise.all([
                fetchData("/api/reports?type=stock"),
                fetchData("/api/reports?type=verification"),
                fetchData("/api/reports?type=actions"),
                fetchData("/api/priority").catch(() => ({ products: [] }))
            ]);

            const stockRecords = getList(stockRes, "records");
            const priorityProducts = getList(priorityRes, "products");
            const priorityById = new Map(
                priorityProducts.map(p => [Number(p.product_id), p])
            );

            products = stockRecords.map(item => {
                const enriched = priorityById.get(Number(item.product_id));
                return enriched ? { ...item, priority: enriched.priority } : item;
            });

            verifications = getList(verifRes, "records");
            actions = getList(actionsRes, "records");

            renderReports();

            showMessage(
                "Reports loaded successfully. Last updated: " +
                new Date().toLocaleString("en-IN")
            );

        } catch (error) {
            console.error("Reports error:", error);
            showMessage(error.message, true);
            renderEmptyReport();
        }
    }

    // =============================================
    // EMPTY REPORT
    // =============================================

    function renderEmptyReport() {
        [
            "totalProducts", "totalQuantity", "nearExpiry", "expired",
            "safeCount", "warningCount", "unsafeCount", "healthTotal",
            "totalVerifications", "safeVerifications",
            "warningVerifications", "unsafeVerifications",
            "totalActions", "pendingActions",
            "progressActions", "completedActions"
        ].forEach(id => updateText(id, "0"));

        if ($("donut")) {
            $("donut").style.background =
                "conic-gradient(#e5e7eb 0% 100%)";
        }

        if ($("stockReport")) {
            $("stockReport").innerHTML = `
                <tr>
                    <td colspan="6">Unable to load product information.</td>
                </tr>`;
        }
        if ($("expiryReport")) {
            $("expiryReport").innerHTML = `
                <tr>
                    <td colspan="6">Unable to load expiry report.</td>
                </tr>`;
        }
        if ($("verificationReport")) {
            $("verificationReport").innerHTML = `
                <tr>
                    <td colspan="6">Unable to load verification report.</td>
                </tr>`;
        }
        if ($("actionReport")) {
            $("actionReport").innerHTML = `
                <tr>
                    <td colspan="7">Unable to load action report.</td>
                </tr>`;
        }
    }

    // =============================================
    // RENDER REPORTS
    // =============================================

    function renderReports() {
        let safe = 0;
        let warning = 0;
        let unsafe = 0;
        let quantity = 0;
        let nearExpiry = 0;
        let expired = 0;

        products.forEach(product => {
            const status = getStatus(product);

            if (status === "SAFE") safe++;
            else if (status === "WARNING") warning++;
            else unsafe++;

            quantity += Number(product.quantity) || 0;

            const days = daysLeft(product.expiry_date);

            if (days !== null && days < 0) expired++;
            else if (days !== null && days <= 3) nearExpiry++;
        });

        // STOCK SUMMARY

        updateText("totalProducts", formatNumber(products.length));
        updateText("totalQuantity", formatNumber(quantity));
        updateText("nearExpiry", formatNumber(nearExpiry));
        updateText("expired", formatNumber(expired));

        // STOCK HEALTH

        updateText("safeCount", formatNumber(safe));
        updateText("warningCount", formatNumber(warning));
        updateText("unsafeCount", formatNumber(unsafe));
        updateText("healthTotal", formatNumber(products.length));

        const donut = $("donut");
        const total = products.length;

        if (donut) {
            if (!total) {
                donut.style.background =
                    "conic-gradient(#e5e7eb 0% 100%)";
            } else {
                const green = safe / total * 100;
                const yellow = warning / total * 100;

                donut.style.background = `conic-gradient(
                    #36ad75 0% ${green}%,
                    #e6aa35 ${green}% ${green + yellow}%,
                    #df5555 ${green + yellow}% 100%
                )`;
            }
        }

        // VERIFICATION SUMMARY

        const verificationStatuses = verifications.map(getVerificationStatus);

        updateText("totalVerifications", formatNumber(verifications.length));
        updateText("safeVerifications",
            formatNumber(verificationStatuses.filter(s => s === "SAFE").length));
        updateText("warningVerifications",
            formatNumber(verificationStatuses.filter(s => s === "WARNING").length));
        updateText("unsafeVerifications",
            formatNumber(verificationStatuses.filter(s => s === "UNSAFE").length));

        // ACTION SUMMARY

        const actionStatuses = actions.map(getActionStatus);

        updateText("totalActions", formatNumber(actions.length));
        updateText("pendingActions",
            formatNumber(actionStatuses.filter(s => s === "PENDING").length));
        updateText("progressActions",
            formatNumber(actionStatuses.filter(s => s === "IN_PROGRESS").length));
        updateText("completedActions",
            formatNumber(actionStatuses.filter(
                s => s === "DONE" || s === "COMPLETED"
            ).length));

        renderStockTable();
        renderExpiryTable();
        renderVerificationTable();
        renderActionTable();
    }

    function renderExpiryTable() {
        const table = $("expiryReport");
        if (!table) return;

        const expiryItems = products
            .map(p => ({ ...p, _days: daysLeft(p.expiry_date) }))
            .filter(p => p._days !== null && p._days <= 7)
            .sort((a, b) => a._days - b._days);

        if (!expiryItems.length) {
            table.innerHTML = `<tr><td colspan="6">No expired or near-expiry products found.</td></tr>`;
            return;
        }

        table.innerHTML = expiryItems.map(p => {
            const isExpired = p._days < 0;
            const status = isExpired ? "EXPIRED" : "NEAR EXPIRY";
            const badgeClass = isExpired ? "unsafe" : "warning";
            const timeline = isExpired
                ? `${Math.abs(p._days)} day(s) overdue`
                : p._days === 0
                    ? "Expires today"
                    : `${p._days} day(s) left`;

            return `
                <tr>
                    <td><strong>${escapeHTML(p.product_name || "—")}</strong></td>
                    <td>${escapeHTML(p.category_name || "—")}</td>
                    <td>${escapeHTML(p.quantity ?? "—")} ${escapeHTML(p.unit || "")}</td>
                    <td>${formatDate(p.expiry_date)}</td>
                    <td>${escapeHTML(timeline)}</td>
                    <td><span class="status ${badgeClass}">${escapeHTML(status)}</span></td>
                </tr>
            `;
        }).join("");
    }

    function renderVerificationTable() {
        const table = $("verificationReport");
        if (!table) return;

        if (!verifications.length) {
            table.innerHTML = `<tr><td colspan="6">No verification records available.</td></tr>`;
            return;
        }

        table.innerHTML = verifications.map(v => {
            const st = getVerificationStatus(v) || "SAFE";
            const cls = st === "SAFE" ? "safe" : st === "UNSAFE" ? "unsafe" : "warning";
            return `
                <tr>
                    <td><strong>${escapeHTML(v.product_name || "—")}</strong></td>
                    <td>${escapeHTML(v.actual_temperature ?? "—")} °C</td>
                    <td><span class="status ${cls}">${escapeHTML(st)}</span></td>
                    <td>${escapeHTML(v.remarks || "—")}</td>
                    <td>${escapeHTML(v.verified_by || "—")}</td>
                    <td>${formatDate(v.verified_at)}</td>
                </tr>
            `;
        }).join("");
    }

    function renderActionTable() {
        const table = $("actionReport");
        if (!table) return;

        if (!actions.length) {
            table.innerHTML = `<tr><td colspan="7">No action records available.</td></tr>`;
            return;
        }

        table.innerHTML = actions.map(a => {
            const st = getActionStatus(a) || "PENDING";
            const cls = st === "DONE" ? "safe" : st === "IN_PROGRESS" ? "warning" : "unsafe";
            return `
                <tr>
                    <td>#${escapeHTML(a.action_id)}</td>
                    <td><strong>${escapeHTML(a.product_name || "—")}</strong></td>
                    <td>${escapeHTML(a.action_type || "—")}</td>
                    <td>${escapeHTML(a.priority || "—")}</td>
                    <td>${escapeHTML(a.assigned_name || "Not assigned")}</td>
                    <td><span class="status ${cls}">${escapeHTML(st.replace(/_/g, " "))}</span></td>
                    <td>${formatDate(a.completed_at)}</td>
                </tr>
            `;
        }).join("");
    }

    // =============================================
    // STOCK REPORT TABLE
    // =============================================

    function renderStockTable() {
        const table = $("stockReport");
        if (!table) return;

        if (!products.length) {
            table.innerHTML = `
                <tr><td colspan="6">No products available.</td></tr>`;
            return;
        }

        table.innerHTML = products.map(product => {
            const status = getStatus(product);

            const temperature =
                product.storage_temperature == null
                    ? "Not specified"
                    : escapeHTML(product.storage_temperature) + " °C";

            return `
                <tr>
                    <td><strong>${escapeHTML(product.product_name || "—")}</strong></td>
                    <td>${escapeHTML(product.category_name || "—")}</td>
                    <td>
                        ${escapeHTML(product.quantity ?? "—")}
                        ${escapeHTML(product.unit || "")}
                    </td>
                    <td>${formatDate(product.expiry_date)}</td>
                    <td>${temperature}</td>
                    <td>
                        <span class="status ${getStatusClass(status)}">
                            ${escapeHTML(status)}
                        </span>
                    </td>
                </tr>`;
        }).join("");
    }

    // =============================================
    // EXPORT CSV
    // =============================================

    function exportStock() {
        if (!products.length) {
            alert("No products available to export.");
            return;
        }

        const headers = [
            "Product", "Category", "Quantity", "Unit",
            "Purchase Date", "Expiry Date",
            "Storage Temperature", "Priority", "Stock Status"
        ];

        const rows = products.map(product => [
            product.product_name,
            product.category_name,
            product.quantity,
            product.unit,
            product.purchase_date,
            product.expiry_date,
            product.storage_temperature,
            product.priority,
            getStatus(product)
        ]);

        const csvValue = value => {
            let text = String(value ?? "");

            if (/^[=+\-@\t\r]/.test(text)) {
                text = "'" + text;
            }

            return '"' + text.replace(/"/g, '""') + '"';
        };

        const csv = [headers, ...rows]
            .map(row => row.map(csvValue).join(","))
            .join("\r\n");

        const blob = new Blob(["\uFEFF" + csv], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "FreshFirst_Stock_Report.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    }

    // =============================================
    // PRINT REPORT
    // =============================================

    function printReport() {
        window.print();
    }

    // =============================================
    // LOGOUT
    // =============================================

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

        localStorage.removeItem("user");
        localStorage.removeItem("freshFirstUser");
        localStorage.removeItem("username");
        localStorage.removeItem("role");

        window.location.href = "login.html";
    }

    // =============================================
    // BUTTON EVENTS
    // =============================================

    $("exportButton")?.addEventListener("click", exportStock);
    $("printButton")?.addEventListener("click", printReport);
    $("logoutButton")?.addEventListener("click", logout);
    $("profileLogoutButton")?.addEventListener("click", logout);

    setupProfile();

    // =============================================
    // INITIALIZE
    // =============================================

    async function initialize() {
        const loggedIn = await checkSession();

        if (loggedIn) {
            await loadReports();
        }
    }

    initialize();

});
