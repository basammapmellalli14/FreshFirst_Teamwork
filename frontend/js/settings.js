
// =====================================
// FRESH FIRST - SETTINGS PAGE
// =====================================

const SETTINGS_KEY = "freshFirstSettings";
const API = "";

// =====================================
// COMMON FUNCTIONS
// =====================================

function getElement(id) {
    return document.getElementById(id);
}

function getSettings() {
    try {
        return JSON.parse(
            localStorage.getItem(SETTINGS_KEY) || "{}"
        );
    } catch (error) {
        return {};
    }
}

function storeSettings(settings) {
    localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify(settings)
    );
}

function showMessage(id, message, isError = false) {
    const element = getElement(id);

    if (!element) return;

    element.textContent = message;
    element.classList.add("show");
    element.classList.toggle("error", isError);

    setTimeout(() => {
        element.classList.remove("show");
    }, 4000);
}

// =====================================
// CHECK LOGIN SESSION
// =====================================

async function checkSettingsSession() {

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

        return true;

    } catch (error) {
        console.error("Session error:", error);

        alert("Unable to connect to the backend. Please start the server.");

        return false;
    }
}

// =====================================
// LOAD USER INFORMATION
// =====================================

function loadUserInformation() {

    let user = {};

    try {
        user = JSON.parse(
            localStorage.getItem("user") || "{}"
        );
    } catch (error) {
        console.error("User information error:", error);
    }

    const fullName =
        user.fullName ||
        user.full_name ||
        "";

    const username =
        user.username ||
        localStorage.getItem("username") ||
        "";

    const role =
        user.role ||
        localStorage.getItem("role") ||
        "Not available";

    if (getElement("fullName")) {
        getElement("fullName").value = fullName;
    }

    if (getElement("username")) {
        getElement("username").value = username;
    }

    if (getElement("role")) {
        getElement("role").value = role;
    }

    if (getElement("profileName")) {
        getElement("profileName").textContent =
            fullName || username || "User";
    }

    if (getElement("profileRole")) {
        getElement("profileRole").textContent =
            String(role).toUpperCase();
    }

    if (getElement("avatar")) {
        getElement("avatar").textContent =
            (fullName || username || "U")
                .charAt(0)
                .toUpperCase();
    }
}

// =====================================
// LOAD SETTINGS
// =====================================

function loadSettings() {

    const settings = getSettings();

    if (getElement("dateFormat")) {
        getElement("dateFormat").value =
            settings.dateFormat || "DD/MM/YYYY";
    }

    if (getElement("stockView")) {
        getElement("stockView").value =
            settings.stockView || "all";
    }

    if (getElement("expiryAlert")) {
        getElement("expiryAlert").checked =
            settings.expiryAlert !== false;
    }

    if (getElement("temperatureAlert")) {
        getElement("temperatureAlert").checked =
            settings.temperatureAlert !== false;
    }

    if (getElement("priorityAlert")) {
        getElement("priorityAlert").checked =
            settings.priorityAlert !== false;
    }
}

// =====================================
// SAVE PREFERENCES
// =====================================

function savePreferences() {

    const settings = getSettings();

    settings.dateFormat =
        getElement("dateFormat")?.value || "DD/MM/YYYY";

    settings.stockView =
        getElement("stockView")?.value || "all";

    storeSettings(settings);

    showMessage(
        "preferenceMessage",
        "Preferences saved successfully."
    );
}

// =====================================
// RESET PREFERENCES
// =====================================

function resetPreferences() {

    if (!confirm("Reset application preferences to default?")) {
        return;
    }

    const settings = getSettings();

    settings.dateFormat = "DD/MM/YYYY";
    settings.stockView = "all";

    storeSettings(settings);

    if (getElement("dateFormat")) {
        getElement("dateFormat").value = "DD/MM/YYYY";
    }

    if (getElement("stockView")) {
        getElement("stockView").value = "all";
    }

    showMessage(
        "preferenceMessage",
        "Preferences reset successfully."
    );
}

// =====================================
// SAVE NOTIFICATIONS
// =====================================

function saveNotifications() {

    const settings = getSettings();

    settings.expiryAlert =
        getElement("expiryAlert")?.checked ?? true;

    settings.temperatureAlert =
        getElement("temperatureAlert")?.checked ?? true;

    settings.priorityAlert =
        getElement("priorityAlert")?.checked ?? true;

    storeSettings(settings);

    showMessage(
        "notificationMessage",
        "Notification settings saved."
    );
}

// =====================================
// PASSWORD CHANGE
// =====================================

async function requestPasswordChange() {

    const current =
        getElement("currentPassword")?.value || "";

    const newPassword =
        getElement("newPassword")?.value || "";

    const confirmPassword =
        getElement("confirmPassword")?.value || "";

    if (!current || !newPassword || !confirmPassword) {

        showMessage(
            "passwordMessage",
            "Please fill in all password fields.",
            true
        );

        return;
    }

    if (newPassword.length < 8) {

        showMessage(
            "passwordMessage",
            "Password must contain at least 8 characters.",
            true
        );

        return;
    }

    if (newPassword !== confirmPassword) {

        showMessage(
            "passwordMessage",
            "New passwords do not match.",
            true
        );

        return;
    }

    // No password-change endpoint has been confirmed.
    showMessage(
        "passwordMessage",
        "Password change requires a backend API. No password was changed.",
        true
    );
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

    const backup = {};

    keys.forEach(key => {

        const value = localStorage.getItem(key);

        if (value !== null) {

            try {
                backup[key] = JSON.parse(value);
            } catch (error) {
                backup[key] = value;
            }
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

    showMessage(
        "dataMessage",
        "Browser data backup downloaded."
    );
}

// =====================================
// LOGOUT
// =====================================

async function logout(event) {

    if (event) {
        event.preventDefault();
    }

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
}

// =====================================
// PAGE INITIALIZATION
// =====================================

document.addEventListener("DOMContentLoaded", async function () {

    const loggedIn = await checkSettingsSession();

    if (!loggedIn) return;

    loadUserInformation();
    loadSettings();

});
