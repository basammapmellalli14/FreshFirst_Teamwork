
// =====================================
// FRESH FIRST - REPORTS & ANALYTICS
// =====================================

document.addEventListener("DOMContentLoaded", function () {

    let products = [];
    let verifications = [];
    let actions = [];

    const API = "";

    function updateText(id, value) {
        const element = document.getElementById(id);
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

    // Check login session
    async function checkSession() {
        try {
            const response = await fetch(API + "/api/me", {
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

            localStorage.setItem("user", JSON.stringify(data.user));

            const profile = document.getElementById("profileName");

            if (profile) {
                profile.textContent =
                    "Welcome, " +
                    (data.user.full_name || data.user.username);
            }

            return true;

        } catch (error) {
            console.error(error);
            showMessage("Unable to connect to the backend.");
            return false;
        }
    }

    function showMessage(message) {
        updateText("reportInfo", message);
    }

    // Fetch backend data
    async function fetchData(url) {
        const response = await fetch(API + url, {
            credentials: "include"
        });

        const data = await response.json();

        if (response.status === 401 || response.status === 403) {
            window.location.href = "login.html";
            throw new Error("Login session expired.");
        }

        if (!response.ok || data.status !== "success") {
            throw new Error(data.message || "Unable to load data.");
        }

        return data;
    }

    // Load report information
    async function loadReports() {
        showMessage("Loading reports...");

        try {
            const [productData, verificationData, actionData] =
                await Promise.all([
                    fetchData("/api/products"),
                    fetchData("/api/verifications"),
                    fetchData("/api/actions")
                ]);

            products = productData.products || [];
            verifications = verificationData.verifications || [];
            actions = actionData.actions || [];

            renderReports();

        } catch (error) {
            console.error("Report error:", error);
            showMessage(error.message);
        }
    }

    // Calculate expiry days
    function daysLeft(date) {
        if (!date) return null;

        const expiry = new Date(
            String(date).substring(0, 10) + "T00:00:00"
        );

        if (Number.isNaN(expiry.getTime())) return null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        return Math.ceil((expiry - today) / 86400000);
    }

    // Get product health
    function getStatus(product) {
        const priority = String(product.priority || "").toUpperCase();

        if (priority === "CRITICAL") return "UNSAFE";

        if (
            priority === "HIGH" ||
            priority === "MEDIUM" ||
            priority === "INSPECTION"
        ) return "WARNING";

        if (priority === "LOW") return "SAFE";

        const days = daysLeft(product.expiry_date);

        if (days !== null && days < 0) return "UNSAFE";
        if (days !== null && days <= 3) return "WARNING";

        return "SAFE";
    }

    function getVerificationStatus(item) {
        return String(
            item.status ||
            item.verification_status ||
            item.result ||
            ""
        ).toUpperCase();
    }

    function getActionStatus(item) {
        return String(
            item.status ||
            item.action_status ||
            ""
        ).toUpperCase().replace(/[\s-]+/g, "_");
    }

    // Display report summaries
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

        // Main summary
        updateText("totalProducts", products.length);
        updateText("totalQuantity", quantity);
        updateText("nearExpiry", nearExpiry);
        updateText("expired", expired);

        // Health summary
        updateText("safeCount", safe);
        updateText("warningCount", warning);
        updateText("unsafeCount", unsafe);
        updateText("healthTotal", products.length);

        // Donut chart
        const total = products.length || 1;
        const green = safe / total * 100;
        const yellow = warning / total * 100;

        const donut = document.getElementById("donut");

        if (donut) {
            donut.style.background = `conic-gradient(
                #36ad75 0% ${green}%,
                #e6aa35 ${green}% ${green + yellow}%,
                #df5555 ${green + yellow}% 100%
            )`;
        }

        // Verification summary
        const verificationStatuses =
            verifications.map(getVerificationStatus);

        updateText("totalVerifications", verifications.length);

        updateText(
            "safeVerifications",
            verificationStatuses.filter(s => s === "SAFE").length
        );

        updateText(
            "warningVerifications",
            verificationStatuses.filter(s => s === "WARNING").length
        );

        updateText(
            "unsafeVerifications",
            verificationStatuses.filter(s => s === "UNSAFE").length
        );

        // Action summary
        const actionStatuses = actions.map(getActionStatus);

        updateText("totalActions", actions.length);

        updateText(
            "pendingActions",
            actionStatuses.filter(s => s === "PENDING").length
        );

        updateText(
            "progressActions",
            actionStatuses.filter(
                s => s === "IN_PROGRESS" || s === "INPROGRESS"
            ).length
        );

        updateText(
            "completedActions",
            actionStatuses.filter(
                s => s === "DONE" || s === "COMPLETED"
            ).length
        );

        // Report product table
        const table = document.getElementById("stockReport");

        if (table) {
            if (products.length === 0) {
                table.innerHTML =
                    '<tr><td colspan="6">No products available.</td></tr>';
            } else {
                table.innerHTML = products.map(product => {
                    const status = getStatus(product);

                    return `
                        <tr>
                            <td><strong>${escapeHTML(product.product_name)}</strong></td>
                            <td>${escapeHTML(product.category_name)}</td>
                            <td>${escapeHTML(product.quantity)} ${escapeHTML(product.unit)}</td>
                            <td>${escapeHTML(product.expiry_date)}</td>
                            <td>
                                ${product.storage_temperature != null
                                    ? escapeHTML(product.storage_temperature) + " °C"
                                    : "Not specified"}
                            </td>
                            <td>
                                <span class="status ${status.toLowerCase()}">
                                    ${status}
                                </span>
                            </td>
                        </tr>
                    `;
                }).join("");
            }
        }

        showMessage("Reports loaded successfully.");
    }

    // Export report as CSV
    window.exportStock = function () {
        if (!products.length) {
            alert("No products available to export.");
            return;
        }

        const headers = [
            "Product",
            "Category",
            "Quantity",
            "Unit",
            "Purchase Date",
            "Expiry Date",
            "Storage Temperature",
            "Status"
        ];

        const rows = products.map(product => [
            product.product_name,
            product.category_name,
            product.quantity,
            product.unit,
            product.purchase_date,
            product.expiry_date,
            product.storage_temperature,
            getStatus(product)
        ]);

        const csv = [headers, ...rows].map(row =>
            row.map(value =>
                '"' + String(value ?? "").replace(/"/g, '""') + '"'
            ).join(",")
        ).join("\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "FreshFirst_Reports.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    };

    // Logout
    window.logout = async function () {
        try {
            await fetch(API + "/api/logout", {
                method: "POST",
                credentials: "include"
            });
        } catch (error) {
            console.error("Logout error:", error);
        }

        localStorage.removeItem("user");
        localStorage.removeItem("username");
        localStorage.removeItem("role");

        window.location.href = "login.html";
    };

    // Start page
    async function initialize() {
        const loggedIn = await checkSession();

        if (loggedIn) {
            await loadReports();
        }
    }

    initialize();

});
