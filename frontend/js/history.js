
// =====================================
// FRESH FIRST - HISTORY PAGE
// =====================================

document.addEventListener("DOMContentLoaded", function () {

    const API = "";

    const searchInput = document.getElementById("historySearch");
    const historyTable = document.getElementById("historyTable");

    let historyRecords = [];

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

    function getElement(id) {
        return document.getElementById(id);
    }

    function showMessage(message) {
        const info = getElement("historyInfo");

        if (info) {
            info.textContent = message;
        }
    }

    // =====================================
    // CHECK LOGIN SESSION
    // =====================================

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

            if (data.user.username) {
                localStorage.setItem("username", data.user.username);
            }

            if (data.user.role) {
                localStorage.setItem("role", data.user.role);
            }

            const profile = getElement("profileName");

            if (profile) {
                profile.textContent =
                    "Welcome, " +
                    (data.user.full_name || data.user.username);
            }

            return true;

        } catch (error) {

            console.error("Session error:", error);

            showMessage(
                "Unable to connect to the backend. Please start the server."
            );

            return false;
        }
    }

    // =====================================
    // LOAD HISTORY
    // =====================================

    async function loadHistory() {

        showMessage("Loading history...");

        try {

            const response = await fetch(API + "/api/history", {
                method: "GET",
                credentials: "include"
            });

            const data = await response.json();

            if (response.status === 401 || response.status === 403) {
                window.location.href = "login.html";
                return;
            }

            if (!response.ok || data.status !== "success") {
                throw new Error(
                    data.message || "Unable to load history."
                );
            }

            historyRecords =
                data.history ||
                data.records ||
                data.items ||
                [];

            displayHistory(historyRecords);

            showMessage(
                "History records loaded successfully."
            );

        } catch (error) {

            console.error("History loading error:", error);

            const tbody = historyTable?.querySelector("tbody");

            if (tbody) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="10">
                            ${escapeHTML(error.message)}
                        </td>
                    </tr>
                `;
            }

            showMessage(error.message);
        }
    }

    // =====================================
    // FORMAT DATE
    // =====================================

    function formatDate(value) {

        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return value;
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
    // DISPLAY HISTORY
    // =====================================

    function displayHistory(records) {

        if (!historyTable) {
            console.error("historyTable element not found.");
            return;
        }

        const tbody = historyTable.querySelector("tbody");

        if (!tbody) {
            console.error("History table tbody not found.");
            return;
        }

        tbody.innerHTML = "";

        if (!records.length) {

            tbody.innerHTML = `
                <tr>
                    <td colspan="10">
                        No history records available.
                    </td>
                </tr>
            `;

            return;
        }

        records.forEach(function (record) {

            const row = document.createElement("tr");

            // Use available record fields
            const values = Object.values(record);

            values.forEach(function (value) {

                const cell = document.createElement("td");

                cell.textContent =
                    value === null || value === undefined
                        ? "—"
                        : value;

                row.appendChild(cell);

            });

            tbody.appendChild(row);

        });

        applyHistorySearch();
    }

    // =====================================
    // SEARCH HISTORY
    // =====================================

    function applyHistorySearch() {

        if (!searchInput || !historyTable) return;

        const searchText =
            searchInput.value.toLowerCase().trim();

        const rows =
            historyTable.querySelectorAll("tbody tr");

        rows.forEach(function (row) {

            const rowText =
                row.textContent.toLowerCase();

            row.style.display =
                rowText.includes(searchText) ? "" : "none";

        });
    }

    if (searchInput) {
        searchInput.addEventListener(
            "input",
            applyHistorySearch
        );
    }

    // =====================================
    // LOGOUT
    // =====================================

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

    // =====================================
    // INITIALIZE HISTORY PAGE
    // =====================================

    async function initializeHistory() {

        const loggedIn = await checkSession();

        if (!loggedIn) return;

        await loadHistory();
    }

    initializeHistory();

});
