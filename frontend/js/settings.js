
// =====================================
// FRESH FIRST - SETTINGS PAGE
// =====================================

const SETTINGS_KEY = "freshFirstSettings";
const API = "";

const $ = id => document.getElementById(id);

// =====================================
// COMMON FUNCTIONS
// =====================================

function getSettings() {
    try {
        return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    } catch (error) {
        console.error("Settings error:", error);
        return {};
    }
}

function storeSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function showMessage(id, message, isError = false) {
    const element = $(id);
    if (!element) return;

    element.textContent = message;
    element.classList.add("show");
    element.classList.toggle("error", isError);

    clearTimeout(element.messageTimer);
    element.messageTimer = setTimeout(() => {
        element.classList.remove("show");
    }, 4000);
}

function normalizeRole(role) {
    const value = String(role || "").trim().toLowerCase();
    if (value === "manager") return "Store Manager";
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : "Not available";
}

// =====================================
// CHECK LOGIN SESSION
// =====================================

async function checkSettingsSession() {
    try {
        const response = await fetch(API + "/api/me", {
            credentials: "include"
        });

        if (response.status === 401 || response.status === 403) {
            window.location.href = "login.html";
            return false;
        }

        if (!response.ok) throw new Error("Unable to verify login session.");

        const data = await response.json();
        if (data.status !== "success" || !data.user) {
            window.location.href = "login.html";
            return false;
        }

        localStorage.setItem("user", JSON.stringify(data.user));
        localStorage.setItem("freshFirstUser", JSON.stringify(data.user));

        if (data.user.username) localStorage.setItem("username", data.user.username);
        if (data.user.role) localStorage.setItem("role", data.user.role);

        return true;
    } catch (error) {
        console.error("Session error:", error);
        alert("Unable to connect to the backend. Please start the server and try again.");
        return false;
    }
}

// =====================================
// LOAD USER INFORMATION
// =====================================

function loadUserInformation() {
    let user = {};

    try {
        user = JSON.parse(localStorage.getItem("user") || "{}");
    } catch (error) {
        console.error("User information error:", error);
    }

    const name = user.full_name || user.fullName || user.username || "User";
    const username = user.username || localStorage.getItem("username") || "";
    const role = normalizeRole(user.role || localStorage.getItem("role"));

    $("fullName").value = user.full_name || user.fullName || "";
    $("username").value = username;
    $("role").value = role;
    $("profileName").textContent = name;
    $("profileRole").textContent = role.toUpperCase();
    $("avatar").textContent = name.charAt(0).toUpperCase();
}

// =====================================
// LOAD SETTINGS
// =====================================

function loadSettings() {
    const settings = getSettings();

    $("dateFormat").value = settings.dateFormat || "DD/MM/YYYY";
    $("stockView").value = settings.stockView || "all";
    $("expiryAlert").checked = settings.expiryAlert !== false;
    $("temperatureAlert").checked = settings.temperatureAlert !== false;
    $("priorityAlert").checked = settings.priorityAlert !== false;
}

// =====================================
// SAVE PREFERENCES
// =====================================

function savePreferences() {
    const settings = getSettings();

    settings.dateFormat = $("dateFormat").value;
    settings.stockView = $("stockView").value;

    storeSettings(settings);
    showMessage("preferenceMessage", "Preferences saved successfully.");
}

// =====================================
// RESET PREFERENCES
// =====================================

function resetPreferences() {
    if (!confirm("Reset application preferences to default?")) return;

    const settings = getSettings();
    settings.dateFormat = "DD/MM/YYYY";
    settings.stockView = "all";

    storeSettings(settings);
    loadSettings();

    showMessage("preferenceMessage", "Preferences reset successfully.");
}

// =====================================
// SAVE NOTIFICATIONS
// =====================================

function saveNotifications() {
    const settings = getSettings();

    settings.expiryAlert = $("expiryAlert").checked;
    settings.temperatureAlert = $("temperatureAlert").checked;
    settings.priorityAlert = $("priorityAlert").checked;

    storeSettings(settings);
    showMessage("notificationMessage", "Notification settings saved successfully.");
}

// =====================================
// BACKEND SYSTEM SETTINGS (/api/settings)
// =====================================

async function loadSystemSettings() {
    const expiryInput = $("expiryThreshold");
    const criticalInput = $("criticalThreshold");
    const tempInput = $("defaultTemperature");
    const saveBtn = $("saveSystemSettingsButton");

    let user = {};
    try {
        user = JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
        user = {};
    }

    const isAdmin = String(user.role || "").trim().toUpperCase() === "ADMIN";
    [expiryInput, criticalInput, tempInput].forEach(el => {
        if (el) el.disabled = !isAdmin;
    });
    if (saveBtn) {
        saveBtn.disabled = !isAdmin;
        if (!isAdmin) saveBtn.title = "Administrator permission required.";
    }

    try {
        const response = await fetch(API + "/api/settings", {
            credentials: "include",
            headers: { "Accept": "application/json" }
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.status !== "success") {
            throw new Error(data.message || "Unable to load system settings.");
        }

        const s = data.settings || {};
        if (expiryInput && s.expiryThreshold !== undefined) expiryInput.value = s.expiryThreshold;
        if (criticalInput && s.criticalThreshold !== undefined) criticalInput.value = s.criticalThreshold;
        if (tempInput && s.defaultTemperature !== undefined) tempInput.value = s.defaultTemperature;
    } catch (error) {
        console.warn("System settings load error:", error);
        showMessage("systemSettingsMessage", error.message, true);
    }
}

async function saveSystemSettings() {
    const expiryVal = $("expiryThreshold")?.value.trim();
    const criticalVal = $("criticalThreshold")?.value.trim();
    const tempVal = $("defaultTemperature")?.value.trim();

    const payload = {};
    if (expiryVal !== "") payload.expiryThreshold = Number(expiryVal);
    if (criticalVal !== "") payload.criticalThreshold = Number(criticalVal);
    if (tempVal !== "") payload.defaultTemperature = Number(tempVal);

    if (Object.keys(payload).length === 0) {
        showMessage("systemSettingsMessage", "Enter at least one setting value.", true);
        return;
    }

    const saveBtn = $("saveSystemSettingsButton");
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = "Saving...";
    }

    try {
        const response = await fetch(API + "/api/settings", {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.status !== "success") {
            throw new Error(data.message || "Unable to update system settings.");
        }

        showMessage("systemSettingsMessage", data.message || "System settings updated successfully.");
    } catch (error) {
        console.error("Save system settings error:", error);
        showMessage("systemSettingsMessage", error.message, true);
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = "Save System Settings";
        }
    }
}

// =====================================
// EXPORT APPLICATION BACKUP
// =====================================

function exportData() {
    const keys = [
        "freshFirstProducts",
        "freshFirstCategories",
        "freshFirstVerifications",
        "freshFirstActions",
        "freshFirstHistory",
        "freshFirstUsers",
        SETTINGS_KEY
    ];

    const backup = {
        application: "Fresh First",
        backupDate: new Date().toISOString(),
        backupType: "Browser local storage backup",
        data: {}
    };

    keys.forEach(key => {
        const value = localStorage.getItem(key);
        if (value === null) return;

        try {
            backup.data[key] = JSON.parse(value);
        } catch {
            backup.data[key] = value;
        }
    });

    const blob = new Blob(
        [JSON.stringify(backup, null, 4)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "FreshFirst_Backup.json";
    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
    showMessage("dataMessage", "Browser data backup downloaded successfully.");
}

// =====================================
// LOGOUT
// =====================================

async function logout(event) {
    if (event) event.preventDefault();

    try {
        await fetch(API + "/api/logout", {
            method: "POST",
            credentials: "include"
        });
    } catch (error) {
        console.error("Logout error:", error);
    }

    ["user", "freshFirstUser", "username", "role"].forEach(key => {
        localStorage.removeItem(key);
    });

    window.location.href = "login.html";
}

// =====================================
// BUTTON EVENTS
// =====================================

document.addEventListener("DOMContentLoaded", async () => {
    $("savePreferencesButton").addEventListener("click", savePreferences);
    $("resetPreferencesButton").addEventListener("click", resetPreferences);
    $("saveNotificationsButton").addEventListener("click", saveNotifications);
    $("saveSystemSettingsButton")?.addEventListener("click", saveSystemSettings);
    $("exportDataButton").addEventListener("click", exportData);

    $("settingsLogout").addEventListener("click", logout);

    const loggedIn = await checkSettingsSession();
    if (!loggedIn) return;

    loadUserInformation();
    loadSettings();
    await loadSystemSettings();
});
