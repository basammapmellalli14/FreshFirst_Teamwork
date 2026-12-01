
document.addEventListener("DOMContentLoaded", () => {
    const API = "";
    let users = [];
    let currentUser = null;

    const $ = id => document.getElementById(id);
    const table = $("userTable");
    const modal = $("userModal");

    const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    })[c]);

    const roleKey = role => {
        const r = String(role || "").trim().toLowerCase();
        if (r.includes("admin")) return "admin";
        if (r.includes("manager")) return "manager";
        if (r.includes("staff")) return "staff";
        return r;
    };

    const userId = u => u.user_id ?? u.id ?? "";
    const fullName = u => u.full_name ?? u.fullName ?? "";
    const username = u => u.username ?? "";
    const role = u => u.role ?? "";
    const created = u => u.created_at ?? u.createdAt ?? "-";

    function message(msg, error = false) {
        alert(msg);
    }

    async function request(url, options = {}) {
        const response = await fetch(API + url, {
            credentials: "include",
            ...options,
            headers: {
                ...(options.body ? {"Content-Type": "application/json"} : {}),
                ...options.headers
            }
        });

        let data;
        try {
            data = await response.json();
        } catch {
            throw new Error("Invalid response from backend.");
        }

        if (response.status === 401 || response.status === 403) {
            window.location.href = "login.html";
            throw new Error("Session expired or access denied.");
        }

        if (!response.ok || data.status !== "success") {
            throw new Error(data.message || "Request failed.");
        }
        return data;
    }

    function showProfile(user) {
        const name = fullName(user) || username(user) || "User";
        const userRole = role(user) || "USER";

        $("profileName").textContent = name;
        $("profileRole").textContent = userRole.toUpperCase();
        $("dropdownName").textContent = name;
        $("dropdownRole").textContent = userRole.toUpperCase();
        $("avatar").textContent = name.charAt(0).toUpperCase();
    }

    async function checkSession() {
        try {
            const data = await request("/api/me");
            currentUser = data.user;

            if (!currentUser) throw new Error("User session not found.");

            localStorage.setItem("user", JSON.stringify(currentUser));
            localStorage.setItem("freshFirstUser", JSON.stringify(currentUser));
            localStorage.setItem("username", username(currentUser));
            localStorage.setItem("role", role(currentUser));

            showProfile(currentUser);

            if (roleKey(role(currentUser)) !== "admin") {
                $("addUserButton").style.display = "none";
                $("addUserButton").disabled = true;
                table.innerHTML =
                    '<tr><td colspan="6" class="empty">Only administrators can view or manage users.</td></tr>';
                return false;
            }
            return true;
        } catch (error) {
            console.error(error);
            window.location.href = "login.html";
            return false;
        }
    }

    async function loadUsers() {
        table.innerHTML = '<tr><td colspan="6" class="empty">Loading users...</td></tr>';
        try {
            const data = await request("/api/users");
            users = Array.isArray(data.users) ? data.users : [];
            renderUsers();
        } catch (error) {
            console.error(error);
            table.innerHTML = `<tr><td colspan="6" class="empty">${escapeHTML(error.message)}</td></tr>`;
        }
    }

    function updateSummary() {
        $("totalUsers").textContent = users.length;
        $("adminCount").textContent = users.filter(u => roleKey(role(u)) === "admin").length;
        $("staffCount").textContent = users.filter(u => roleKey(role(u)) === "staff").length;
    }

    function renderUsers() {
        updateSummary();

        const search = $("search").value.trim().toLowerCase();
        const selectedRole = roleKey($("roleFilter").value);

        const filtered = users.filter(u => {
            const matchesSearch =
                fullName(u).toLowerCase().includes(search) ||
                username(u).toLowerCase().includes(search);

            const matchesRole =
                !selectedRole || roleKey(role(u)) === selectedRole;

            return matchesSearch && matchesRole;
        });

        if (!filtered.length) {
            table.innerHTML = '<tr><td colspan="6" class="empty">No users found.</td></tr>';
            return;
        }

        table.innerHTML = filtered.map(u => `
            <tr>
                <td>${escapeHTML(userId(u))}</td>
                <td><strong>${escapeHTML(fullName(u))}</strong></td>
                <td>${escapeHTML(username(u))}</td>
                <td><span class="role">${escapeHTML(role(u))}</span></td>
                <td>${escapeHTML(created(u))}</td>
                <td class="actions">—</td>
            </tr>
        `).join("");
    }

    function openAdd() {
        $("modalTitle").textContent = "Add User";
        $("editId").value = "";
        $("fullName").value = "";
        $("usernameInput").value = "";
        $("passwordInput").value = "";
        $("userRole").value = "STAFF";
        $("passwordInput").required = true;
        modal.style.display = "flex";
    }

    function closeModal() {
        modal.style.display = "none";
    }

    async function saveUser() {
        const name = $("fullName").value.trim();
        const user = $("usernameInput").value.trim();
        const password = $("passwordInput").value;
        const userRole = $("userRole").value;

        if (!name || !user || !password || !userRole) {
            message("Please fill in all fields.");
            return;
        }

        if (password.length < 6) {
            message("Password must contain at least 6 characters.");
            return;
        }

        const saveBtn = $("saveUserButton");
        saveBtn.disabled = true;
        saveBtn.textContent = "Saving...";

        try {
            await request("/api/users", {
                method: "POST",
                body: JSON.stringify({
                    full_name: name,
                    username: user,
                    password: password,
                    role: userRole
                })
            });

            message("User added successfully.");
            closeModal();
            await loadUsers();
        } catch (error) {
            console.error(error);
            message(error.message);
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = "Save User";
        }
    }

    function toggleProfile(event) {
        event.stopPropagation();
        const dropdown = $("profileDropdown");
        const open = dropdown.classList.toggle("show");
        $("profileTrigger").setAttribute("aria-expanded", String(open));
    }

    function closeProfile() {
        $("profileDropdown").classList.remove("show");
        $("profileTrigger").setAttribute("aria-expanded", "false");
    }

    async function logout() {
        try {
            await fetch("/api/logout", {
                method: "POST",
                credentials: "include"
            });
        } catch (error) {
            console.error("Logout error:", error);
        }

        ["user", "freshFirstUser", "username", "role"].forEach(key =>
            localStorage.removeItem(key)
        );
        window.location.href = "login.html";
    }

    $("addUserButton").addEventListener("click", openAdd);
    $("saveUserButton").addEventListener("click", saveUser);
    $("cancelUserButton").addEventListener("click", closeModal);
    $("search").addEventListener("input", renderUsers);
    $("roleFilter").addEventListener("change", renderUsers);
    $("profileTrigger").addEventListener("click", toggleProfile);
    $("profileLogout").addEventListener("click", logout);
    $("sidebarLogout").addEventListener("click", event => {
        event.preventDefault();
        logout();
    });

    document.addEventListener("click", event => {
        if (!$("profileContainer").contains(event.target)) closeProfile();
    });

    modal.addEventListener("click", event => {
        if (event.target === modal) closeModal();
    });

    checkSession().then(loggedIn => {
        if (loggedIn) loadUsers();
    });
});
