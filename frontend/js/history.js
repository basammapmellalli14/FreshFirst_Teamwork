
// =====================================
// FRESH FIRST - HISTORY PAGE
// =====================================

document.addEventListener("DOMContentLoaded", function () {

    const API = "";
    const $ = id => document.getElementById(id);

    let historyRecords = [];

    const historyTable = $("historyTable");
    const searchInput = $("searchInput");
    const typeFilter = $("typeFilter");
    const dateFilter = $("dateFilter");

    // =====================================
    // COMMON FUNCTIONS
    // =====================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function getValue(record, fields, fallback = "") {
        for (const field of fields) {
            if (record[field] !== undefined && record[field] !== null) {
                return record[field];
            }
        }
        return fallback;
    }

    function showMessage(message) {
        console.log(message);
    }

    // =====================================
    // API REQUEST
    // =====================================

    async function apiRequest(url, options = {}) {
        const response = await fetch(API + url, {
            credentials: "include",
            ...options,
            headers: {
                "Accept": "application/json",
                ...(options.headers || {})
            }
        });

        const data = await response.json().catch(() => ({}));

        if (response.status === 401 || response.status === 403) {
            window.location.href = "login.html";
            throw new Error("Please login again.");
        }

        if (!response.ok || data.status === "error") {
            throw new Error(data.message || "Unable to complete request.");
        }

        return data;
    }

    // =====================================
    // CHECK LOGIN SESSION
    // =====================================

    async function checkSession() {
        try {
            const data = await apiRequest("/api/me");

            if (!data.user) {
                window.location.href = "login.html";
                return false;
            }

            const user = data.user;
            const name =
                user.full_name || user.username || "User";

            const role =
                String(user.role || "USER").toUpperCase();

            localStorage.setItem("user", JSON.stringify(user));
            localStorage.setItem("freshFirstUser", JSON.stringify(user));
            localStorage.setItem("username", user.username || "");
            localStorage.setItem("role", role);

            if ($("profileName")) $("profileName").textContent = name;
            if ($("profileRole")) $("profileRole").textContent = role;

            if ($("profileAvatar")) {
                $("profileAvatar").textContent =
                    name.charAt(0).toUpperCase();
            }

            return true;

        } catch (error) {
            console.error("Session error:", error);
            showMessage(error.message);
            return false;
        }
    }

    // =====================================
    // LOAD HISTORY FROM BACKEND
    // =====================================

    async function loadHistory() {
        if (historyTable) {
            historyTable.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">Loading history...</td>
                </tr>`;
        }

        try {
            const data = await apiRequest("/api/history");

            const records = Array.isArray(data)
                ? data
                : data.history || data.records || data.items || data.data || [];

            if (!Array.isArray(records)) {
                throw new Error("Invalid history response.");
            }

            historyRecords = records.map(normalizeRecord);
            renderHistory();

        } catch (error) {
            console.error("History loading error:", error);

            if (historyTable) {
                historyTable.innerHTML = `
                    <tr>
                        <td colspan="6" class="empty">
                            ${escapeHTML(error.message)}
                        </td>
                    </tr>`;
            }

            updateSummary([]);
        }
    }

    // =====================================
    // NORMALIZE HISTORY RECORD
    // =====================================

    function normalizeRecord(record) {
        const rawType = String(getValue(record, [
            "activity",
            "activity_type",
            "type",
            "record_type"
        ], "STOCK")).toUpperCase();

        let type = "STOCK";

        if (rawType.includes("VERIF")) {
            type = "VERIFICATION";
        } else if (rawType.includes("ACTION")) {
            type = "ACTION";
        } else if (
            rawType.includes("PRODUCT") ||
            rawType.includes("STOCK")
        ) {
            type = "STOCK";
        }

        return {
            type,
            activity: getValue(record, [
                "activity",
                "activity_type",
                "status",
                "verification_status",
                "action_status"
            ], "RECORDED"),
            user: getValue(record, [
                "user_name",
                "full_name",
                "username"
            ], "System"),
            product: getValue(record, [
                "product_name",
                "product",
                "item_name"
            ], "Product"),

            details: getValue(record, [
                "details",
                "description",
                "remarks",
                "action",
                "activity"
            ], "Activity recorded"),

            date: getValue(record, [
                "activity_time",
                "created_at",
                "activity_date",
                "verified_at",
                "action_date",
                "date",
                "timestamp"
            ], "")
        };
    }

    // =====================================
    // FORMAT DATE
    // =====================================

    function formatDate(value) {
        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return String(value);
        }

        return date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    // =====================================
    // RENDER HISTORY
    // =====================================

    function renderHistory() {
        if (!historyTable) return;

        const search = searchInput
            ? searchInput.value.toLowerCase().trim()
            : "";

        const selectedType = typeFilter
            ? typeFilter.value
            : "ALL";

        const selectedDate = dateFilter
            ? dateFilter.value
            : "";

        const filtered = historyRecords.filter(item => {
            const searchableText = (
                item.type + " " +
                item.activity + " " +
                item.user + " " +
                item.product + " " +
                item.details
            ).toLowerCase();

            const matchesSearch = searchableText.includes(search);

            const matchesType =
                selectedType === "ALL" ||
                item.type === selectedType;

            let matchesDate = true;

            if (selectedDate) {
                const date = new Date(item.date);

                if (Number.isNaN(date.getTime())) {
                    matchesDate = false;
                } else {
                    const localDate = [
                        date.getFullYear(),
                        String(date.getMonth() + 1).padStart(2, "0"),
                        String(date.getDate()).padStart(2, "0")
                    ].join("-");

                    matchesDate = localDate === selectedDate;
                }
            }

            return matchesSearch && matchesType && matchesDate;
        });

        if (!filtered.length) {
            historyTable.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        No activity records found.
                    </td>
                </tr>`;
        } else {
            historyTable.innerHTML = filtered.map(item => `
                <tr>
                    <td>${escapeHTML(formatDate(item.date))}</td>
                    <td>
                        <span class="tag ${item.type.toLowerCase()}">
                            ${escapeHTML(item.type)}
                        </span>
                    </td>
                    <td>${escapeHTML(item.user)}</td>
                    <td><strong>${escapeHTML(item.product)}</strong></td>
                    <td>${escapeHTML(item.details)}</td>
                    <td>${escapeHTML(
                        String(item.activity).replace(/_/g, " ")
                    )}</td>
                </tr>
            `).join("");
        }

        updateSummary(historyRecords);
    }

    // =====================================
    // SUMMARY CARDS
    // =====================================

    function updateSummary(records) {
        if ($("totalCount")) {
            $("totalCount").textContent = records.length;
        }

        if ($("verificationCount")) {
            $("verificationCount").textContent =
                records.filter(item => item.type === "VERIFICATION").length;
        }

        if ($("actionCount")) {
            $("actionCount").textContent =
                records.filter(item => item.type === "ACTION").length;
        }
    }

    // =====================================
    // CLEAR FILTERS
    // =====================================

    function clearFilters() {
        if (searchInput) searchInput.value = "";
        if (typeFilter) typeFilter.value = "ALL";
        if (dateFilter) dateFilter.value = "";

        renderHistory();
    }

    // =====================================
    // CLEAR HISTORY
    // =====================================

    function clearHistory() {
        alert(
            "History records are stored in the database. " +
            "They cannot be deleted from this page."
        );
    }

    // =====================================
    // PROFILE DROPDOWN
    // =====================================

    function setupProfileMenu() {
        const trigger = $("profileTrigger");
        const menu = $("profileMenu");

        if (!trigger || !menu) return;

        trigger.addEventListener("click", function (event) {
            event.stopPropagation();

            const isOpen = menu.classList.toggle("show");

            trigger.setAttribute(
                "aria-expanded",
                isOpen ? "true" : "false"
            );
        });

        document.addEventListener("click", function (event) {
            if (!trigger.contains(event.target) &&
                !menu.contains(event.target)) {
                menu.classList.remove("show");
                trigger.setAttribute("aria-expanded", "false");
            }
        });
    }

    // =====================================
    // LOGOUT
    // =====================================

    async function logout(event) {
        if (event) event.preventDefault();

        if (!confirm("Are you sure you want to logout?")) return;

        try {
            await apiRequest("/api/logout", {
                method: "POST"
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

    // =====================================
    // BUTTON EVENTS
    // =====================================

    searchInput?.addEventListener("input", renderHistory);
    typeFilter?.addEventListener("change", renderHistory);
    dateFilter?.addEventListener("change", renderHistory);

    $("clearFiltersButton")?.addEventListener("click", clearFilters);
    $("clearHistoryButton")?.addEventListener("click", clearHistory);
    $("refreshButton")?.addEventListener("click", loadHistory);

    $("logoutButton")?.addEventListener("click", logout);
    $("profileLogoutButton")?.addEventListener("click", logout);

    // Keep support for existing HTML inline handlers.
    window.clearFilters = clearFilters;
    window.clearHistory = clearHistory;
    window.logout = logout;

    // =====================================
    // INITIALIZE PAGE
    // =====================================

    async function initializeHistory() {
        setupProfileMenu();

        const loggedIn = await checkSession();

        if (loggedIn) {
            await loadHistory();
        }
    }

    initializeHistory();

});
