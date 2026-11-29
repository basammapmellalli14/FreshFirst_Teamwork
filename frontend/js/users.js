
// =====================================
// FRESH FIRST - USER MANAGEMENT
// =====================================

document.addEventListener("DOMContentLoaded", function () {

    const API = "";

    let users = [];

    const userTable = document.getElementById("userTable");
    const userModal = document.getElementById("userModal");
    const searchInput = document.getElementById("search");
    const roleFilter = document.getElementById("roleFilter");

    // =====================================
    // COMMON FUNCTIONS
    // =====================================

    function getElement(id) {
        return document.getElementById(id);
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

    function normalizeRole(role) {
        return String(role || "").trim().toLowerCase();
    }

    function getUserId(user) {
        return user.user_id ?? user.id ?? "-";
    }

    function getFullName(user) {
        return user.full_name ?? user.fullName ?? "";
    }

    function getUsername(user) {
        return user.username ?? "";
    }

    function getRole(user) {
        return user.role ?? "";
    }

    function getCreatedDate(user) {
        return user.created_at ?? user.createdAt ?? "-";
    }

    function showMessage(message, isError = false) {
        const messageBox = getElement("userMessage");

        if (messageBox) {
            messageBox.textContent = message;
            messageBox.style.color =
                isError ? "#df5555" : "#36ad75";
        } else {
            alert(message);
        }
    }

    // =====================================
    // API REQUEST
    // =====================================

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

        let data = {};

        try {
            data = await response.json();
        } catch (error) {
            throw new Error("Invalid response from backend.");
        }

        if (response.status === 401 || response.status === 403) {
            window.location.href = "login.html";
            throw new Error("Login session expired or access denied.");
        }

        if (!response.ok || data.status !== "success") {
            throw new Error(data.message || "Request failed.");
        }

        return data;
    }

    // =====================================
    // CHECK LOGIN SESSION
    // =====================================

    async function checkSession() {

        try {

            const data = await apiRequest("/api/me");

            const user = data.user;

            localStorage.setItem("user", JSON.stringify(user));

            if (user.username) {
                localStorage.setItem("username", user.username);
            }

            if (user.role) {
                localStorage.setItem("role", user.role);
            }

            const profile = getElement("profileName");

            if (profile) {
                profile.textContent =
                    "Welcome, " + (user.full_name || user.username);
            }

            return true;

        } catch (error) {

            console.error("Session error:", error);

            showMessage(error.message, true);

            return false;
        }
    }

    // =====================================
    // LOAD USERS
    // =====================================

    async function loadUsers() {

        if (userTable) {
            userTable.innerHTML =
                '<tr><td colspan="6">Loading users...</td></tr>';
        }

        try {

            const data = await apiRequest("/api/users");

            users = Array.isArray(data.users)
                ? data.users
                : [];

            renderUsers();

        } catch (error) {

            console.error("User loading error:", error);

            if (userTable) {
                userTable.innerHTML = `
                    <tr>
                        <td colspan="6">
                            ${escapeHTML(error.message)}
                        </td>
                    </tr>
                `;
            }
        }
    }

    // =====================================
    // UPDATE SUMMARY CARDS
    // =====================================

    function updateSummary() {

        const total = users.length;

        const admins = users.filter(user =>
            normalizeRole(getRole(user)) === "admin"
        ).length;

        const managers = users.filter(user =>
            normalizeRole(getRole(user)) === "manager"
        ).length;

        const staff = users.filter(user =>
            normalizeRole(getRole(user)) === "staff"
        ).length;

        if (getElement("totalUsers")) {
            getElement("totalUsers").textContent = total;
        }

        if (getElement("adminCount")) {
            getElement("adminCount").textContent = admins;
        }

        if (getElement("managerCount")) {
            getElement("managerCount").textContent = managers;
        }

        if (getElement("staffCount")) {
            getElement("staffCount").textContent = staff;
        }
    }

    // =====================================
    // DISPLAY USERS
    // =====================================

    function renderUsers() {

        if (!userTable) return;

        updateSummary();

        const search = searchInput
            ? searchInput.value.trim().toLowerCase()
            : "";

        const selectedRole = roleFilter
            ? normalizeRole(roleFilter.value)
            : "";

        const filteredUsers = users.filter(user => {

            const name = getFullName(user).toLowerCase();
            const username = getUsername(user).toLowerCase();
            const role = normalizeRole(getRole(user));

            const matchesSearch =
                name.includes(search) ||
                username.includes(search);

            const matchesRole =
                !selectedRole || role === selectedRole;

            return matchesSearch && matchesRole;
        });

        if (filteredUsers.length === 0) {

            userTable.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        No users found.
                    </td>
                </tr>
            `;

            return;
        }

        userTable.innerHTML = filteredUsers.map(user => {

            return `
                <tr>
                    <td>${escapeHTML(getUserId(user))}</td>

                    <td>
                        <strong>
                            ${escapeHTML(getFullName(user))}
                        </strong>
                    </td>

                    <td>
                        ${escapeHTML(getUsername(user))}
                    </td>

                    <td>
                        <span class="role">
                            ${escapeHTML(getRole(user))}
                        </span>
                    </td>

                    <td>
                        ${escapeHTML(getCreatedDate(user))}
                    </td>

                    <td class="actions">—</td>
                </tr>
            `;

        }).join("");
    }

    // =====================================
    // OPEN ADD USER MODAL
    // =====================================

    window.openAdd = function () {

        if (!userModal) return;

        getElement("modalTitle").textContent = "Add User";

        getElement("editId").value = "";
        getElement("fullName").value = "";
        getElement("usernameInput").value = "";
        getElement("passwordInput").value = "";
        getElement("userRole").value = "Staff";

        userModal.style.display = "flex";
    };

    // =====================================
    // CLOSE MODAL
    // =====================================

    window.closeModal = function () {

        if (userModal) {
            userModal.style.display = "none";
        }
    };

    // =====================================
    // ADD USER
    // =====================================

    window.saveUser = async function () {

        const fullName =
            getElement("fullName")?.value.trim();

        const username =
            getElement("usernameInput")?.value.trim();

        const password =
            getElement("passwordInput")?.value;

        const role =
            getElement("userRole")?.value;

        if (!fullName || !username || !password || !role) {
            showMessage("Please fill in all required fields.", true);
            return;
        }

        if (password.length < 6) {
            showMessage("Password must contain at least 6 characters.", true);
            return;
        }

        const userData = {
            full_name: fullName,
            username: username,
            password: password,
            role: role
        };

        try {

            await apiRequest("/api/users", {
                method: "POST",
                body: JSON.stringify(userData)
            });

            showMessage("User added successfully!");

            closeModal();

            await loadUsers();

        } catch (error) {

            console.error("User adding error:", error);

            showMessage(error.message, true);
        }
    };

    // =====================================
    // SEARCH USERS
    // =====================================

    if (searchInput) {
        searchInput.addEventListener("input", renderUsers);
    }

    // =====================================
    // FILTER USERS BY ROLE
    // =====================================

    if (roleFilter) {
        roleFilter.addEventListener("change", renderUsers);
    }

    // =====================================
    // CLOSE MODAL OUTSIDE CLICK
    // =====================================

    if (userModal) {

        userModal.addEventListener("click", function (event) {

            if (event.target === userModal) {
                closeModal();
            }

        });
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
    // INITIALIZE PAGE
    // =====================================

    async function initializeUsers() {

        const loggedIn = await checkSession();

        if (!loggedIn) return;

        await loadUsers();
    }

    initializeUsers();

});
