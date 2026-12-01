
"use strict";

let actions = [];
const form = document.getElementById("actionForm");
const table = document.getElementById("actionTable");
const messageBox = document.getElementById("message");
const createButton = document.getElementById("createButton");
const refreshButton = document.getElementById("refreshButton");

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        credentials: "include",
        headers: {
            ...(options.body ? {"Content-Type": "application/json"} : {}),
            ...(options.headers || {})
        }
    });

    let data = {};
    try {
        data = await response.json();
    } catch {
        throw new Error("Invalid server response.");
    }

    if (response.status === 401) {
        window.location.href = "login.html";
        throw new Error("Session expired.");
    }

    if (!response.ok || data.status === "error") {
        throw new Error(data.message || data.error || "Request failed.");
    }
    return data;
}

function showMessage(text, type = "info") {
    messageBox.textContent = text;
    messageBox.className = "message " + type;
    setTimeout(() => {
        messageBox.textContent = "";
        messageBox.className = "message";
    }, 4500);
}

async function loadProfile() {
    try {
        const data = await apiRequest("/api/me");
        const user = data.user || data;
        const name = user.full_name || user.name || user.username || "User";

        document.getElementById("profileName").textContent = name;
        document.getElementById("profileRole").textContent =
            String(user.role || "USER").toUpperCase();
        document.getElementById("profileAvatar").textContent =
            name.charAt(0).toUpperCase();
    } catch (error) {
        console.error(error);
        document.getElementById("profileName").textContent = "User";
        document.getElementById("profileRole").textContent = "USER";
        document.getElementById("profileAvatar").textContent = "U";
    }
}

function setupProfileMenu() {
    const trigger = document.getElementById("profileTrigger");
    const menu = document.getElementById("profileMenu");
    if (!trigger || !menu) return;

    function toggle() {
        const open = menu.classList.toggle("show");
        trigger.setAttribute("aria-expanded", String(open));
    }

    trigger.addEventListener("click", toggle);
    trigger.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            toggle();
        }
    });

    document.addEventListener("click", event => {
        if (!trigger.contains(event.target) && !menu.contains(event.target)) {
            menu.classList.remove("show");
            trigger.setAttribute("aria-expanded", "false");
        }
    });
}

async function logout(event) {
    event?.preventDefault();
    if (!confirm("Are you sure you want to logout?")) return;

    try {
        await fetch("/api/logout", {
            method: "POST",
            credentials: "include"
        });
    } catch (error) {
        console.error(error);
    }

    ["freshFirstUser", "user", "username", "role"].forEach(key =>
        localStorage.removeItem(key)
    );
    window.location.href = "login.html";
}

function normalizeAction(item) {
    return {
        id: item.action_id ?? item.id ?? "",
        product: item.product_name || item.product || "Unknown product",
        type: item.action_type || item.suggested_action || "Action",
        priority: String(item.priority || "LOW").toUpperCase(),
        assignedTo: item.assigned_name || item.assigned_to_name ||
            item.assigned_username || "Not assigned",
        status: String(item.status || item.action_status || "PENDING").toUpperCase(),
        description: item.description || "",
        completedAt: item.completed_at || null
    };
}

function formatCompletedAt(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

async function loadActions() {
    table.innerHTML = '<tr><td colspan="8" class="empty">Loading actions...</td></tr>';
    refreshButton.disabled = true;

    try {
        const data = await apiRequest("/api/actions");
        const records = Array.isArray(data)
            ? data
            : data.actions || data.records || data.data || [];

        if (!Array.isArray(records)) throw new Error("Invalid actions data.");

        actions = records.map(normalizeAction);
        updateSummary();
        renderActions();
    } catch (error) {
        console.error(error);
        actions = [];
        updateSummary();
        table.innerHTML = '<tr><td colspan="8" class="empty"></td></tr>';
        table.querySelector(".empty").textContent = error.message;
        if (error.message !== "Session expired.") showMessage(error.message, "error");
    } finally {
        refreshButton.disabled = false;
    }
}

async function loadProductSuggestions() {
    const datalist = document.getElementById("productSuggestions");
    if (!datalist) return;

    try {
        const data = await apiRequest("/api/priority");
        const items = Array.isArray(data.products) ? data.products : [];
        datalist.innerHTML = "";
        items.forEach(p => {
            if (!p.product_name) return;
            const option = document.createElement("option");
            option.value = p.product_name;
            datalist.appendChild(option);
        });
    } catch (error) {
        console.warn("Could not load product suggestions:", error);
    }
}

async function loadStaffUsers() {
    const select = document.getElementById("assignedTo");
    const note = document.getElementById("assignmentNote");
    select.innerHTML = '<option value="">Not assigned</option>';

    try {
        const data = await apiRequest("/api/users");
        const users = Array.isArray(data) ? data : data.users || data.data || [];
        if (!Array.isArray(users)) throw new Error("Invalid users data.");

        users.forEach(user => {
            const option = document.createElement("option");
            option.value = user.user_id;
            option.textContent =
                (user.full_name || user.username || "User") +
                " (" + (user.role || "USER") + ")";
            select.appendChild(option);
        });

        note.textContent = users.length
            ? "Select a user to assign this action."
            : "No users are available.";
    } catch (error) {
        console.error(error);
        note.textContent = "User assignment is unavailable. You can create an unassigned action.";
    }
}

function updateSummary() {
    document.getElementById("totalCount").textContent = actions.length;
    document.getElementById("pendingCount").textContent =
        actions.filter(a => a.status === "PENDING").length;
    document.getElementById("progressCount").textContent =
        actions.filter(a => a.status === "IN_PROGRESS").length;
    document.getElementById("doneCount").textContent =
        actions.filter(a => a.status === "DONE").length;
}

function getStatusLabel(status) {
    return status === "IN_PROGRESS" ? "In Progress" :
        status === "DONE" ? "Completed" : "Pending";
}

function renderActions() {
    const search = document.getElementById("searchInput").value.toLowerCase().trim();
    const status = document.getElementById("statusFilter").value;
    const priority = document.getElementById("priorityFilter").value;

    const filtered = actions.filter(action => {
        const matches =
            [action.product, action.type, action.description, action.assignedTo]
                .some(value => String(value).toLowerCase().includes(search));

        return matches &&
            (status === "ALL" || action.status === status) &&
            (priority === "ALL" || action.priority === priority);
    });

    table.innerHTML = "";

    if (!filtered.length) {
        const row = table.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 8;
        cell.className = "empty";
        cell.textContent = actions.length
            ? "No actions match your filters."
            : "No action records found.";
        return;
    }

    filtered.forEach(action => {
        const row = table.insertRow();

        [action.id, action.product, action.type,
            action.priority, action.assignedTo].forEach((value, index) => {
            const cell = row.insertCell();
            cell.textContent = value ?? "";

            if (index === 2 && action.description) {
                cell.title = action.description;
            }

            if (index === 3) {
                cell.className =
                    (action.priority === "CRITICAL" || action.priority === "HIGH")
                        ? "priority-high"
                        : (action.priority === "MEDIUM" || action.priority === "INSPECTION")
                            ? "priority-medium"
                            : "priority-low";
            }
        });

        const statusCell = row.insertCell();
        const badge = document.createElement("span");
        badge.className = "status " +
            (action.status === "DONE" ? "done" :
                action.status === "IN_PROGRESS" ? "progress" : "pending");
        badge.textContent = getStatusLabel(action.status);
        statusCell.appendChild(badge);

        const completedCell = row.insertCell();
        completedCell.textContent = formatCompletedAt(action.completedAt);

        const manageCell = row.insertCell();
        const button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn-light";
        button.textContent = "Update";
        button.disabled = action.status === "DONE";
        button.addEventListener("click", () => updateStatus(action.id, button));
        manageCell.appendChild(button);
    });
}

form.addEventListener("submit", async event => {
    event.preventDefault();

    const payload = {
        product_name: document.getElementById("productName").value.trim(),
        action_type: document.getElementById("actionType").value,
        priority: document.getElementById("priority").value,
        description: document.getElementById("description").value.trim()
    };

    const assignedTo = document.getElementById("assignedTo").value;

    if (!payload.product_name || !payload.action_type ||
        !payload.priority || !payload.description) {
        showMessage("Please fill all required fields.", "error");
        return;
    }

    if (assignedTo) payload.assigned_to = Number(assignedTo);

    createButton.disabled = true;
    createButton.textContent = "Saving...";

    try {
        const result = await apiRequest("/api/actions", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        form.reset();
        await loadActions();
        showMessage(result.message || "Action created successfully.", "success");
    } catch (error) {
        showMessage(error.message, "error");
    } finally {
        createButton.disabled = false;
        createButton.textContent = "+ Create Action";
    }
});

async function updateStatus(actionId, button) {
    const action = actions.find(a => String(a.id) === String(actionId));
    if (!action) return showMessage("Action not found.", "error");

    const nextStatus = action.status === "PENDING" ? "IN_PROGRESS" :
        action.status === "IN_PROGRESS" ? "DONE" : null;

    if (!nextStatus) return showMessage("Action already completed.", "info");

    if (!confirm("Change action #" + actionId + " to " + getStatusLabel(nextStatus) + "?")) return;

    button.disabled = true;

    try {
        const result = await apiRequest("/api/actions/" + encodeURIComponent(actionId), {
            method: "PUT",
            body: JSON.stringify({status: nextStatus})
        });

        await loadActions();
        showMessage(result.message || "Action updated successfully.", "success");
    } catch (error) {
        button.disabled = false;
        showMessage(error.message, "error");
    }
}

document.getElementById("searchInput").addEventListener("input", renderActions);
document.getElementById("statusFilter").addEventListener("change", renderActions);
document.getElementById("priorityFilter").addEventListener("change", renderActions);
refreshButton.addEventListener("click", loadActions);

document.getElementById("sidebarLogout")?.addEventListener("click", logout);
document.getElementById("profileLogout")?.addEventListener("click", logout);

document.addEventListener("DOMContentLoaded", async () => {
    setupProfileMenu();
    await loadProfile();
    await Promise.all([
        loadActions(),
        loadStaffUsers(),
        loadProductSuggestions()
    ]);
});
